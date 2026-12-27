"use client";

import { useState } from "react";
import { Award, CheckCircle2, Sparkles, Trophy } from "lucide-react";
import { InningsFullStats, InningsSummary, MatchFullStats, MatchHighlight } from "@/types/krikbuzz";

type HighlightTab = "all" | "centuries" | "halfCenturies" | "catchOuts" | "wickets" | "boundaries";

interface MatchScorecardPanelProps {
  stats: MatchFullStats | null;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  title?: string;
  compact?: boolean;
}

const HIGHLIGHT_TABS: Array<{ id: HighlightTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "centuries", label: "100s" },
  { id: "halfCenturies", label: "50s" },
  { id: "catchOuts", label: "Catch Outs" },
  { id: "wickets", label: "Wickets" },
  { id: "boundaries", label: "Boundaries" },
];

function highlightBadge(h: MatchHighlight) {
  switch (h.type) {
    case "CENTURY":
      return { label: "100", cls: "border-amber-400/50 bg-amber-400/20 text-amber-200" };
    case "HALF_CENTURY":
      return { label: "50", cls: "border-amber-500/35 bg-amber-500/15 text-amber-300" };
    case "CATCH_OUT":
      return { label: "CATCH", cls: "border-rose-500/40 bg-rose-500/20 text-rose-300" };
    case "WICKET":
      return { label: "W", cls: "border-rose-500/35 bg-rose-500/15 text-rose-400" };
    case "SIX":
      return { label: "6", cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" };
    case "FOUR":
      return { label: "4", cls: "border-violet-500/35 bg-violet-500/20 text-violet-300" };
    default:
      return { label: h.type, cls: "border-white/15 bg-white/[0.06] text-zinc-200" };
  }
}

function InningsCard({ inn, compact = false }: { inn: InningsFullStats; compact?: boolean }) {
  const sc = inn.scorecard;
  return (
    <div className="glass-card overflow-hidden rounded-[24px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-white/[0.02] px-5 py-3.5">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Innings {sc.innings}
          </p>
          <h3 className="text-base font-bold text-white">{sc.battingTeam || `Innings ${sc.innings}`}</h3>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-xl font-bold text-white">
            {sc.runs}/{sc.wickets}{" "}
            <span className="text-xs font-medium text-zinc-400">({sc.overs} ov)</span>
          </p>
          <p className="text-[11px] text-zinc-400">
            RR {sc.runRate.toFixed(2)} · Ext {inn.extras} · 4s {inn.fours} · 6s {inn.sixes}
          </p>
        </div>
      </div>

      <div className={`grid gap-4 p-4 sm:p-5 ${compact ? "grid-cols-1" : "lg:grid-cols-2"}`}>
        {/* Batting Table */}
        <div className="overflow-x-auto">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Batting
          </p>
          {!sc.batters || sc.batters.length === 0 ? (
            <p className="py-3 text-xs text-zinc-500">No batting data yet.</p>
          ) : (
            <table className="w-full min-w-[300px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-zinc-500">
                  <th className="pb-2 font-semibold">Batter</th>
                  <th className="pb-2 text-right font-semibold">R</th>
                  <th className="pb-2 text-right font-semibold">B</th>
                  <th className="pb-2 text-right font-semibold">4s</th>
                  <th className="pb-2 text-right font-semibold">6s</th>
                  <th className="pb-2 text-right font-semibold">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {sc.batters.map((bat) => (
                  <tr key={bat.name}>
                    <td className="py-2 pr-2">
                      <span className={bat.out ? "text-zinc-400" : "font-medium text-white"}>
                        {bat.name}
                        {!bat.out && <span className="ml-1 text-emerald-400">*</span>}
                      </span>
                      {bat.out && bat.wicketType && (
                        <span className="ml-1.5 text-[10px] uppercase text-zinc-500">
                          {bat.wicketType.replaceAll("_", " ")}
                        </span>
                      )}
                      {bat.runs >= 100 ? (
                        <span className="ml-1.5 rounded bg-amber-400/20 px-1 py-0.5 text-[9px] font-bold text-amber-200">
                          100
                        </span>
                      ) : bat.runs >= 50 ? (
                        <span className="ml-1.5 rounded bg-amber-500/15 px-1 py-0.5 text-[9px] font-bold text-amber-300">
                          50
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 text-right font-semibold text-white">{bat.runs}</td>
                    <td className="py-2 text-right text-zinc-400">{bat.balls}</td>
                    <td className="py-2 text-right text-zinc-400">{bat.fours}</td>
                    <td className="py-2 text-right text-zinc-400">{bat.sixes}</td>
                    <td className="py-2 text-right text-zinc-300">{bat.strikeRate.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Bowling Table */}
        <div className="overflow-x-auto">
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
            Bowling{sc.bowlingTeam ? ` · ${sc.bowlingTeam}` : ""}
          </p>
          {!sc.bowlers || sc.bowlers.length === 0 ? (
            <p className="py-3 text-xs text-zinc-500">No bowling data yet.</p>
          ) : (
            <table className="w-full min-w-[260px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] uppercase tracking-wider text-zinc-500">
                  <th className="pb-2 font-semibold">Bowler</th>
                  <th className="pb-2 text-right font-semibold">O</th>
                  <th className="pb-2 text-right font-semibold">R</th>
                  <th className="pb-2 text-right font-semibold">W</th>
                  <th className="pb-2 text-right font-semibold">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] tabular-nums">
                {sc.bowlers.map((bo) => (
                  <tr key={bo.name}>
                    <td className="py-2 pr-2 font-medium text-white">{bo.name}</td>
                    <td className="py-2 text-right text-zinc-400">{bo.overs}</td>
                    <td className="py-2 text-right text-zinc-300">{bo.runs}</td>
                    <td className="py-2 text-right font-semibold text-white">{bo.wickets}</td>
                    <td className="py-2 text-right text-zinc-300">{bo.economy.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function StateNotice({
  loading,
  error,
  onRetry,
}: {
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
}) {
  if (loading) {
    return (
      <div className="glass-card space-y-3 rounded-[24px] p-5">
        <div className="h-5 w-44 rounded shimmer-line" />
        <div className="h-24 w-full rounded shimmer-line" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-5 text-xs text-amber-200">
        <span>{error}</span>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-amber-400/40 px-3 py-1 font-semibold hover:bg-amber-500/20"
          >
            Retry
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="glass-card rounded-[24px] p-8 text-center text-xs text-zinc-500">
      No match stats available yet.
    </div>
  );
}

export function MatchScorecardPanel({
  stats,
  loading,
  error,
  onRetry,
  title = "Full Match Scorecard",
  compact = false,
}: MatchScorecardPanelProps) {
  if (!stats) {
    return <StateNotice loading={loading} error={error} onRetry={onRetry} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-white" />
          <h2 className="text-sm font-semibold text-white">
            {title} ({stats.innings.length} Innings)
          </h2>
        </div>
        {stats.result && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {stats.result}
          </span>
        )}
      </div>

      {/* Both Innings Scorecards */}
      <div className="space-y-3.5">
        {stats.innings.map((inn) => (
          <InningsCard key={inn.scorecard.innings} inn={inn} compact={compact} />
        ))}
      </div>
    </div>
  );
}

export function MatchHighlightsPanel({
  stats,
  loading,
  error,
  onRetry,
  inningsSummaries = [],
}: Omit<MatchScorecardPanelProps, "title" | "compact"> & { inningsSummaries?: InningsSummary[] }) {
  const [hlTab, setHlTab] = useState<HighlightTab>("all");

  if (!stats) {
    return <StateNotice loading={loading} error={error} onRetry={onRetry} />;
  }

  const activeHighlights: MatchHighlight[] =
    hlTab === "all" ? stats.highlights : stats.highlightsByCategory[hlTab] || [];

  const counts: Record<HighlightTab, number> = {
    all: stats.highlights.length,
    centuries: stats.highlightsByCategory.centuries.length,
    halfCenturies: stats.highlightsByCategory.halfCenturies.length,
    catchOuts: stats.highlightsByCategory.catchOuts.length,
    wickets: stats.highlightsByCategory.wickets.length,
    boundaries: stats.highlightsByCategory.boundaries.length,
  };

  return (
    <div className="space-y-4">
      {inningsSummaries.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {inningsSummaries.map((sum) => (
            <div
              key={sum.innings}
              className="glass-card rounded-[22px] border border-emerald-500/20 bg-emerald-500/[0.04] p-4 sm:p-5"
            >
              <div className="mb-2.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-emerald-300">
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

      <div className="glass-card rounded-[24px] p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Award className="h-4 w-4 text-amber-300" />
          <h3 className="text-sm font-semibold text-white">Match Highlights</h3>
        </div>
        <div
          role="tablist"
          aria-label="Highlight filters"
          className="flex flex-wrap gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1"
        >
          {HIGHLIGHT_TABS.map((t) => {
            const active = hlTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setHlTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-[11px] font-semibold transition ${
                  active ? "cta-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`tabular-nums rounded-full px-1.5 py-px text-[10px] ${
                    active ? "bg-zinc-950/15 text-zinc-900" : "bg-white/[0.08] text-zinc-300"
                  }`}
                >
                  {counts[t.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {activeHighlights.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-zinc-500">
          <Sparkles className="h-3.5 w-3.5" />
          No highlights recorded in this category yet.
        </div>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {activeHighlights.map((h, idx) => {
            const badge = highlightBadge(h);
            return (
              <li
                key={`${h.seq}-${h.type}-${idx}`}
                className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5 text-xs"
              >
                <span
                  className={`shrink-0 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                >
                  {badge.label}
                </span>
                <div className="min-w-0">
                  <p className="text-zinc-200">{h.description}</p>
                  <p className="tabular-nums mt-0.5 text-[10px] text-zinc-500">
                    Inn {h.innings} · seq #{h.seq}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      </div>
    </div>
  );
}
