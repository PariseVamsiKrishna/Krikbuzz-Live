import WebSocket from "ws";

const WS_BASE_URL = (process.env.WS_URL || "ws://localhost:8080/ws?matchId=demo").replace(/&$/, "");
const API_BASE_URL =
  process.env.API_URL ||
  (() => {
    const u = new URL(WS_BASE_URL);
    return `${u.protocol === "wss:" ? "https:" : "http:"}//${u.host}`;
  })();

const MATCH_ID = new URL(WS_BASE_URL).searchParams.get("matchId") || "demo";
const CLIENT_COUNT = Number(process.env.CLIENT_COUNT || 50);
const TARGET_LIVE_BALLS = 5;
const DISCONNECT_COUNT = 5;
const DISCONNECT_MS = 10_000;
const MAX_FANOUT_MS = 1000;

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function buildUrl(since) {
  const sep = WS_BASE_URL.includes("?") ? "&" : "?";
  return `${WS_BASE_URL}${sep}since=${since}`;
}

function connectClient(id, since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(buildUrl(since));
    const client = {
      id,
      ws,
      seqs: [],
      seen: new Set(),
      duplicates: 0,
      lastSeq: since,
      receiveTimes: new Map(),
      createdAt: new Map(),
      onBall: null,
    };

    const timer = setTimeout(() => {
      reject(new Error(`Client #${id} timed out connecting`));
    }, 10_000);

    ws.on("open", () => {
      clearTimeout(timer);
      resolve(client);
    });

    ws.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Client #${id} error: ${err.message}`));
    });

    ws.on("message", (raw) => {
      const receivedAt = Date.now();
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type === "ball" && typeof msg.seq === "number") {
        if (client.seen.has(msg.seq)) {
          client.duplicates += 1;
          return;
        }
        client.seen.add(msg.seq);
        client.seqs.push(msg.seq);
        if (msg.seq > client.lastSeq) client.lastSeq = msg.seq;
        client.receiveTimes.set(msg.seq, receivedAt);
        const created = Date.parse(msg.ball?.createdAt || "");
        if (!Number.isNaN(created)) {
          client.createdAt.set(msg.seq, created);
        }
        if (client.onBall) client.onBall(msg.seq, receivedAt);
      }
    });
  });
}

async function fetchCurrentLatestSeq() {
  const res = await fetch(`${API_BASE_URL}/api/matches`);
  if (!res.ok) throw new Error(`GET /api/matches failed with HTTP ${res.status}`);
  const data = await res.json();
  const match = (data.matches || []).find((m) => m.id === MATCH_ID);
  return match?.lastSeq ?? 0;
}

async function main() {
  const latestSeq = await fetchCurrentLatestSeq();
  console.log(`[load-test] Target: ${WS_BASE_URL} | Match: ${MATCH_ID} | currentLatestSeq=${latestSeq}`);
  console.log(`[load-test] Connecting ${CLIENT_COUNT} concurrent WebSocket clients...`);

  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, i) => connectClient(i + 1, latestSeq))
  );
  console.log(`[load-test] All ${clients.length} clients connected.`);

  // 1. Live fan-out test for 5 consecutive live balls
  const fanoutRows = [];
  const recordedSeqs = new Set();

  await new Promise((resolve, reject) => {
    const deadline = setTimeout(
      () => reject(new Error(`Timed out waiting for ${TARGET_LIVE_BALLS} live balls`)),
      35_000
    );

    const checkSeq = (seq) => {
      if (seq <= latestSeq || recordedSeqs.has(seq)) return;
      const times = [];
      const endToEnd = [];
      for (const c of clients) {
        const t = c.receiveTimes.get(seq);
        if (t !== undefined) {
          times.push(t);
          const created = c.createdAt.get(seq);
          if (created !== undefined) endToEnd.push(t - created);
        }
      }
      if (times.length === CLIENT_COUNT) {
        recordedSeqs.add(seq);
        const spreadMs = Math.max(...times) - Math.min(...times);
        const maxE2eMs = endToEnd.length ? Math.max(...endToEnd) : null;
        fanoutRows.push({
          seq,
          delivered: `${times.length}/${CLIENT_COUNT}`,
          spreadMs,
          maxE2eMs,
          pass: spreadMs < MAX_FANOUT_MS,
        });
        console.log(
          `[load-test] Live seq=${seq}: ${times.length}/${CLIENT_COUNT} | spread=${spreadMs}ms | max(recv-created)=${maxE2eMs ?? "n/a"}ms`
        );
        if (fanoutRows.length >= TARGET_LIVE_BALLS) {
          clearTimeout(deadline);
          resolve();
        }
      }
    };

    for (const c of clients) {
      c.onBall = (seq) => checkSeq(seq);
    }
  });

  // 2. Disconnect 5 clients for 10s, then reconnect with &since=<itsLastSeq>
  const dropped = clients.slice(0, DISCONNECT_COUNT).map((c) => {
    const since = c.lastSeq;
    c.ws.close();
    return { id: c.id, since };
  });

  console.log(`[load-test] Disconnected ${DISCONNECT_COUNT} clients for ${DISCONNECT_MS / 1000}s...`);
  await sleep(DISCONNECT_MS);

  const referenceMax = Math.max(...clients.slice(DISCONNECT_COUNT).map((c) => c.lastSeq));
  console.log(`[load-test] Reconnecting ${DISCONNECT_COUNT} clients (referenceMax seq=${referenceMax})...`);

  const reconnected = await Promise.all(
    dropped.map((d) => connectClient(d.id, d.since))
  );
  // Wait for replay + 1 live ball
  await sleep(4000);

  const replayRows = [];
  for (let i = 0; i < reconnected.length; i++) {
    const rc = reconnected[i];
    const since = dropped[i].since;
    let ordered = true;
    for (let j = 1; j < rc.seqs.length; j++) {
      if (rc.seqs[j] <= rc.seqs[j - 1]) ordered = false;
    }
    const missing = [];
    for (let s = since + 1; s <= referenceMax; s++) {
      if (!rc.seen.has(s)) missing.push(s);
    }
    const pass = ordered && missing.length === 0 && rc.duplicates === 0 && rc.seqs.length > 0;
    replayRows.push({
      client: `#${rc.id}`,
      since,
      replayedRange: rc.seqs.length ? `${rc.seqs[0]}..${rc.seqs[rc.seqs.length - 1]}` : "none",
      missing: missing.length,
      duplicates: rc.duplicates,
      ordered,
      pass,
    });
  }

  for (const c of [...clients.slice(DISCONNECT_COUNT), ...reconnected]) {
    try {
      c.ws.close();
    } catch {
      // ignore
    }
  }

  console.log("\n=== Fan-Out Summary (50 Concurrent Clients, SLA < 1000ms) ===");
  console.table(fanoutRows);
  console.log("=== Reconnect Replay Summary (5 Dropped Clients, 10s Gap) ===");
  console.table(replayRows);

  const fanoutPass = fanoutRows.every((r) => r.pass);
  const replayPass = replayRows.every((r) => r.pass);
  const anyDup = clients.slice(DISCONNECT_COUNT).some((c) => c.duplicates > 0);

  if (fanoutPass && replayPass && !anyDup) {
    console.log("[load-test] PASS: 50/50 <1s fan-out and 5/5 zero-gap ordered replay verified.");
    process.exit(0);
  }
  console.error("[load-test] FAIL: One or more checks failed.");
  process.exit(1);
}

main().catch((err) => {
  console.error("[load-test] FAIL:", err.message);
  process.exit(1);
});
