"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Activity, Mic, MicOff, Send, Sparkles } from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { Ball, MatchContextPayload, MatchData, Scorecard, User } from "@/types/krikbuzz";

interface AskAiViewProps {
  match: MatchData | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  user: User | null;
  token: string | null;
  isMockMode: boolean;
  onAsk: (
    question: string,
    token: string | null,
    matchContext?: MatchContextPayload
  ) => Promise<string>;
  onRequireAuth: () => void;
}

interface QaItem {
  id: number;
  question: string;
  answer: string;
  scoreSnapshot: string;
}

const QUICK_PROMPTS = [
  "Explain the current score",
  "Who is the top scorer?",
  "Who has the best bowling figures?",
  "Show venue and squad details",
  "What's the weather at the stadium?",
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function AskAiView({
  match,
  scorecard,
  balls,
  user,
  token,
  isMockMode,
  onAsk,
  onRequireAuth,
}: AskAiViewProps) {
  const [question, setQuestion] = useState("");
  const [items, setItems] = useState<QaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    };
  }, []);

  const matchContext: MatchContextPayload | undefined = useMemo(() => {
    if (!match) return undefined;
    const sc = scorecard ?? match.scorecard;
    return {
      matchId: match.id,
      teamA: match.teamA,
      teamB: match.teamB,
      status: match.status,
      venue: match.venue ?? null,
      tossInfo: match.tossInfo ?? null,
      oversPerInnings: match.oversPerInnings ?? 5,
      innings: sc?.innings ?? match.currentInnings,
      battingTeam: sc?.battingTeam ?? match.battingTeam ?? match.teamA,
      bowlingTeam: sc?.bowlingTeam ?? match.bowlingTeam ?? match.teamB,
      score: {
        runs: sc?.runs ?? 0,
        wickets: sc?.wickets ?? 0,
        overs: sc?.overs ?? "0.0",
        runRate: sc?.runRate ?? 0,
        target: sc?.target ?? null,
      },
      teamASquad: match.teamASquad ?? [],
      teamBSquad: match.teamBSquad ?? [],
      batters: sc?.batters ?? [],
      bowlers: sc?.bowlers ?? [],
      recentBalls: balls.slice(0, 6).map((b) => ({
        seq: b.seq,
        over: b.over,
        ballInOver: b.ballInOver,
        batter: b.batterName,
        bowler: b.bowlerName,
        runsBatter: b.runsBatter,
        runsExtra: b.runsExtras,
        extraType: b.extraType,
        isWicket: b.isWicket,
        commentary: b.aiCommentary,
      })),
    };
  }, [match, scorecard, balls]);

  const liveBriefing = useMemo(() => {
    if (!matchContext) return "Select a match to send live metadata to Ask AI.";
    const { teamA, teamB, status, venue, tossInfo, battingTeam, score, batters, bowlers, recentBalls } =
      matchContext;
    if (status.toUpperCase() === "UPCOMING" && score.runs === 0 && score.overs === "0.0") {
      return `${teamA} vs ${teamB} is upcoming${venue ? ` at ${venue}` : ""}. ${
        tossInfo || "Waiting for the toss and opening delivery."
      }`;
    }
    const topBatter = [...batters].sort((a, b) => b.runs - a.runs)[0];
    const topBowler = [...bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
    const last = recentBalls[0];
    const parts = [
      `${teamA} vs ${teamB} (${status})${venue ? ` at ${venue}` : ""}: ${battingTeam} are ${score.runs}/${score.wickets} in ${score.overs} overs (CRR ${score.runRate.toFixed(2)})${
        score.target != null ? `, chasing ${score.target}` : ""
      }.`,
    ];
    if (topBatter) {
      parts.push(`Top scorer: ${topBatter.name} with ${topBatter.runs} (${topBatter.balls}).`);
    }
    if (topBowler) {
      parts.push(`Best bowler: ${topBowler.name} with ${topBowler.wickets}/${topBowler.runs} (${topBowler.overs}).`);
    }
    if (last?.commentary) {
      parts.push(`Latest ball: ${last.commentary}`);
    }
    return parts.join(" ");
  }, [matchContext]);

  async function submitQuestion(q: string) {
    if (!isMockMode && (!token || !user)) {
      onRequireAuth();
      return;
    }
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    const snapshot = matchContext
      ? `${matchContext.score.runs}/${matchContext.score.wickets} (${matchContext.score.overs} ov)`
      : "";
    try {
      const answer = await onAsk(trimmed, token, matchContext);
      setItems((prev) => [{ id: Date.now(), question: trimmed, answer, scoreSnapshot: snapshot }, ...prev]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not get an answer");
    } finally {
      setLoading(false);
    }
  }

  function handleForm(e: FormEvent) {
    e.preventDefault();
    submitQuestion(question);
  }

  function handleVoice() {
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript;
      if (transcript) setQuestion(transcript);
    };
    rec.onerror = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    rec.onend = () => {
      recognitionRef.current = null;
      setListening(false);
    };
    try {
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Live-Synced Match Metadata & Score Context */}
      {matchContext && (
        <div className="glass-card rounded-[24px] p-4 sm:p-5">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
              <Activity className="h-3.5 w-3.5" />
              Live Match Context Synced
            </div>
            <span className="tabular-nums rounded-full border border-white/12 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-white">
              {matchContext.score.runs}/{matchContext.score.wickets} · {matchContext.score.overs} ov
              · CRR {matchContext.score.runRate.toFixed(2)}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-200">{liveBriefing}</p>
          <p className="mt-2 text-[11px] text-zinc-500">
            {isMockMode
              ? `Local mock mode: grounded in simulated match data and last ${matchContext.recentBalls.length} deliveries.`
              : "Grounded server-side in recorded match data (scores, batters, bowlers, over runs, and last 10 deliveries)."}
          </p>
        </div>
      )}

      <div className="glass-card rounded-[24px] p-5">
        <div className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
          <Sparkles className="h-3.5 w-3.5 text-white" />
          Grounded AI Analyst
        </div>
        <h2 className="text-xl font-bold tracking-tight text-white">Ask the Match</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Answers are strictly grounded in live match metadata and recorded ball data — updates
          automatically as new deliveries arrive.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(chip)}
              className="rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleForm} className="mt-4 flex items-center gap-2.5">
          <label htmlFor="ask-ai-input" className="sr-only">
            Ask a grounded question about the match
          </label>
          <input
            id="ask-ai-input"
            type="text"
            maxLength={400}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              user || isMockMode
                ? "Ask to explain score, top batter, bowler, squads..."
                : "Sign in to ask AI"
            }
            className="flex-1 rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={handleVoice}
              aria-label="Voice input"
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                listening
                  ? "animate-pulse border-rose-500/50 bg-rose-500/20 text-rose-400"
                  : "border-white/[0.12] bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={loading || ((Boolean(user) || isMockMode) && !question.trim())}
            aria-label="Submit question"
            className="cta-white inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition hover:scale-[1.03] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-2.5 text-xs text-rose-400">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3">
        {loading && (
          <div className="glass-card rounded-2xl p-4">
            <div className="mb-2 h-3 w-1/3 rounded shimmer-line" />
            <div className="h-4 w-3/4 rounded shimmer-line" />
          </div>
        )}
        {items.length === 0 && !loading ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-zinc-500">
            Click any prompt above to ask about this match&apos;s live score, players, or metadata.
          </div>
        ) : (
          items.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card rounded-2xl p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <p className="font-medium">Q: {item.question}</p>
                {item.scoreSnapshot && (
                  <span className="tabular-nums text-[10px] text-zinc-500">
                    at {item.scoreSnapshot}
                  </span>
                )}
              </div>
              <div className="mt-2 flex items-start gap-2.5 text-sm leading-relaxed text-white">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                <p>{item.answer}</p>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
