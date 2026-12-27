"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Lock, Target, Trophy } from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { LeaderboardEntry, MatchData, Prediction, User } from "@/types/krikbuzz";

interface PredictionsViewProps {
  mode: "predict" | "leaderboard";
  stacked?: boolean;
  match: MatchData | null;
  myPredictions: Prediction[];
  leaderboard: LeaderboardEntry[];
  leaderboardLoading?: boolean;
  user: User | null;
  isMockMode: boolean;
  token: string | null;
  onSubmitPrediction: (
    innings: number,
    over: number,
    bucket: "0-5" | "6-10" | "11+",
    token: string | null
  ) => Promise<Prediction>;
  onRequireAuth: () => void;
}

const BUCKETS: Array<{ value: "0-5" | "6-10" | "11+"; label: string; desc: string }> = [
  { value: "0-5", label: "0–5", desc: "Tight over" },
  { value: "6-10", label: "6–10", desc: "Par over" },
  { value: "11+", label: "11+", desc: "Explosive over" },
];

export function PredictionsView({
  mode,
  stacked = false,
  match,
  myPredictions,
  leaderboard,
  leaderboardLoading = false,
  user,
  isMockMode,
  token,
  onSubmitPrediction,
  onRequireAuth,
}: PredictionsViewProps) {
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const currentInnings = match?.currentInnings ?? 1;
  const currentOver = match?.currentOver ?? 1;
  const targetOver = currentOver + 1;
  const maxOvers = match?.oversPerInnings ?? 5;
  const isMatchLive = (match?.status || "").toUpperCase() === "LIVE";
  const hasNextOver = targetOver <= maxOvers;

  const existingForTarget = myPredictions.find(
    (p) => p.innings === currentInnings && p.over === targetOver
  );
  const canPredict = isMatchLive && hasNextOver && !existingForTarget && !submitting;

  useEffect(() => {
    setFeedback(null);
  }, [match?.id, currentInnings, currentOver]);

  async function handlePick(bucket: "0-5" | "6-10" | "11+") {
    if (!isMockMode && (!token || !user)) {
      onRequireAuth();
      return;
    }
    if (!canPredict) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSubmitPrediction(currentInnings, targetOver, bucket, token);
      setFeedback({
        ok: true,
        text: `Locked in ${bucket} runs for Innings ${currentInnings}, Over ${targetOver}.`,
      });
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof ApiClientError ? err.message : "Could not submit prediction",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className={
        mode === "predict" && !stacked
          ? "grid gap-4 lg:grid-cols-[1.25fr_1fr]"
          : "space-y-4"
      }
    >
      {mode === "predict" && (
        <div className="space-y-4">
          {/* Active Prediction Card */}
          <div className="glass-card rounded-[24px] p-5">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                  <Target className="h-3.5 w-3.5 text-white" />
                  Live Over Prediction
                </div>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-white">
                  {hasNextOver ? `Predict Over ${targetOver}` : "Predictions Closed"}
                  <span className="ml-2 text-sm font-normal text-zinc-400">
                    Innings {currentInnings}
                  </span>
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-[11px] font-semibold text-amber-300">
                <Lock className="h-3 w-3" />
                {!isMatchLive
                  ? "Match not live"
                  : !hasNextOver
                  ? "Final over — closed"
                  : existingForTarget
                  ? `Over ${targetOver} locked in`
                  : `Over ${currentOver} locked`}
              </span>
            </div>

            <p className="mb-4 text-xs text-zinc-400">
              {!hasNextOver ? (
                <>All overs in Innings {currentInnings} have already started.</>
              ) : (
                <>
                  How many total runs will be scored in Over {targetOver}? Exact bucket earns{" "}
                  <span className="font-semibold text-emerald-400">+10 pts</span>, adjacent earns{" "}
                  <span className="font-semibold text-amber-300">+3 pts</span>.
                </>
              )}
            </p>

            <div className="grid grid-cols-3 gap-3">
              {BUCKETS.map((b) => {
                const picked = existingForTarget?.bucket === b.value;
                return (
                  <motion.button
                    key={b.value}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    disabled={!canPredict}
                    onClick={() => handlePick(b.value)}
                    className={`flex flex-col items-center justify-center rounded-2xl border px-3 py-5 transition focus-visible:outline-2 focus-visible:outline-white/70 disabled:cursor-not-allowed ${
                      picked
                        ? "cta-white border-transparent"
                        : "border-white/[0.1] bg-white/[0.04] text-white hover:border-white/25 hover:bg-white/[0.08]"
                    }`}
                  >
                    <span className="tabular-nums text-2xl font-bold">{b.label}</span>
                    <span
                      className={`mt-1 text-[11px] ${
                        picked ? "text-zinc-700" : "text-zinc-400"
                      }`}
                    >
                      {b.desc}
                    </span>
                    {picked && <CheckCircle2 className="mt-2 h-4 w-4 text-zinc-950" />}
                  </motion.button>
                );
              })}
            </div>

            {feedback && (
              <div
                role="status"
                className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  feedback.ok
                    ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                    : "border-rose-500/30 bg-rose-500/15 text-rose-300"
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          {/* Prediction History */}
          <div className="glass-card rounded-[24px] p-5">
            <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
              My Predictions History
            </h3>
            {myPredictions.length === 0 ? (
              <p className="py-5 text-center text-xs text-zinc-500">
                Lock in a bucket above — results score automatically when the over ends.
              </p>
            ) : (
              <div className="space-y-2">
                {myPredictions.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-semibold text-white">
                        Inn {p.innings} · Over {p.over}
                      </span>
                      <span className="rounded-lg border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-zinc-200">
                        {p.bucket}
                      </span>
                    </div>
                    {p.scored ? (
                      <span
                        className={`tabular-nums rounded-full px-2.5 py-0.5 font-bold ${
                          p.pointsAwarded === 10
                            ? "bg-emerald-500/15 text-emerald-400"
                            : p.pointsAwarded === 3
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-white/[0.06] text-zinc-400"
                        }`}
                      >
                        +{p.pointsAwarded} pts
                      </span>
                    ) : (
                      <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 font-semibold text-violet-300">
                        Pending
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Leaderboard */}
      <div className="glass-card overflow-hidden rounded-[24px]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-300" />
            <h3 className="text-sm font-semibold text-white">Live Leaderboard</h3>
          </div>
          <span className="text-[11px] text-zinc-500">Auto-updates per over</span>
        </div>

        {leaderboardLoading && leaderboard.length === 0 ? (
          <p className="p-8 text-center text-xs text-zinc-400">Loading leaderboard...</p>
        ) : leaderboard.length === 0 ? (
          <p className="p-8 text-center text-xs text-zinc-500">
            No scored predictions yet. Be the first on the board!
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {leaderboard.map((entry) => {
              const isMe = user?.id === entry.userId || entry.userId === "local-user";
              return (
                <div
                  key={entry.userId}
                  className={`flex items-center justify-between px-5 py-3 text-sm transition ${
                    isMe ? "bg-white/[0.08]" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`tabular-nums flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                        entry.rank === 1
                          ? "bg-white text-zinc-950"
                          : entry.rank === 2
                          ? "bg-white/20 text-white"
                          : "bg-white/[0.06] text-zinc-400"
                      }`}
                    >
                      #{entry.rank}
                    </span>
                    <div>
                      <p className="font-semibold text-white">{entry.name}</p>
                      <p className="tabular-nums text-[11px] text-zinc-500">
                        {entry.correctPredictions}/{entry.totalPredictions} exact calls
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-400">
                    {entry.points} pts
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
