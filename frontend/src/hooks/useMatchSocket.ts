"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiClientError, FORCE_MOCK_MODE, WS_BASE } from "@/lib/api";
import {
  answerMockQuestion,
  buildMatchSnapshot,
  buildMockFullStats,
  commentaryForBall,
  createInitialMockState,
  MockEngineState,
  seedDefaultMockEngines,
  stepMockDelivery,
} from "@/lib/mockEngine";
import {
  Ball,
  CategoryMatchesPage,
  ChatMessage,
  ConnectionState,
  CreateMatchPayload,
  InningsSummary,
  LeaderboardEntry,
  MatchCategory,
  MatchContextPayload,
  MatchData,
  MatchFullStats,
  OverStat,
  Prediction,
  Scorecard,
  SimulateBallPayload,
  UpdateMatchPayload,
} from "@/types/krikbuzz";

const OFFLINE_CACHE_KEY = "krikbuzz:obsidian:offline:v1";
export const REPLAY_GAP_SECONDS = 30;

function offlineCacheKey(id: string): string {
  return `${OFFLINE_CACHE_KEY}:${id}`;
}

interface QueuedBallFrame {
  ball: Ball;
  scorecard?: Partial<Scorecard>;
}

interface UseMatchSocketOptions {
  matchId: string | null;
  initialMatch?: MatchData | null;
  token?: string | null;
  onWicket?: (ball: Ball) => void;
}

