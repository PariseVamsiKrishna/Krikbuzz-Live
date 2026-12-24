"use client";

import { motion } from "framer-motion";
import { Sparkles, Trophy } from "lucide-react";
import { MatchScorecardPanel } from "@/components/MatchScorecardPanel";
import { Ball, FeedFilter, InningsSummary, MatchFullStats, Scorecard } from "@/types/krikbuzz";

interface LiveFeedViewProps {
  balls: Ball[];
  scorecard: Scorecard | null;
  inningsSummaries: InningsSummary[];
  isCompleted?: boolean;
  fullStats?: MatchFullStats | null;
  fullStatsLoading?: boolean;
  fullStatsError?: string | null;
  onRetryFullStats?: () => void;
  filter: FeedFilter;
  onChangeFilter: (filter: FeedFilter) => void;
  searchQuery: string;
  loading: boolean;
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
  { id: "summary", label: "Innings Summary" },
];

export function LiveFeedView({
  balls,
  scorecard,
  inningsSummaries,
  isCompleted = false,
  fullStats = null,
  fullStatsLoading = false,
  fullStatsError = null,
  onRetryFullStats,
  filter,
  onChangeFilter,
  searchQuery,
  loading,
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
      {/* Sub-tabs */}
      <div
        role="tablist"
        aria-label="Feed filters"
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

      {/* Innings Summary Banners */}
      {(filter === "summary" || filter === "all") && inningsSummaries.length > 0 && (
        <div className="space-y-3">
          {inningsSummaries.map((sum) => (
            <div
              key={sum.innings}
              className="glass-card rounded-2xl border-emerald-500/25 p-4"
            >
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
                <Trophy className="h-3.5 w-3.5" />
                Innings {sum.innings} Summary · AI Highlights
              </div>
              <ul className="space-y-1.5 text-sm text-zinc-200">
                {sum.highlights.map((line, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-white" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {filter === "summary" && inningsSummaries.length === 0 && !isCompleted && (
        <div className="glass-card rounded-2xl p-8 text-center">
          <Trophy className="mx-auto mb-2 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-semibold text-white">No innings summary yet</p>
          <p className="mt-1 text-xs text-zinc-400">
            AI generates 3 grounded highlights as soon as an innings concludes.
          </p>
        </div>
      )}

      {/* Full Both-Innings Scorecard & Highlights for Completed Matches */}
      {(isCompleted || filter === "summary") && (fullStats || fullStatsLoading || fullStatsError) && (
        <MatchScorecardPanel
          stats={fullStats}
          loading={fullStatsLoading}
          error={fullStatsError}
          onRetry={onRetryFullStats}
          title={isCompleted ? "Completed Match Scorecard" : "Match Scorecard"}
          compact={!isCompleted}
        />
      )}

      {/* Compact Batting / Bowling Snapshot (live in-progress matches only) */}
      {!isCompleted && filter === "all" && scorecard && ((scorecard.batters?.length || 0) > 0 || (scorecard.bowlers?.length || 0) > 0) && (
        <div className="grid gap-3 md:grid-cols-2">
          {scorecard.batters && scorecard.batters.length > 0 && (
            <div className="glass-card overflow-hidden rounded-2xl">
              <div className="border-b border-white/[0.08] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Batting Card
              </div>
              <div className="divide-y divide-white/[0.06] text-xs">
                {scorecard.batters.slice(-4).reverse().map((bat) => (
                  <div key={bat.name} className="flex items-center justify-between px-4 py-2.5">
                    <span className={bat.out ? "text-zinc-400" : "font-medium text-white"}>
                      {bat.name}
                      {!bat.out && <span className="ml-1 text-emerald-400">*</span>}
                    </span>
                    <span className="tabular-nums text-zinc-300">
                      <strong className="text-white">{bat.runs}</strong> ({bat.balls}) · SR{" "}
                      {bat.strikeRate.toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {scorecard.bowlers && scorecard.bowlers.length > 0 && (
            <div className="glass-card overflow-hidden rounded-2xl">
              <div className="border-b border-white/[0.08] px-4 py-2.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
                Bowling Card
              </div>
              <div className="divide-y divide-white/[0.06] text-xs">
                {scorecard.bowlers.slice(-4).reverse().map((bo) => (
                  <div key={bo.name} className="flex items-center justify-between px-4 py-2.5">
                    <span className="font-medium text-white">{bo.name}</span>
                    <span className="tabular-nums text-zinc-300">
                      <strong className="text-white">
                        {bo.wickets}/{bo.runs}
                      </strong>{" "}
                      ({bo.overs}) · Econ {bo.economy.toFixed(1)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Ball-by-ball feed */}
      {filter !== "summary" && (
        filteredBalls.length === 0 ? (
          <div className="glass-card rounded-2xl p-8 text-center">
            <p className="text-sm font-semibold text-white">No deliveries match this filter</p>
            <p className="mt-1 text-xs text-zinc-400">
              Try switching back to All Balls or clearing your search query.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredBalls.map((ball) => {
              const badge = outcomeBadge(ball);
              return (
                <motion.article
                  key={ball.seq}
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
                    ) : (
                      <div className="h-4 w-3/4 rounded shimmer-line" aria-label="Generating AI commentary" />
                    )}
                  </div>
                </motion.article>
              );
            })}
          </div>
        )
      )}
    </div>
  );
}
