"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, ApiClientError, FORCE_MOCK_MODE, WS_BASE } from "@/lib/api";
import {
  answerMockQuestion,
  buildMatchSnapshot,
  checkMockModeration,
  createInitialMockState,
  MockEngineState,
  stepMockDelivery,
} from "@/lib/mockEngine";
import {
  Ball,
  ChatMessage,
  ConnectionState,
  InningsSummary,
  LeaderboardEntry,
  MatchData,
  OverStat,
  Prediction,
  Scorecard,
  User,
} from "@/types/krikbuzz";

const OFFLINE_CACHE_KEY = "krikbuzz:obsidian:offline:v1";

interface UseMatchSocketOptions {
  matchId: string;
  onWicket?: (ball: Ball) => void;
}

export function useMatchSocket({ matchId, onWicket }: UseMatchSocketOptions) {
  const [match, setMatch] = useState<MatchData | null>(null);
  const [scorecard, setScorecard] = useState<Scorecard | null>(null);
  const [balls, setBalls] = useState<Ball[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<Prediction[]>([]);
  const [inningsSummaries, setInningsSummaries] = useState<InningsSummary[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    FORCE_MOCK_MODE ? "mock" : "reconnecting"
  );
  const [isMockMode, setIsMockMode] = useState<boolean>(FORCE_MOCK_MODE);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const lastSeqRef = useRef<number>(0);
  const ballMapRef = useRef<Map<number, Ball>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mockIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const mockStateRef = useRef<MockEngineState | null>(null);
  const mockChatTimesRef = useRef<number[]>([]);
  const retryAttemptRef = useRef<number>(0);
  const unmountedRef = useRef<boolean>(false);
  const onWicketRef = useRef(onWicket);

  useEffect(() => {
    onWicketRef.current = onWicket;
  }, [onWicket]);

  const persistOfflineCache = useCallback(
    (nextMatch: MatchData | null, nextScorecard: Scorecard | null, nextBalls: Ball[]) => {
      try {
        localStorage.setItem(
          OFFLINE_CACHE_KEY,
          JSON.stringify({
            matchId,
            match: nextMatch,
            scorecard: nextScorecard,
            balls: nextBalls.slice(0, 60),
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
    try {
      const raw = localStorage.getItem(OFFLINE_CACHE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (parsed.matchId !== matchId) return false;
      if (parsed.match) setMatch(parsed.match);
      if (parsed.scorecard) setScorecard(parsed.scorecard);
      if (Array.isArray(parsed.balls) && parsed.balls.length > 0) {
        const map = new Map<number, Ball>();
        for (const b of parsed.balls as Ball[]) {
          map.set(b.seq, b);
          if (b.seq > lastSeqRef.current) lastSeqRef.current = b.seq;
        }
        ballMapRef.current = map;
        setBalls(Array.from(map.values()).sort((a, b) => b.seq - a.seq));
      }
      return true;
    } catch {
      return false;
    }
  }, [matchId]);

  const upsertBall = useCallback((incoming: Ball, isLiveEvent: boolean) => {
    const prev = ballMapRef.current.get(incoming.seq);
    const merged: Ball = prev
      ? {
          ...prev,
          ...incoming,
          aiCommentary: incoming.aiCommentary ?? prev.aiCommentary,
        }
      : incoming;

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

  const applyMockTick = useCallback(
    (forced?: {
      runsBatter: number;
      runsExtras: number;
      extraType: string;
      isWicket: boolean;
      wicketType: string | null;
    }) => {
      const engine = mockStateRef.current;
      if (!engine || unmountedRef.current) return null;

      const result = stepMockDelivery(engine, forced, true);
      const sortedDesc = upsertBall(result.ball, true);
      setMatch(result.match);
      setScorecard(result.scorecard);
      setInningsSummaries([...engine.summaries]);
      if (result.leaderboardUpdated) {
        setLeaderboard([...engine.leaderboard]);
        setMyPredictions([...engine.predictions].reverse());
      }
      persistOfflineCache(result.match, result.scorecard, sortedDesc);

      // Patch AI commentary asynchronously after 850ms to mirror real WS commentary events
      const targetSeq = result.ball.seq;
      const commentary = result.pendingCommentary;
      setTimeout(() => {
        if (unmountedRef.current) return;
        const existing = ballMapRef.current.get(targetSeq);
        if (existing) {
          ballMapRef.current.set(targetSeq, { ...existing, aiCommentary: commentary });
          setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
        }
      }, 850);

      return result.ball;
    },
    [upsertBall, persistOfflineCache]
  );

  const startMockMode = useCallback(() => {
    if (unmountedRef.current) return;
    if (mockIntervalRef.current) return;

    const engine = createInitialMockState(matchId);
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
    setChatMessages([...engine.chat]);
    setLeaderboard([...engine.leaderboard]);
    setInningsSummaries([...engine.summaries]);
    setIsMockMode(true);
    setConnectionState("mock");
    setError(null);
    setLoading(false);
    persistOfflineCache(snap, snap.scorecard, sortedDesc);

    mockIntervalRef.current = setInterval(() => {
      applyMockTick();
    }, 3000);
  }, [matchId, applyMockTick, persistOfflineCache]);

  const stopMockMode = useCallback(() => {
    if (mockIntervalRef.current) {
      clearInterval(mockIntervalRef.current);
      mockIntervalRef.current = null;
    }
  }, []);

  const connectLiveWs = useCallback(() => {
    if (unmountedRef.current || FORCE_MOCK_MODE || !WS_BASE) return;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) return;

    setConnectionState(
      typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "reconnecting"
    );

    const wsUrl = `${WS_BASE}/ws?matchId=${encodeURIComponent(matchId)}&since=${lastSeqRef.current}`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (unmountedRef.current) return;
      retryAttemptRef.current = 0;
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
      if (unmountedRef.current) return;
      try {
        const msg = JSON.parse(event.data);
        switch (msg.type) {
          case "ball": {
            const incomingBall: Ball = msg.ball;
            const sortedDesc = upsertBall(incomingBall, true);
            if (msg.scorecard) {
              setScorecard((prev) => {
                const next: Scorecard = {
                  ...(prev || {}),
                  ...msg.scorecard,
                  batters: msg.scorecard.batters ?? prev?.batters,
                  bowlers: msg.scorecard.bowlers ?? prev?.bowlers,
                  battingTeam: msg.scorecard.battingTeam ?? prev?.battingTeam,
                  bowlingTeam: msg.scorecard.bowlingTeam ?? prev?.bowlingTeam,
                  target:
                    msg.scorecard.target !== undefined ? msg.scorecard.target : prev?.target,
                };
                setMatch((m) => {
                  if (!m) return m;
                  const updatedMatch = {
                    ...m,
                    currentInnings: next.innings ?? m.currentInnings,
                    currentOver: next.currentOver ?? m.currentOver,
                    lastSeq: Math.max(m.lastSeq, incomingBall.seq),
                    scorecard: next,
                  };
                  persistOfflineCache(updatedMatch, next, sortedDesc);
                  return updatedMatch;
                });
                return next;
              });
            }
            break;
          }
          case "commentary": {
            const existing = ballMapRef.current.get(msg.seq);
            if (existing) {
              ballMapRef.current.set(msg.seq, { ...existing, aiCommentary: msg.commentary });
              setBalls(Array.from(ballMapRef.current.values()).sort((a, b) => b.seq - a.seq));
            }
            break;
          }
          case "chat": {
            const incomingMsg: ChatMessage = msg.message;
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === incomingMsg.id)) return prev;
              const next = [...prev, incomingMsg];
              return next.length > 100 ? next.slice(next.length - 100) : next;
            });
            break;
          }
          case "leaderboard_update": {
            if (Array.isArray(msg.leaderboard)) {
              setLeaderboard(msg.leaderboard);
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
      if (unmountedRef.current) return;
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      setConnectionState(isOffline ? "offline" : "reconnecting");
      const delayMs = Math.min(1000 * Math.pow(2, retryAttemptRef.current), 10000);
      retryAttemptRef.current += 1;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(connectLiveWs, delayMs);
    };

    ws.onclose = scheduleReconnect;
    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        // ignore
      }
    };
  }, [matchId, upsertBall, persistOfflineCache]);

  const bootstrap = useCallback(async () => {
    setError(null);
    if (FORCE_MOCK_MODE) {
      startMockMode();
      return;
    }

    try {
      const [matchRes, chatRes, lbRes] = await Promise.allSettled([
        api.getMatches(),
        api.getChat(matchId),
        api.getLeaderboard(matchId),
      ]);
      if (matchRes.status !== "fulfilled") {
        throw matchRes.reason;
      }
      if (unmountedRef.current) return;
      const found =
        matchRes.value.matches.find((m) => m.id === matchId) || matchRes.value.matches[0];
      if (found) {
        setMatch(found);
        setScorecard(found.scorecard);
        setInningsSummaries(found.inningsSummaries || []);
        persistOfflineCache(found, found.scorecard, Array.from(ballMapRef.current.values()));
      }
      setChatMessages(chatRes.status === "fulfilled" ? chatRes.value.messages || [] : []);
      setLeaderboard(lbRes.status === "fulfilled" ? lbRes.value.leaderboard || [] : []);
      setIsMockMode(false);
      setLoading(false);
      connectLiveWs();
    } catch {
      if (unmountedRef.current) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        hydrateOfflineCache();
        setConnectionState("offline");
        setError("You're offline — showing cached scorecard.");
        setLoading(false);
        return;
      }
      // Seamless automatic fallback to Mock Live mode when backend is unreachable
      startMockMode();
    }
  }, [matchId, startMockMode, connectLiveWs, hydrateOfflineCache, persistOfflineCache]);

  useEffect(() => {
    unmountedRef.current = false;
    bootstrap();

    const handleOnline = () => {
      if (!FORCE_MOCK_MODE && !isMockMode) {
        retryAttemptRef.current = 0;
        connectLiveWs();
      }
    };
    const handleOffline = () => {
      if (!isMockMode) setConnectionState("offline");
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      unmountedRef.current = true;
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      stopMockMode();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchId]);

  const refreshMyPredictions = useCallback(
    async (token: string | null) => {
      if (isMockMode) {
        setMyPredictions([...(mockStateRef.current?.predictions || [])].reverse());
        return;
      }
      if (!token) {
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

  const sendChat = useCallback(
    async (text: string, token: string | null, user: User | null) => {
      const trimmed = text.trim();
      if (!trimmed || trimmed.length > 300) {
        throw new ApiClientError(400, "Message must be between 1 and 300 characters");
      }

      if (isMockMode && mockStateRef.current) {
        const now = Date.now();
        mockChatTimesRef.current = mockChatTimesRef.current.filter((t) => now - t < 10_000);
        if (mockChatTimesRef.current.length >= 5) {
          throw new ApiClientError(429, "Rate limit exceeded: max 5 messages per 10 seconds");
        }
        mockChatTimesRef.current.push(now);

        const mod = checkMockModeration(trimmed);
        if (!mod.allowed) {
          throw new ApiClientError(422, "Message blocked by moderation", mod.reason);
        }

        const msg: ChatMessage = {
          id: mockStateRef.current.nextChatId++,
          matchId,
          userId: user?.id || "local-user",
          userName: user?.name || "You",
          text: trimmed,
          createdAt: new Date().toISOString(),
        };
        mockStateRef.current.chat.push(msg);
        setChatMessages((prev) => [...prev, msg]);
        return msg;
      }

      if (!token) {
        throw new ApiClientError(401, "Please sign in to chat");
      }
      const res = await api.postChat(matchId, trimmed, token);
      return res.message;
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
    async (question: string, token: string | null): Promise<string> => {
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
      const res = await api.askMatch(matchId, trimmed, token);
      return res.answer;
    },
    [isMockMode, matchId]
  );

  const simulateNextBall = useCallback(
    async (token: string | null) => {
      if (isMockMode) {
        return applyMockTick();
      }
      if (!token) return null;
      const res = await api.simulateBall(matchId, token, {});
      return res.ball;
    },
    [isMockMode, applyMockTick, matchId]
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

  return {
    match,
    scorecard,
    balls,
    overStats,
    chatMessages,
    leaderboard,
    myPredictions,
    inningsSummaries,
    connectionState,
    isMockMode,
    loading,
    error,
    retry: bootstrap,
    sendChat,
    submitPrediction,
    refreshMyPredictions,
    askMatch,
    simulateNextBall,
  };
}