export function useMatchSocket({ matchId, initialMatch, token, onWicket }: UseMatchSocketOptions) {
  const [matches, setMatches] = useState<MatchData[]>([]);
  const [adminMatches, setAdminMatches] = useState<MatchData[]>([]);
  const [match, setMatch] = useState<MatchData | null>(null);
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [myPredictions, setMyPredictions] = useState<Prediction[]>([]);
  const [inningsSummaries, setInningsSummaries] = useState<InningsSummary[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    FORCE_MOCK_MODE ? "mock" : "reconnecting"
  );
  const [isMockMode, setIsMockMode] = useState<boolean>(FORCE_MOCK_MODE);
  const [catchUpBehind, setCatchUpBehind] = useState<number>(0);
  const [nextReplayInSec, setNextReplayInSec] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const lastSeqRef = useRef<number>(0);
  const ballMapRef = useRef<Map<number, Ball>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const replayTickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const replayQueueRef = useRef<Map<number, QueuedBallFrame>>(new Map());
  const pendingCommentaryRef = useRef<Map<number, string>>(new Map());
  const wasDisconnectedRef = useRef<boolean>(false);
  const catchUpModeRef = useRef<boolean>(false);
  const reconnectedAtRef = useRef<number>(0);
  const nextReplayCountdownRef = useRef<number>(REPLAY_GAP_SECONDS);
  const matchStatusRef = useRef<string>("LIVE");
  const mockIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mockStateRef = useRef<MockEngineState | null>(null);
  const mockEnginesRef = useRef<Map<string, MockEngineState>>(new Map());
  const nextMockChatIdRef = useRef<number>(1);
  const matchIdRef = useRef<string | null>(matchId);
  const matchRef = useRef<MatchData | null>(null);
  const scorecardRef = useRef<Scorecard | null>(null);
  const requestIdRef = useRef<number>(0);
  const initialMatchRef = useRef<MatchData | null | undefined>(initialMatch);
  const leaderboardLoadedForRef = useRef<string | null>(null);
  const tokenRef = useRef<string | null>(token ?? null);
  const retryAttemptRef = useRef<number>(0);
  const unmountedRef = useRef<boolean>(false);
  const onWicketRef = useRef(onWicket);

  useEffect(() => {
    matchRef.current = match;
  }, [match]);

  useEffect(() => {
    scorecardRef.current = scorecard;
  }, [scorecard]);

  useEffect(() => {
    onWicketRef.current = onWicket;
  }, [onWicket]);

  useEffect(() => {
    initialMatchRef.current = initialMatch;
  }, [initialMatch]);

  useEffect(() => {
    matchIdRef.current = matchId;
  }, [matchId]);

  useEffect(() => {
    tokenRef.current = token ?? null;
  }, [token]);

  useEffect(() => {
    matchStatusRef.current = (match?.status || "LIVE").toUpperCase();
  }, [match?.status]);

  const stopReplayTimer = useCallback(() => {
    if (replayTickTimerRef.current) {
      clearInterval(replayTickTimerRef.current);
      replayTickTimerRef.current = null;
    }
  }, []);

  const resetReplayState = useCallback(() => {
    stopReplayTimer();
    replayQueueRef.current.clear();
    pendingCommentaryRef.current.clear();
    wasDisconnectedRef.current = false;
    catchUpModeRef.current = false;
    reconnectedAtRef.current = 0;
    nextReplayCountdownRef.current = REPLAY_GAP_SECONDS;
    setCatchUpBehind(0);
    setNextReplayInSec(0);
  }, [stopReplayTimer]);

  const persistOfflineCache = useCallback(
    (nextMatch: MatchData | null, nextScorecard: Scorecard | null, nextBalls: Ball[]) => {
      if (!matchId) return;
      try {
        const key = offlineCacheKey(matchId);
        let ballsToSave = nextBalls.slice(0, 60);
        if (ballsToSave.length === 0) {
          const existing = localStorage.getItem(key);
          if (existing) {
            const parsed = JSON.parse(existing);
            if (parsed?.matchId === matchId && Array.isArray(parsed.balls) && parsed.balls.length > 0) {
              ballsToSave = parsed.balls;
            }
          }
        }
        localStorage.setItem(
          key,
          JSON.stringify({
            matchId,
            match: nextMatch,
            scorecard: nextScorecard,
            balls: ballsToSave,
            savedAt: Date.now(),
          })
        );
      } catch {
        // ignore storage quota errors
      }
    },
    [matchId]
  );

  const hydrateOfflineCache = useCallback(() => {
    if (!matchId) return false;
    try {
      const raw = localStorage.getItem(offlineCacheKey(matchId));
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed.matchId !== matchId) return false;
      if (parsed.match) {
        matchRef.current = parsed.match;
        setMatch(parsed.match);
      }
      if (parsed.scorecard) {
        scorecardRef.current = parsed.scorecard;
        setScorecard(parsed.scorecard);
      }
      if (Array.isArray(parsed.balls) && parsed.balls.length > 0) {
        const map = new Map<number, Ball>();
        for (const b of parsed.balls as Ball[]) {
          map.set(b.seq, b);
          if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
        }
        ballMapRef.current = map;
        setBalls(Array.from(map.values()).sort((a, b) => b.seq - a.seq));
        // Offline reload with cached balls should pace missed balls on reconnect
        if (lastSeqRef.current > 0) {
          wasDisconnectedRef.current = true;
        }
      }
      return true;
    } catch {
      return false;
    }
  }, [matchId]);

  const upsertBall = useCallback((incoming: Ball, isLiveEvent: boolean) => {
    const bufferedComm = pendingCommentaryRef.current.get(incoming.seq);
    if (bufferedComm !== undefined) {
      pendingCommentaryRef.current.delete(incoming.seq);
    }
    const prev = ballMapRef.current.get(incoming.seq);
    const resolvedCommentary: string | null =
      bufferedComm !== undefined
        ? bufferedComm
        : incoming.aiCommentary ?? prev?.aiCommentary ?? null;
    const merged: Ball = prev
      ? {
          ...prev,
          ...incoming,
          aiCommentary: resolvedCommentary,
        }
      : {
          ...incoming,
          aiCommentary: resolvedCommentary,
        };

    ballMapRef.current.set(merged.seq, merged);
    if (merged.seq > lastSeqRef.current) {
      lastSeqRef.current = merged.seq;
    }

    if (ballMapRef.current.size > 200) {
      const keys = Array.from(ballMapRef.current.keys()).sort((a, b) => a - b);
      for (let i = 0; i < keys.length - 150; i++) {
        ballMapRef.current.delete(keys[i]);
      }
    }

    const sortedDesc = Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq);
    setBalls(sortedDesc);

    if (isLiveEvent && !prev && merged.isWicket && onWicketRef.current) {
      onWicketRef.current(merged);
    }
    return sortedDesc;
  }, []);

  const applyScorecardFrame = useCallback(
    (rawScorecard: Partial<Scorecard> | undefined, seq: number, sortedDesc: Ball[]) => {
      if (!rawScorecard) return;
      const prev = scorecardRef.current;
      const sameInnings = prev && (rawScorecard.innings ?? prev.innings) === prev.innings;
      const incomingBatters = rawScorecard.batters;
      const incomingBowlers = rawScorecard.bowlers;
      const next: Scorecard = {
        ...(prev || ({} as Scorecard)),
        ...rawScorecard,
        batters:
          incomingBatters && incomingBatters.length > 0
            ? incomingBatters
            : sameInnings
            ? prev?.batters
            : incomingBatters ?? prev?.batters,
        bowlers:
          incomingBowlers && incomingBowlers.length > 0
            ? incomingBowlers
            : sameInnings
            ? prev?.bowlers
            : incomingBowlers ?? prev?.bowlers,
        battingTeam: rawScorecard.battingTeam ?? prev?.battingTeam,
        bowlingTeam: rawScorecard.bowlingTeam ?? prev?.bowlingTeam,
        target:
          rawScorecard.target != null
            ? rawScorecard.target
            : sameInnings
            ? prev?.target ?? null
            : null,
      };
      scorecardRef.current = next;
      setScorecard(next);

      const m = matchRef.current;
      if (m) {
        const updatedMatch: MatchData = {
          ...m,
          currentInnings: next.innings ?? m.currentInnings,
          currentOver: next.currentOver ?? m.currentOver,
          lastSeq: Math.max(m.lastSeq, seq),
          scorecard: next,
        };
        matchRef.current = updatedMatch;
        setMatch(updatedMatch);
        setMatches((list) =>
          list.map((item) => (item.id === updatedMatch.id ? updatedMatch : item))
        );
        persistOfflineCache(updatedMatch, next, sortedDesc);
      }
    },
    [persistOfflineCache]
  );

  const revealNextQueuedBall = useCallback(() => {
    const queue = replayQueueRef.current;
    if (queue.size === 0) {
      stopReplayTimer();
      catchUpModeRef.current = false;
      wasDisconnectedRef.current = false;
      setCatchUpBehind(0);
      setNextReplayInSec(0);
      return;
    }
    const nextSeq = Math.min(...Array.from(queue.keys()));
    const frame = queue.get(nextSeq);
    queue.delete(nextSeq);
    if (frame) {
      const bufferedComm = pendingCommentaryRef.current.get(nextSeq);
      if (bufferedComm !== undefined) {
        pendingCommentaryRef.current.delete(nextSeq);
        frame.ball = { ...frame.ball, aiCommentary: bufferedComm };
      }
      const sortedDesc = upsertBall(frame.ball, true);
      applyScorecardFrame(frame.scorecard, frame.ball.seq, sortedDesc);
    }
    const remaining = queue.size;
    if (remaining === 0) {
      stopReplayTimer();
      catchUpModeRef.current = false;
      wasDisconnectedRef.current = false;
      setCatchUpBehind(0);
      setNextReplayInSec(0);
    } else {
      setCatchUpBehind(remaining);
      nextReplayCountdownRef.current = REPLAY_GAP_SECONDS;
      setNextReplayInSec(REPLAY_GAP_SECONDS);
    }
  }, [stopReplayTimer, upsertBall, applyScorecardFrame]);

  const ensureReplayTimerRunning = useCallback(() => {
    if (replayTickTimerRef.current) return;
    nextReplayCountdownRef.current = REPLAY_GAP_SECONDS;
    setNextReplayInSec(REPLAY_GAP_SECONDS);
    replayTickTimerRef.current = setInterval(() => {
      if (unmountedRef.current) return;
      nextReplayCountdownRef.current -= 1;
      if (nextReplayCountdownRef.current <= 0) {
        revealNextQueuedBall();
      } else {
        setNextReplayInSec(nextReplayCountdownRef.current);
      }
    }, 1000);
  }, [revealNextQueuedBall]);

  const skipToLive = useCallback(() => {
    stopReplayTimer();
    const entries = Array.from(replayQueueRef.current.values()).sort(
      (a, b) => a.ball.seq - b.ball.seq
    );
    replayQueueRef.current.clear();
    if (entries.length > 0) {
      let lastFrame: QueuedBallFrame | null = null;
      for (const entry of entries) {
        const bufferedComm = pendingCommentaryRef.current.get(entry.ball.seq);
        const ball: Ball =
          bufferedComm !== undefined
            ? { ...entry.ball, aiCommentary: bufferedComm }
            : entry.ball;
        const prev = ballMapRef.current.get(ball.seq);
        ballMapRef.current.set(
          ball.seq,
          prev ? { ...prev, ...ball, aiCommentary: ball.aiCommentary ?? prev.aiCommentary } : ball
        );
        if (ball.seq > lastSeqRef.current) lastSeqRef.current = ball.seq;
        lastFrame = { ball, scorecard: entry.scorecard };
      }
      if (ballMapRef.current.size > 200) {
        const keys = Array.from(ballMapRef.current.keys()).sort((a, b) => a - b);
        for (let i = 0; i < keys.length - 150; i++) {
          ballMapRef.current.delete(keys[i]);
        }
      }
      const sortedDesc = Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq);
      setBalls(sortedDesc);
      if (lastFrame) {
        applyScorecardFrame(lastFrame.scorecard, lastFrame.ball.seq, sortedDesc);
      }
    }
    pendingCommentaryRef.current.clear();
    catchUpModeRef.current = false;
    wasDisconnectedRef.current = false;
    setCatchUpBehind(0);
    setNextReplayInSec(0);
  }, [stopReplayTimer, applyScorecardFrame]);

  const syncMockMatches = useCallback(() => {
    const all = Array.from(mockEnginesRef.current.values()).map(buildMatchSnapshot);
    setMatches(all);
    setAdminMatches(
      all.filter((m) => {
        const st = (m.status || "").toUpperCase();
        return st === "UPCOMING" || st === "LIVE";
      })
    );
  }, []);

  const applyMockTick = useCallback(
    (forced?: SimulateBallPayload) => {
      const engine = mockStateRef.current;
      if (!engine || unmountedRef.current) return null;

      const result = stepMockDelivery(engine, forced, true);
      const sortedDesc = upsertBall(result.ball, true);
      setMatch(result.match);
      setScorecard(result.scorecard);
      setInningsSummaries([...engine.summaries]);
      syncMockMatches();
      if (result.leaderboardUpdated) {
        setLeaderboard([...engine.leaderboard]);
        setMyPredictions([...engine.predictions].reverse());
      }
      persistOfflineCache(result.match, result.scorecard, sortedDesc);

      // Patch AI commentary asynchronously after 850ms to mirror real WS commentary events
      if (result.pendingCommentary) {
        const targetSeq = result.ball.seq;
        const activeId = engine.matchId;
        const commentary = result.pendingCommentary;
        setTimeout(() => {
          if (unmountedRef.current || matchIdRef.current !== activeId) return;
          const existing = ballMapRef.current.get(targetSeq);
          if (existing) {
            ballMapRef.current.set(targetSeq, { ...existing, aiCommentary: commentary });
            setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
          }
        }, 850);
      }

      return result.ball;
    },
    [upsertBall, persistOfflineCache, syncMockMatches]
  );

  const startMockMode = useCallback(() => {
    if (unmountedRef.current) return;
    if (mockIntervalRef.current) clearInterval(mockIntervalRef.current);

    seedDefaultMockEngines(mockEnginesRef.current);
    syncMockMatches();
    setIsMockMode(true);
    setConnectionState("mock");
    setError(null);
    setLoading(false);

    if (!matchId) {
      mockStateRef.current = null;
      return;
    }

    let engine = mockEnginesRef.current.get(matchId);
    if (!engine) {
      engine = createInitialMockState(matchId);
      mockEnginesRef.current.set(matchId, engine);
      syncMockMatches();
    }
    mockStateRef.current = engine;
    const snap = buildMatchSnapshot(engine);
    const map = new Map<number, Ball>();
    for (const b of engine.allBalls) {
      map.set(b.seq, b);
    }
    ballMapRef.current = map;
    lastSeqRef.current = engine.seq;

    const sortedDesc = Array.from(map.values()).sort((a, b) => b.seq - a.seq);
    setBalls(sortedDesc);
    setMatch(snap);
    setScorecard(snap.scorecard);
    setLeaderboard([...engine.leaderboard]);
    setMyPredictions([...engine.predictions].reverse());
    setInningsSummaries([...engine.summaries]);
    persistOfflineCache(snap, snap.scorecard, sortedDesc);

    mockIntervalRef.current = setInterval(() => {
      const cur = mockStateRef.current;
      if (!cur || cur.simulatorPaused || cur.mode === "MANUAL" || cur.status !== "LIVE") return;
      applyMockTick();
    }, 3000);
  }, [matchId, applyMockTick, persistOfflineCache, syncMockMatches]);

  const stopMockMode = useCallback(() => {
    if (mockIntervalRef.current) {
      clearInterval(mockIntervalRef.current);
      mockIntervalRef.current = null;
    }
  }, []);

  const connectLiveWs = useCallback((expectedReqId: number) => {
    if (unmountedRef.current || FORCE_MOCK_MODE || !WS_BASE || !matchId) return;
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const wsMatchId = matchId;
    const isStale = () =>
      unmountedRef.current ||
      requestIdRef.current !== expectedReqId ||
      matchIdRef.current !== wsMatchId;

    setConnectionState(
      typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "reconnecting"
    );

    const tokenParam = tokenRef.current ? `&token=${encodeURIComponent(tokenRef.current)}` : "";
    const wsUrl = `${WS_BASE}/ws?matchId=${encodeURIComponent(wsMatchId)}&since=${lastSeqRef.current}${tokenParam}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (isStale()) {
        ws.onclose = null;
        ws.close();
        return;
      }
      retryAttemptRef.current = 0;
      if (wasDisconnectedRef.current) {
        reconnectedAtRef.current = Date.now();
      }
      setIsMockMode(false);
      setConnectionState("live");
      setError(null);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      pingTimerRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send("ping");
        }
      }, 30000);
    };

    ws.onmessage = (event) => {
      if (isStale()) return;
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case "ball": {
            const incomingBall: Ball = msg.ball;
            const seq = incomingBall.seq;
            const hadPriorBalls = ballMapRef.current.size > 0 || catchUpModeRef.current;
            const ageMs = incomingBall.createdAt
              ? Date.now() - Date.parse(incomingBall.createdAt)
              : 0;
            const isReconnectReplay =
              wasDisconnectedRef.current && Number.isFinite(ageMs) && ageMs > 10_000;

            if (
              matchStatusRef.current === "LIVE" &&
              hadPriorBalls &&
              (catchUpModeRef.current || isReconnectReplay)
            ) {
              // Advance lastSeqRef immediately so another drop won't re-fetch queued balls
              if (seq > lastSeqRef.current) lastSeqRef.current = seq;
              if (!ballMapRef.current.has(seq) && !replayQueueRef.current.has(seq)) {
                catchUpModeRef.current = true;
                const bufferedComm = pendingCommentaryRef.current.get(seq);
                if (bufferedComm !== undefined) {
                  pendingCommentaryRef.current.delete(seq);
                  incomingBall.aiCommentary = bufferedComm;
                }
                replayQueueRef.current.set(seq, {
                  ball: incomingBall,
                  scorecard: msg.scorecard,
                });
                setCatchUpBehind(replayQueueRef.current.size);
                ensureReplayTimerRunning();
              }
              break;
            }

            if (wasDisconnectedRef.current && !catchUpModeRef.current) {
              wasDisconnectedRef.current = false;
            }
            const sortedDesc = upsertBall(incomingBall, true);
            applyScorecardFrame(msg.scorecard, seq, sortedDesc);
            break;
          }
          case "commentary": {
            const queued = replayQueueRef.current.get(msg.seq);
            if (queued) {
              queued.ball = { ...queued.ball, aiCommentary: msg.commentary };
              break;
            }
            const existing = ballMapRef.current.get(msg.seq);
            if (existing) {
              ballMapRef.current.set(msg.seq, { ...existing, aiCommentary: msg.commentary });
              setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
            } else {
              pendingCommentaryRef.current.set(msg.seq, msg.commentary);
            }
            break;
          }
          case "leaderboard_update": {
            if (Array.isArray(msg.leaderboard)) {
              setLeaderboard(msg.leaderboard);
            }
            break;
          }
          case "chat": {
            if (msg.message && typeof msg.message.id === "number") {
              const incoming: ChatMessage = msg.message;
              setChatMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming].slice(-100)
              );
            }
            break;
          }
          case "innings_summary": {
            if (Array.isArray(msg.highlights)) {
              setInningsSummaries((prev) => {
                const filtered = prev.filter((s) => s.innings !== msg.innings);
                return [...filtered, { innings: msg.innings, highlights: msg.highlights }];
              });
            }
            break;
          }
          case "match_status": {
            const nextStatus = typeof msg.status === "string" ? msg.status.toUpperCase() : undefined;
            if (nextStatus === "COMPLETED" && replayQueueRef.current.size > 0) {
              skipToLive();
            }
            const patch: Partial<MatchData> = {};
            if (msg.status !== undefined) patch.status = msg.status;
            if (msg.tossInfo !== undefined) patch.tossInfo = msg.tossInfo;
            if (msg.venue !== undefined) patch.venue = msg.venue;
            if (msg.simulatorPaused !== undefined) patch.simulatorPaused = msg.simulatorPaused;
            if (msg.mode !== undefined) patch.mode = msg.mode;
            setMatch((prev) => {
              if (!prev || prev.id !== msg.matchId) return prev;
              const updated = { ...prev, ...patch };
              matchRef.current = updated;
              return updated;
            });
            setMatches((list) =>
              list.map((item) => (item.id === msg.matchId ? { ...item, ...patch } : item))
            );
            // Refetch match DTO on LIVE/COMPLETED transitions so battingTeam, bowlingTeam, and result stay accurate
            if (msg.matchId === wsMatchId && (nextStatus === "LIVE" || nextStatus === "COMPLETED")) {
              api
                .getMatches()
                .then((res) => {
                  if (isStale()) return;
                  const list = res.matches || [];
                  setMatches(list);
                  const latest = list.find((m) => m.id === wsMatchId);
                  if (latest) {
                    matchRef.current = latest;
                    setMatch(latest);
                  }
                })
                .catch(() => undefined);
            }
            break;
          }
          default:
            break;
        }
      } catch {
        // ignore malformed frame
      }
    };

    const scheduleReconnect = () => {
      if (pingTimerRef.current) {
        clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (wsRef.current === ws) wsRef.current = null;
      if (isStale()) return;
      if (lastSeqRef.current > 0 || ballMapRef.current.size > 0) {
        wasDisconnectedRef.current = true;
      }
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      setConnectionState(isOffline ? "offline" : "reconnecting");
      const delayMs = Math.min(1000 * Math.pow(2, retryAttemptRef.current), 10000);
      retryAttemptRef.current += 1;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => connectLiveWs(expectedReqId), delayMs);
    };

    ws.onclose = scheduleReconnect;
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }, [matchId, upsertBall, applyScorecardFrame, ensureReplayTimerRunning, skipToLive]);

  const bootstrap = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    const isStale = () => unmountedRef.current || requestIdRef.current !== reqId;
    setError(null);
    if (FORCE_MOCK_MODE) {
      startMockMode();
      return;
    }

    if (!matchId) {
      try {
        const matchRes = await api.getMatches();
        if (isStale()) return;
        setMatches(matchRes.matches || []);
        matchRef.current = null;
        scorecardRef.current = null;
        setMatch(null);
        setScorecard(null);
        setIsMockMode(false);
        setConnectionState("live");
        setError(null);
        setLoading(false);
      } catch {
        if (isStale()) return;
        // Never silently show fake matches when a real backend URL is configured
        setMatches([]);
        setIsMockMode(false);
        setConnectionState("offline");
        setError("Backend is waking up or unreachable. Please click Retry.");
        setLoading(false);
      }
      return;
    }

    try {
      const matchRes = await api.getMatches();
      if (isStale()) return;
      const allMatches = matchRes.matches || [];
      setMatches(allMatches);
      const found = allMatches.find((m) => m.id === matchId);
      if (!found) {
        matchRef.current = null;
        scorecardRef.current = null;
        setMatch(null);
        setScorecard(null);
        setLeaderboard([]);
        setChatMessages([]);
        setIsMockMode(false);
        setConnectionState("offline");
        setError(`Match "${matchId}" was not found.`);
        setLoading(false);
        return;
      }
      const isCompleted = (found.status || "").toUpperCase() === "COMPLETED";
      matchRef.current = found;
      scorecardRef.current = found.scorecard;
      setMatch(found);
      setScorecard(found.scorecard);
      setInningsSummaries(found.inningsSummaries || []);
      persistOfflineCache(found, found.scorecard, Array.from(ballMapRef.current.values()));
      setIsMockMode(false);
      setLoading(false);
      connectLiveWs(reqId);
      // Skip chat history on completed matches; leaderboard loads lazily when its tab opens
      if (isCompleted) {
        setChatMessages([]);
      } else {
        api
          .getChat(matchId)
          .then((res) => {
            if (!isStale()) setChatMessages(res.messages || []);
          })
          .catch(() => {
            if (!isStale()) setChatMessages([]);
          });
      }
    } catch {
      if (isStale()) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        hydrateOfflineCache();
        setConnectionState("offline");
        setError("You're offline — showing cached scorecard.");
        setLoading(false);
        return;
      }
      // Never silently switch to fake mock data when a real backend URL is configured
      setIsMockMode(false);
      setConnectionState("offline");
      setError("Backend is waking up or unreachable. Please click Retry.");
      setLoading(false);
    }
  }, [matchId, startMockMode, connectLiveWs, hydrateOfflineCache, persistOfflineCache]);

  useEffect(() => {
    unmountedRef.current = false;
    ballMapRef.current = new Map();
    lastSeqRef.current = 0;
    const seeded =
      matchId && initialMatchRef.current?.id === matchId ? initialMatchRef.current : null;
    matchRef.current = seeded;
    scorecardRef.current = seeded?.scorecard ?? null;
    setMatch(seeded);
    setScorecard(seeded?.scorecard ?? null);
    setInningsSummaries(seeded?.inningsSummaries || []);
    resetReplayState();
    leaderboardLoadedForRef.current = null;
    setLeaderboardLoading(false);
    setBalls([]);
    setLeaderboard([]);
    setChatMessages([]);
    setMyPredictions([]);
    setLoading(true);
    bootstrap();

    const handleOnline = () => {
      if (!FORCE_MOCK_MODE && !isMockMode) {
        retryAttemptRef.current = 0;
        connectLiveWs(requestIdRef.current);
      }
    };
    const handleOffline = () => {
      if (!isMockMode) {
        if (lastSeqRef.current > 0 || ballMapRef.current.size > 0) {
          wasDisconnectedRef.current = true;
        }
        setConnectionState("offline");
      }
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      unmountedRef.current = true;
      requestIdRef.current += 1;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      stopMockMode();
      stopReplayTimer();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  const fetchCategoryPage = useCallback(
    async (category: MatchCategory, page: number, size = 6): Promise<CategoryMatchesPage> => {
      if (FORCE_MOCK_MODE) {
        seedDefaultMockEngines(mockEnginesRef.current);
        const all = Array.from(mockEnginesRef.current.values()).map(buildMatchSnapshot);
        const filtered = all.filter((m) => (m.status || "LIVE").toUpperCase() === category.toUpperCase());
        const start = page * size;
        const slice = filtered.slice(start, start + size);
        const totalPages = Math.max(1, Math.ceil(filtered.length / size));
        return {
          category,
          matches: slice,
          page,
          size,
          totalElements: filtered.length,
          totalPages,
          hasNext: page + 1 < totalPages,
          hasPrev: page > 0,
          counts: {
            live: all.filter((m) => (m.status || "").toUpperCase() === "LIVE").length,
            upcoming: all.filter((m) => (m.status || "").toUpperCase() === "UPCOMING").length,
            completed: all.filter((m) => (m.status || "").toUpperCase() === "COMPLETED").length,
          },
        };
      }
      return api.getMatchesByCategory(category, page, size);
    },
    []
  );

  const refreshAdminMatches = useCallback(
    async (adminToken: string | null) => {
      if (isMockMode) {
        seedDefaultMockEngines(mockEnginesRef.current);
        syncMockMatches();
        return;
      }
      if (!adminToken) {
        setAdminMatches([]);
        return;
      }
      try {
        const res = await api.getAdminMatches(adminToken);
        setAdminMatches(res.matches || []);
      } catch {
        // ignore unauthorized/network errors
      }
    },
    [isMockMode, syncMockMatches]
  );

  const refreshLeaderboard = useCallback(async () => {
    if (!matchId || isMockMode) return;
    if (leaderboardLoadedForRef.current === matchId) return;
    const reqId = requestIdRef.current;
    const targetMatchId = matchId;
    leaderboardLoadedForRef.current = targetMatchId;
    setLeaderboardLoading(true);
    try {
      const res = await api.getLeaderboard(targetMatchId);
      if (unmountedRef.current || requestIdRef.current !== reqId) return;
      setLeaderboard(res.leaderboard || []);
    } catch {
      if (unmountedRef.current || requestIdRef.current !== reqId) return;
      if (leaderboardLoadedForRef.current === targetMatchId) {
        leaderboardLoadedForRef.current = null;
      }
    } finally {
      if (!unmountedRef.current && requestIdRef.current === reqId) {
        setLeaderboardLoading(false);
      }
    }
  }, [isMockMode, matchId]);

  const refreshMyPredictions = useCallback(
    async (token: string | null) => {
      if (!matchId) {
        setMyPredictions([]);
        return;
      }
      if (isMockMode) {
        setMyPredictions([...(mockStateRef.current?.predictions || [])].reverse());
        return;
      }
      if (
        !token ||
        !matchRef.current ||
        matchRef.current.id !== matchId ||
        (matchRef.current.status || "").toUpperCase() === "COMPLETED"
      ) {
        setMyPredictions([]);
        return;
      }
      try {
        const res = await api.getMyPredictions(matchId, token);
        setMyPredictions(res.predictions || []);
      } catch {
        // ignore
      }
    },
    [isMockMode, matchId]
  );

  const submitPrediction = useCallback(
    async (
      innings: number,
      over: number,
      bucket: "0-5" | "6-10" | "11+",
      token: string | null
    ) => {
      if (!matchId) throw new ApiClientError(400, "Select a match first");
      if (isMockMode && mockStateRef.current) {
        const engine = mockStateRef.current;
        const currentOver = match?.currentOver ?? 1;
        if (innings !== engine.innings || over <= currentOver) {
          throw new ApiClientError(409, `Over ${over} is already locked`);
        }
        if (engine.predictions.some((p) => p.innings === innings && p.over === over)) {
          throw new ApiClientError(409, "Prediction already submitted for this over");
        }
        const pred: Prediction = {
          id: engine.nextPredId++,
          matchId,
          innings,
          over,
          bucket,
          pointsAwarded: 0,
          scored: false,
        };
        engine.predictions.push(pred);
        setMyPredictions([...engine.predictions].reverse());
        return pred;
      }

      if (!token) {
        throw new ApiClientError(401, "Please sign in to submit predictions");
      }
      const res = await api.placePrediction(matchId, { innings, over, bucket }, token);
      setMyPredictions((prev) => [res.prediction, ...prev]);
      return res.prediction;
    },
    [isMockMode, matchId, match?.currentOver]
  );

  const askMatch = useCallback(
    async (
      question: string,
      token: string | null,
      matchContext?: MatchContextPayload
    ): Promise<string> => {
      if (!matchId) throw new ApiClientError(400, "Select a match first");
      const trimmed = question.trim();
      if (!trimmed) {
        throw new ApiClientError(400, "Please enter a question");
      }
      if (isMockMode && mockStateRef.current) {
        await new Promise((r) => setTimeout(r, 380));
        return answerMockQuestion(mockStateRef.current, trimmed);
      }
      if (!token) {
        throw new ApiClientError(401, "Please sign in to ask AI");
      }
      const res = await api.askMatch(matchId, trimmed, token, matchContext);
      return res.answer;
    },
    [isMockMode, matchId]
  );

  const postBall = useCallback(
    async (payload: SimulateBallPayload, token: string | null) => {
      if (!matchId) throw new ApiClientError(400, "Select a match first");
      if (isMockMode) {
        return applyMockTick(payload);
      }
      if (!token) {
        throw new ApiClientError(401, "Admin sign-in required");
      }
      const res = await api.simulateBall(matchId, token, payload);
      return res.ball;
    },
    [isMockMode, applyMockTick, matchId]
  );

  const simulateNextBall = useCallback(
    async (token: string | null) => postBall({}, token),
    [postBall]
  );

  const createMatch = useCallback(
    async (payload: CreateMatchPayload, token: string | null): Promise<MatchData> => {
      if (isMockMode) {
        const slug =
          payload.id?.trim() ||
          `${payload.teamA}-vs-${payload.teamB}-${Math.random().toString(36).slice(2, 8)}`
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "");
        if (mockEnginesRef.current.has(slug)) {
          throw new ApiClientError(409, `Match "${slug}" already exists`);
        }
        const engine = createInitialMockState(slug, payload);
        mockEnginesRef.current.set(slug, engine);
        const snap = buildMatchSnapshot(engine);
        syncMockMatches();
        return snap;
      }
      if (!token) {
        throw new ApiClientError(401, "Admin sign-in required");
      }
      const res = await api.createMatch(payload, token);
      setMatches((prev) => [res.match, ...prev.filter((m) => m.id !== res.match.id)]);
      setAdminMatches((prev) => [res.match, ...prev.filter((m) => m.id !== res.match.id)]);
      return res.match;
    },
    [isMockMode, syncMockMatches]
  );

  const updateMatch = useCallback(
    async (
      targetId: string,
      payload: UpdateMatchPayload,
      token: string | null
    ): Promise<MatchData> => {
      if (isMockMode) {
        const engine = mockEnginesRef.current.get(targetId);
        if (!engine) {
          throw new ApiClientError(404, "Match not found");
        }
        if (payload.status !== undefined) engine.status = payload.status;
        if (payload.simulatorPaused !== undefined) engine.simulatorPaused = payload.simulatorPaused;
        if (payload.tossInfo !== undefined) engine.tossInfo = payload.tossInfo;
        if (payload.venue !== undefined) engine.venue = payload.venue;
        if (payload.mode !== undefined) engine.mode = payload.mode;
        if (payload.battingFirst) {
          engine.battingFirstTeam =
            payload.battingFirst.toLowerCase() === engine.teamB.toLowerCase()
              ? engine.teamB
              : engine.teamA;
        }
        const snap = buildMatchSnapshot(engine);
        if (targetId === matchId) setMatch(snap);
        syncMockMatches();
        return snap;
      }
      if (!token) {
        throw new ApiClientError(401, "Admin sign-in required");
      }
      const res = await api.updateMatch(targetId, payload, token);
      if (targetId === matchId) setMatch(res.match);
      setMatches((prev) => prev.map((m) => (m.id === targetId ? res.match : m)));
      setAdminMatches((prev) => {
        const st = (res.match.status || "").toUpperCase();
        if (st === "UPCOMING" || st === "LIVE") {
          const exists = prev.some((m) => m.id === targetId);
          return exists ? prev.map((m) => (m.id === targetId ? res.match : m)) : [res.match, ...prev];
        }
        return prev.filter((m) => m.id !== targetId);
      });
      return res.match;
    },
    [isMockMode, matchId, syncMockMatches]
  );

  const updateCommentary = useCallback(
    async (seq: number, commentary: string, token: string | null): Promise<string> => {
      if (!matchId) throw new ApiClientError(400, "Select a match first");
      if (isMockMode) {
        const existing = ballMapRef.current.get(seq);
        if (!existing) throw new ApiClientError(404, `Ball seq #${seq} not found`);
        const updated = { ...existing, aiCommentary: commentary };
        ballMapRef.current.set(seq, updated);
        setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
        return commentary;
      }
      if (!token) throw new ApiClientError(401, "Admin sign-in required");
      const res = await api.updateCommentary(matchId, seq, commentary, token);
      const existing = ballMapRef.current.get(seq);
      if (existing) {
        ballMapRef.current.set(seq, { ...existing, aiCommentary: res.commentary });
        setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
      }
      return res.commentary;
    },
    [isMockMode, matchId]
  );

  const regenerateAiCommentary = useCallback(
    async (seq: number, token: string | null): Promise<string> => {
      if (!matchId) throw new ApiClientError(400, "Select a match first");
      if (isMockMode) {
        const existing = ballMapRef.current.get(seq);
        if (!existing) throw new ApiClientError(404, `Ball seq #${seq} not found`);
        const generated = commentaryForBall(existing);
        ballMapRef.current.set(seq, { ...existing, aiCommentary: generated });
        setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
        return generated;
      }
      if (!token) throw new ApiClientError(401, "Admin sign-in required");
      const res = await api.regenerateAiCommentary(matchId, seq, token);
      const existing = ballMapRef.current.get(seq);
      if (existing) {
        ballMapRef.current.set(seq, { ...existing, aiCommentary: res.commentary });
        setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
      }
      return res.commentary;
    },
    [isMockMode, matchId]
  );

  const overStats: OverStat[] = useMemo(() => {
    const activeInnings = scorecard?.innings ?? match?.currentInnings ?? 1;
    const byOver = new Map<number, OverStat>();
    for (const b of balls) {
      if (b.innings !== activeInnings) continue;
      const prev = byOver.get(b.over) || { over: b.over, runs: 0, wickets: 0, balls: 0 };
      prev.runs += b.totalRuns;
      if (b.isWicket) prev.wickets += 1;
      if (b.isLegal) prev.balls += 1;
      byOver.set(b.over, prev);
    }
    return Array.from(byOver.values()).sort((a, b) => a.over - b.over);
  }, [balls, scorecard?.innings, match?.currentInnings]);

  const fetchMatchFullStats = useCallback(
    async (targetId: string, kind: "stats" | "scorecard" = "stats"): Promise<MatchFullStats> => {
      if (isMockMode) {
        seedDefaultMockEngines(mockEnginesRef.current);
        const engine = mockEnginesRef.current.get(targetId) || createInitialMockState(targetId);
        return buildMockFullStats(engine);
      }
      return kind === "scorecard" ? api.getMatchScorecard(targetId) : api.getMatchStats(targetId);
    },
    [isMockMode]
  );

  const sendChat = useCallback(
    async (text: string, authToken: string | null): Promise<ChatMessage> => {
      if (!matchId) throw new ApiClientError(400, "Select a match first");
      if (isMockMode) {
        const msg: ChatMessage = {
          id: nextMockChatIdRef.current++,
          matchId,
          userId: "local-user",
          userName: "You",
          text,
          createdAt: new Date().toISOString(),
        };
        setChatMessages((prev) => [...prev, msg].slice(-100));
        return msg;
      }
      if (!authToken) {
        throw new ApiClientError(401, "Sign in to chat");
      }
      const res = await api.sendChat(matchId, text, authToken);
      const saved = res.message;
      setChatMessages((prev) =>
        prev.some((m) => m.id === saved.id) ? prev : [...prev, saved].slice(-100)
      );
      return saved;
    },
    [matchId, isMockMode]
  );

  return {
    matches,
    adminMatches,
    match,
    scorecard,
    balls,
    overStats,
    leaderboard,
    chatMessages,
    myPredictions,
    inningsSummaries,
    connectionState,
    isMockMode,
    catchUpBehind,
    nextReplayInSec,
    skipToLive,
    loading,
    leaderboardLoading,
    error,
    retry: bootstrap,
    submitPrediction,
    sendChat,
    refreshLeaderboard,
    refreshMyPredictions,
    refreshAdminMatches,
    fetchCategoryPage,
    fetchMatchFullStats,
    askMatch,
    simulateNextBall,
    createMatch,
    updateMatch,
    postBall,
    updateCommentary,
    regenerateAiCommentary,
  };
}
