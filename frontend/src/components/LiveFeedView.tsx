"use client";

import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import { Ball, FeedFilter, InningsSummary } from "@/types/krikbuzz";

interface LiveFeedViewProps {
  balls: Ball[];
  filter: FeedFilter;
  onChangeFilter: (filter: FeedFilter) => void;
  searchQuery: string;
  loading: boolean;
  inningsSummaries?: InningsSummary[];
}

function outcomeBadge(ball: Ball) {
  if (ball.isWicket) return { label: "W", cls: "bg-rose-500/20 text-rose-400 border-rose-500/35" };
  if (ball.extraType === "WIDE") return { label: `${ball.totalRuns} WD`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" };
  if (ball.extraType === "NO_BALL") return { label: `${ball.totalRuns} NB`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" };
  if (ball.runsBatter === 6) return { label: "6", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35" };
  if (ball.runsBatter === 4) return { label: "4", cls: "bg-violet-500/20 text-violet-300 border-violet-500/35" };
  return { label: String(ball.totalRuns), cls: "bg-white/[0.06] text-zinc-200 border-white/[0.1]" };
}

const FILTER_TABS: Array<{ id: FeedFilter; label: string }> = [
  { id: "all", label: "All Balls" },
  { id: "highlights", label: "Boundaries & Wickets" },
];

export function LiveFeedView({
  balls,
  filter,
  onChangeFilter,
  searchQuery,
  loading,
  inningsSummaries = [],
}: LiveFeedViewProps) {
  const q = searchQuery.trim().toLowerCase();
  const filteredBalls = balls.filter((b) => {
    if (filter === "highlights" && !b.isWicket && b.runsBatter !== 4 && b.runsBatter !== 6) {
      return false;
    }
    if (!q) return true;
    return (
      b.batterName.toLowerCase().includes(q) ||
      b.bowlerName.toLowerCase().includes(q) ||
      (b.aiCommentary || "").toLowerCase().includes(q)
    );
  });

  if (loading && balls.length === 0) {
    return (
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="glass-card rounded-2xl p-4">
            <div className="mb-2 h-4 w-32 rounded shimmer-line" />
            <div className="h-3.5 w-full rounded shimmer-line" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Commentary filters"
        className="inline-flex flex-wrap gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1"
      >
        {FILTER_TABS.map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeFilter(t.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-white/70 ${
                active ? "cta-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {inningsSummaries.length > 0 && (
        <div className="space-y-2.5">
          {inningsSummaries.map((sum) => (
            <div
              key={sum.innings}
              className="glass-card rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.04] p-4"
            >
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Innings {sum.innings} · AI Summary
              </div>
              <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-200 sm:text-[13px]">
                {sum.highlights.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="tabular-nums mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-white">
                      {i + 1}
                    </span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {filteredBalls.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center">
          <p className="text-sm font-semibold text-white">
            {balls.length === 0 ? "No deliveries recorded yet" : "No deliveries match this filter"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {balls.length === 0
              ? "Ball-by-ball updates will appear here as soon as play starts."
              : "Try switching back to All Balls or clearing your search query."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredBalls.map((ball, idx) => {
            const badge = outcomeBadge(ball);
            const prevBall = idx > 0 ? filteredBalls[idx - 1] : null;
            const showInningsHeader = !prevBall || prevBall.innings !== ball.innings;
            return (
              <div key={ball.seq} className="space-y-2">
                {showInningsHeader && (
                  <p className="px-1 pt-1 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                    Innings {ball.innings}
                  </p>
                )}
                <motion.article
                  layout
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className="glass-card rounded-2xl p-4 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="tabular-nums rounded-xl border border-white/[0.08] bg-white/[0.05] px-2.5 py-1 text-xs font-semibold text-zinc-200">
                        {ball.over - 1}.{ball.ballInOver}
                      </span>
                      <span
                        className={`tabular-nums inline-flex min-w-10 items-center justify-center rounded-xl border px-2.5 py-1 text-xs font-bold ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <div className="text-xs sm:text-sm">
                        <span className="font-semibold text-white">{ball.bowlerName}</span>
                        <span className="mx-1.5 text-zinc-500">to</span>
                        <span className="font-semibold text-white">{ball.batterName}</span>
                      </div>
                    </div>
                    <span className="tabular-nums text-[11px] font-medium text-zinc-400">
                      {ball.scorecard.runs}/{ball.scorecard.wickets} · seq #{ball.seq}
                    </span>
                  </div>

                  <div className="mt-3 flex items-start gap-2.5 text-xs leading-relaxed text-zinc-300 sm:text-[13.5px]">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    {ball.aiCommentary ? (
                      <p>{ball.aiCommentary}</p>
                    ) : idx < 2 ? (
                      <span className="inline-flex h-4 w-48 animate-pulse rounded shimmer-line" aria-label="Generating commentary" />
                    ) : (
                      <p className="italic text-zinc-500">No commentary recorded.</p>
                    )}
                  </div>
                </motion.article>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
