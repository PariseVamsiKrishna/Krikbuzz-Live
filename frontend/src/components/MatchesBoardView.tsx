"use client";

import { motion } from "framer-motion";
import { ArrowRight, CalendarClock, CheckCircle2, MapPin, Radio } from "lucide-react";
import { MatchData } from "@/types/krikbuzz";

interface MatchesBoardViewProps {
  matches: MatchData[];
  loading: boolean;
  onSelectMatch: (matchId: string) => void;
}

const SECTIONS: Array<{
  key: "LIVE" | "UPCOMING" | "COMPLETED";
  title: string;
  empty: string;
  badgeCls: string;
}> = [
  {
    key: "LIVE",
    title: "Live Matches",
    empty: "No matches live right now.",
    badgeCls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  },
  {
    key: "UPCOMING",
    title: "Upcoming Matches",
    empty: "No upcoming matches scheduled yet.",
    badgeCls: "border-amber-500/35 bg-amber-500/15 text-amber-300",
  },
  {
    key: "COMPLETED",
    title: "Completed Matches",
    empty: "No completed matches yet.",
    badgeCls: "border-white/15 bg-white/[0.06] text-zinc-300",
  },
];

function SectionIcon({ kind }: { kind: "LIVE" | "UPCOMING" | "COMPLETED" }) {
  if (kind === "LIVE") return <Radio className="h-4 w-4 text-emerald-400" />;
  if (kind === "UPCOMING") return <CalendarClock className="h-4 w-4 text-amber-300" />;
  return <CheckCircle2 className="h-4 w-4 text-zinc-400" />;
}

export function MatchesBoardView({ matches, loading, onSelectMatch }: MatchesBoardViewProps) {
  if (loading && matches.length === 0) {
    return (
      <div className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <div key={i} className="glass-card rounded-[24px] p-5">
            <div className="mb-3 h-4 w-20 rounded shimmer-line" />
            <div className="mb-2 h-6 w-2/3 rounded shimmer-line" />
            <div className="h-4 w-1/2 rounded shimmer-line" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {SECTIONS.map((section) => {
        const items = matches.filter((m) => (m.status || "LIVE").toUpperCase() === section.key);
        return (
          <section key={section.key} aria-labelledby={`matches-${section.key.toLowerCase()}`}>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SectionIcon kind={section.key} />
                <h2
                  id={`matches-${section.key.toLowerCase()}`}
                  className="text-base font-semibold tracking-tight text-white"
                >
                  {section.title}
                </h2>
                <span className="tabular-nums rounded-full border border-white/10 bg-white/[0.05] px-2 py-0.5 text-[11px] font-medium text-zinc-400">
                  {items.length}
                </span>
              </div>
            </div>

            {items.length === 0 ? (
              <div className="glass-card rounded-[22px] px-5 py-6 text-xs text-zinc-500">
                {section.empty}
              </div>
            ) : (
              <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                {items.map((m, idx) => {
                  const sc = m.scorecard;
                  const oversLabel = m.oversPerInnings ? `T${m.oversPerInnings}` : "Live";
                  const showScore = section.key !== "UPCOMING" || sc.legalBalls > 0 || sc.runs > 0;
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
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${section.badgeCls}`}
                        >
                          {section.key === "LIVE" && (
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                          )}
                          {section.key}
                        </span>
                        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-400">
                          {oversLabel}
                        </span>
                      </div>

                      <h3 className="text-lg font-bold tracking-tight text-white">
                        {m.teamA} <span className="font-normal text-zinc-500">vs</span> {m.teamB}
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

                      {section.key === "COMPLETED" && m.result && (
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
                        <span>
                          {section.key === "LIVE"
                            ? "Open Live Dashboard"
                            : section.key === "UPCOMING"
                            ? "View Match Info & Squads"
                            : "View Match Summary & Stats"}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
