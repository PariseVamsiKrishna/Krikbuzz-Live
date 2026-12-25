"use client";

import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Radio,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { CategoryMatchesPage, MatchCategory } from "@/types/krikbuzz";

interface MatchesBoardViewProps {
  category: MatchCategory;
  onChangeCategory: (category: MatchCategory) => void;
  data: CategoryMatchesPage | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onPageChange: (page: number) => void;
  onSelectMatch: (matchId: string) => void;
  hideTabs?: boolean;
}

const TABS: Array<{
  key: MatchCategory;
  label: string;
  empty: string;
  badgeLabel: string;
  badgeCls: string;
  cta: string;
}> = [
  {
    key: "live",
    label: "Live",
    empty: "No matches live right now.",
    badgeLabel: "LIVE",
    badgeCls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
    cta: "Open Live Dashboard",
  },
  {
    key: "upcoming",
    label: "Upcoming",
    empty: "No upcoming matches scheduled yet.",
    badgeLabel: "UPCOMING",
    badgeCls: "border-amber-500/35 bg-amber-500/15 text-amber-300",
    cta: "View Match Info & Squads",
  },
  {
    key: "completed",
    label: "Completed",
    empty: "No completed matches yet.",
    badgeLabel: "COMPLETED",
    badgeCls: "border-white/15 bg-white/[0.06] text-zinc-300",
    cta: "View Match Summary & Stats",
  },
];

function CategoryIcon({ kind, className = "h-4 w-4" }: { kind: MatchCategory; className?: string }) {
  if (kind === "live") return <Radio className={`${className} text-emerald-400`} />;
  if (kind === "upcoming") return <CalendarClock className={`${className} text-amber-300`} />;
  return <CheckCircle2 className={`${className} text-zinc-400`} />;
}

export function MatchesBoardView({
  category,
  onChangeCategory,
  data,
  loading,
  error,
  onRetry,
  onPageChange,
  onSelectMatch,
  hideTabs = false,
}: MatchesBoardViewProps) {
  const activeTab = TABS.find((t) => t.key === category) ?? TABS[0];
  const matches = data?.category === category ? data.matches : [];
  const totalElements = data?.category === category ? data.totalElements : 0;
  const page = data?.category === category ? data.page : 0;
  const size = data?.category === category ? data.size : 6;
  const totalPages = Math.max(1, data?.category === category ? data.totalPages : 1);
  const hasPrev = data?.category === category ? data.hasPrev : false;
  const hasNext = data?.category === category ? data.hasNext : false;
  const startItem = totalElements === 0 ? 0 : page * size + 1;
  const endItem = Math.min(totalElements, page * size + matches.length);

  return (
    <div className="space-y-6">
      {/* Category Tabs (hidden on desktop when rendered in HomeSidebar) */}
      <div
        role="tablist"
        aria-label="Match categories"
        className={`${hideTabs ? "md:hidden " : ""}flex flex-wrap items-center gap-2.5 sm:gap-3`}
      >
        {TABS.map((tab) => {
          const selected = tab.key === category;
          const count = data?.counts?.[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onChangeCategory(tab.key)}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-white/70 sm:text-sm ${
                selected
                  ? "border-white bg-white text-zinc-950 shadow-[0_0_24px_rgba(255,255,255,0.16)]"
                  : "border-white/12 bg-white/[0.04] text-zinc-300 hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
              }`}
            >
              <CategoryIcon
                kind={tab.key}
                className={`h-3.5 w-3.5 ${selected ? "!text-zinc-900" : ""}`}
              />
              <span>{tab.label}</span>
              {typeof count === "number" && (
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    selected ? "bg-zinc-950/12 text-zinc-900" : "bg-white/[0.08] text-zinc-300"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-amber-400/40 px-3 py-1 font-semibold transition hover:bg-amber-500/20"
          >
            Retry
          </button>
        </div>
      )}

      {loading && matches.length === 0 ? (
        <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card rounded-[24px] p-5">
              <div className="mb-3 h-4 w-20 rounded shimmer-line" />
              <div className="mb-2 h-6 w-2/3 rounded shimmer-line" />
              <div className="h-4 w-1/2 rounded shimmer-line" />
            </div>
          ))}
        </div>
      ) : matches.length === 0 ? (
        <div className="glass-card rounded-[22px] px-5 py-10 text-center text-sm text-zinc-400">
          {error ? "Could not load matches right now." : activeTab.empty}
        </div>
      ) : (
        <div className={`grid gap-3.5 md:grid-cols-2 xl:grid-cols-3 ${loading ? "opacity-60 transition" : ""}`}>
          {matches.map((m, idx) => {
            const sc = m.scorecard;
            const oversLabel = m.oversPerInnings ? `T${m.oversPerInnings}` : "Live";
            const showScore = category !== "upcoming" || sc.legalBalls > 0 || sc.runs > 0;
            return (
              <motion.button
                key={m.id}
                type="button"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: idx * 0.04 }}
                onClick={() => onSelectMatch(m.id)}
                className="glass-card group flex flex-col rounded-[24px] p-5 text-left transition hover:border-white/25 hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${activeTab.badgeCls}`}
                  >
                    {category === "live" && (
                      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    )}
                    {activeTab.badgeLabel}
                  </span>
                  <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                    {oversLabel}
                  </span>
                </div>

                <h3 className="flex flex-wrap items-center gap-2 text-lg font-bold tracking-tight text-white">
                  <span className="inline-flex items-center gap-1.5">
                    <CountryFlag team={m.teamA} className="h-4 w-6" />
                    {m.teamA}
                  </span>
                  <span className="font-normal text-zinc-500">vs</span>
                  <span className="inline-flex items-center gap-1.5">
                    <CountryFlag team={m.teamB} className="h-4 w-6" />
                    {m.teamB}
                  </span>
                </h3>

                {showScore ? (
                  <div className="mt-2.5 flex items-baseline gap-2.5">
                    <span className="tabular-nums text-2xl font-bold text-white">
                      {sc.runs}/{sc.wickets}
                    </span>
                    <span className="tabular-nums text-xs text-zinc-400">
                      ({sc.overs} ov · CRR {sc.runRate.toFixed(2)})
                    </span>
                  </div>
                ) : (
                  <p className="mt-2.5 text-xs font-medium text-amber-200/80">
                    {m.scheduledAt
                      ? `Starts ${new Date(m.scheduledAt).toLocaleString(undefined, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}`
                      : m.tossInfo || "Starting soon"}
                  </p>
                )}

                {category === "completed" && m.result && (
                  <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3 shrink-0" />
                    {m.result}
                  </p>
                )}

                {m.venue && (
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-400">
                    <MapPin className="h-3 w-3 shrink-0 text-zinc-500" />
                    <span className="truncate">{m.venue}</span>
                  </p>
                )}

                <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs font-semibold text-zinc-300 group-hover:text-white">
                  <span>{activeTab.cta}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {totalElements > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-4 text-xs text-zinc-400">
          <span className="tabular-nums">
            Showing <strong className="text-zinc-200">{startItem}–{endItem}</strong> of{" "}
            <strong className="text-zinc-200">{totalElements}</strong>
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onPageChange(Math.max(0, page - 1))}
              disabled={!hasPrev || loading}
              className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 font-semibold text-zinc-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>

            <span className="tabular-nums px-2 font-medium text-zinc-300">
              Page {page + 1} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={!hasNext || loading}
              className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 font-semibold text-zinc-200 transition hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
