"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Flame,
  Gauge,
  Sparkles,
  TrendingUp,
  Zap,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { OVERS_PER_INNINGS } from "@/lib/mockEngine";
import { Ball, MatchData, NavView, OverStat, Scorecard } from "@/types/krikbuzz";

interface OverviewViewProps {
  match: MatchData | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  overStats: OverStat[];
  onNavigate: (view: NavView) => void;
}

function ballChipStyle(ball: Ball) {
  if (ball.isWicket) return { label: "W", cls: "bg-rose-500/20 text-rose-400 border-rose-500/30" };
  if (ball.runsBatter === 6) return { label: "6", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" };
  if (ball.runsBatter === 4) return { label: "4", cls: "bg-violet-500/20 text-violet-300 border-violet-500/30" };
  if (ball.extraType === "WIDE") return { label: `${ball.totalRuns}w`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/30" };
  if (ball.extraType === "NO_BALL") return { label: `${ball.totalRuns}nb`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/30" };
  if (ball.totalRuns === 0) return { label: "•", cls: "bg-white/[0.05] text-zinc-400 border-white/[0.08]" };
  return { label: String(ball.totalRuns), cls: "bg-white/[0.08] text-white border-white/[0.12]" };
}

export function OverviewView({
  match,
  scorecard,
  balls,
  overStats,
  onNavigate,
}: OverviewViewProps) {
  const [hoveredOver, setHoveredOver] = useState<number | null>(null);

  const runs = scorecard?.runs ?? 0;
  const wickets = scorecard?.wickets ?? 0;
  const legalBalls = scorecard?.legalBalls ?? 0;
  const crr = scorecard?.runRate ?? 0;
  const oversStr = scorecard?.overs ?? "0.0";
  const oversNumeric = parseFloat(oversStr) || 0;
  const target = scorecard?.target ?? null;
  const innings = scorecard?.innings ?? match?.currentInnings ?? 1;
  const currentOver = match?.currentOver ?? Math.floor(legalBalls / 6) + 1;

  const lastSix = balls.slice(0, 6).reverse();
  const latestThree = balls.slice(0, 3);
  const lastBall = balls[0];

  const oversPerInnings = match?.oversPerInnings ?? OVERS_PER_INNINGS;
  const totalLegalBalls = oversPerInnings * 6;
  const currentOverRuns = overStats.find((o) => o.over === currentOver)?.runs ?? 0;
  const projectedScore = legalBalls > 0 ? Math.round((runs * totalLegalBalls) / legalBalls) : 0;
  const runsNeeded = target != null ? Math.max(0, target - runs) : null;
  const ballsLeft = Math.max(0, totalLegalBalls - legalBalls);

  // Build balanced Manhattan chart slots starting from 5 overs and expanding as overs are bowled
  const slotCount = Math.max(Math.min(oversPerInnings, 5), overStats.length, currentOver);
  const chartData: OverStat[] = Array.from({ length: slotCount }, (_, idx) => {
    const o = idx + 1;
    return overStats.find((s) => s.over === o) || { over: o, runs: 0, wickets: 0, balls: 0 };
  });
  const maxRuns = Math.max(12, ...chartData.map((d) => d.runs));

  // Circular ring gauge progress
  const progressPct =
    innings === 2 && target != null && target > 0
      ? Math.min(100, Math.round((runs / target) * 100))
      : Math.min(100, Math.round((legalBalls / totalLegalBalls) * 100));

  const ringSize = 186;
  const strokeWidth = 18;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progressPct / 100) * circumference;

  return (
    <div className="space-y-4">
      {/* Top 3-Column KPI Bento Row */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        {/* Card 1: Live Score */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="glass-card rounded-[22px] p-4 sm:p-5 transition-colors"
        >
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-[0_4px_14px_rgba(255,255,255,0.2)]">
              <Zap className="h-4 w-4" strokeWidth={2.3} />
            </span>
            <span className="text-xs font-medium text-zinc-400">
              Score · {scorecard?.battingTeam || match?.teamA || "IND"}
            </span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="tabular-nums text-[36px] leading-none font-bold tracking-tight text-white">
              <AnimatedNumber value={runs} />/{wickets}
            </span>
            {lastBall?.isWicket ? (
              <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-400">
                WICKET
              </span>
            ) : (
              <span className="tabular-nums rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                +{currentOverRuns} ov
              </span>
            )}
          </div>
        </motion.div>

        {/* Card 2: Overs & CRR */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.06 }}
          className="glass-card rounded-[22px] p-4 sm:p-5 transition-colors"
        >
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-400/90 text-white shadow-[0_4px_16px_rgba(167,139,250,0.35)]">
              <Gauge className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="text-xs font-medium text-zinc-400">Overs &amp; CRR</span>
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="tabular-nums text-[36px] leading-none font-bold tracking-tight text-white">
              <AnimatedNumber value={oversNumeric} decimals={1} />
            </span>
            <span className="tabular-nums rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
              CRR {crr.toFixed(2)}
            </span>
          </div>
        </motion.div>

        {/* Card 3: Projected / Need to Win + Last 6 balls */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.12 }}
          className="glass-card rounded-[22px] p-4 sm:p-5 transition-colors"
        >
          <div className="mb-3 flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 text-zinc-950 shadow-[0_4px_16px_rgba(251,191,36,0.35)]">
              <Flame className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="text-xs font-medium text-zinc-400">
              {runsNeeded != null ? "Need to Win" : "Projected"}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="tabular-nums text-[36px] leading-none font-bold tracking-tight text-white">
              <AnimatedNumber value={runsNeeded != null ? runsNeeded : projectedScore} />
            </span>
            {runsNeeded != null ? (
              <span className="tabular-nums rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                {ballsLeft}b left
              </span>
            ) : (
              <span className="text-[11px] font-medium text-zinc-400">T{oversPerInnings} par</span>
            )}
          </div>
          <div className="mt-2.5 flex items-center gap-1">
            {lastSix.length === 0 ? (
              <span className="text-[11px] text-zinc-500">Awaiting first delivery</span>
            ) : (
              lastSix.map((b) => {
                const chip = ballChipStyle(b);
                return (
                  <span
                    key={b.seq}
                    className={`tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full border px-1 text-[10px] font-bold ${chip.cls}`}
                  >
                    {chip.label}
                  </span>
                );
              })
            )}
          </div>
        </motion.div>
      </div>

      {/* Middle Asymmetric 2-Column Bento Row (65% / 35%) */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[1.85fr_1fr]">
        {/* Left: Runs Per Over Manhattan Chart */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.14 }}
          className="glass-card flex min-h-[290px] flex-col rounded-[24px] p-5"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-white">Runs per over</h2>
              <p className="text-[11px] text-zinc-500">Hover any bar for over breakdown</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
              <TrendingUp className="h-3.5 w-3.5" />
              Over {currentOver} Live
            </span>
          </div>

          <div className="relative mt-auto flex h-[196px] items-end justify-around gap-3 pt-6 sm:gap-5">
            {chartData.map((d, idx) => {
              const heightPct = d.runs > 0 ? Math.max(14, (d.runs / maxRuns) * 100) : 6;
              const isPeak = d.runs > 0 && d.runs === Math.max(...chartData.map((x) => x.runs));
              const isActive = d.over === currentOver;
              const isHovered = hoveredOver === d.over;

              return (
                <div
                  key={d.over}
                  onMouseEnter={() => setHoveredOver(d.over)}
                  onMouseLeave={() => setHoveredOver(null)}
                  className="relative flex h-full flex-1 flex-col items-center justify-end"
                >
                  {/* Hover Tooltip */}
                  {isHovered && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="pointer-events-none absolute -top-9 z-20 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                    >
                      O{d.over} · {d.runs} runs{d.wickets > 0 ? ` · ${d.wickets}W` : ""}
                    </motion.div>
                  )}

                  {/* Bar */}
                  <div className="flex h-full w-full items-end justify-center">
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${heightPct}%` }}
                      transition={{
                        type: "spring",
                        stiffness: 180,
                        damping: 22,
                        delay: idx * 0.05,
                      }}
                      className={`relative w-full max-w-[68px] rounded-t-[11px] rounded-b-[4px] transition-shadow ${
                        d.runs === 0
                          ? "bg-white/[0.06]"
                          : isPeak || isActive
                          ? "shadow-[0_0_24px_rgba(255,255,255,0.28)]"
                          : ""
                      }`}
                      style={
                        d.runs > 0
                          ? {
                              background:
                                isPeak || isActive || isHovered
                                  ? "linear-gradient(180deg, rgba(255,255,255,1) 0%, rgba(228,228,231,0.78) 52%, rgba(255,255,255,0.10) 100%)"
                                  : "linear-gradient(180deg, rgba(255,255,255,0.92) 0%, rgba(161,161,170,0.52) 55%, rgba(255,255,255,0.06) 100%)",
                            }
                          : undefined
                      }
                    >
                      {d.runs > 0 && (
                        <span className="tabular-nums absolute -top-5 left-1/2 -translate-x-1/2 text-[10px] font-semibold text-zinc-300">
                          {d.runs}
                        </span>
                      )}
                      {d.wickets > 0 && (
                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.85)]" />
                      )}
                    </motion.div>
                  </div>

                  <span
                    className={`tabular-nums mt-2.5 text-[11px] font-medium ${
                      isActive ? "text-white font-semibold" : "text-zinc-500"
                    }`}
                  >
                    O{d.over}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Right: Circular Progress Ring Gauge */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="glass-card flex min-h-[290px] flex-col rounded-[24px] p-5"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-[15px] font-semibold tracking-tight text-white">
              {innings === 2 ? "Chase Progress" : "Innings Progress"}
            </h2>
            <span className="text-[11px] font-medium text-zinc-400">Inn {innings}</span>
          </div>

          <div className="flex flex-1 items-center justify-center">
            <div className="relative" style={{ width: ringSize, height: ringSize }}>
              <svg width={ringSize} height={ringSize} className="-rotate-90 overflow-visible">
                <defs>
                  <filter id="ring-glow" x="-30%" y="-30%" width="160%" height="160%">
                    <feGaussianBlur stdDeviation="4.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth={strokeWidth}
                />
                <motion.circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: dashOffset }}
                  transition={{ type: "spring", stiffness: 110, damping: 20 }}
                  filter="url(#ring-glow)"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="tabular-nums text-[40px] font-bold leading-none tracking-tight text-white">
                  <AnimatedNumber value={progressPct} suffix="%" />
                </span>
                <span className="mt-1.5 text-[11px] text-zinc-400">
                  {innings === 2 && target != null
                    ? `Target ${target}`
                    : `${legalBalls} of ${totalLegalBalls} legal balls`}
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Bottom Compact Live Strip */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.24 }}
        className="glass-card rounded-[24px] p-4 sm:p-5"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-white" />
            <h2 className="text-[14px] font-semibold text-white">Latest Deliveries</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate("live")}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-zinc-200 transition hover:bg-white/[0.1] hover:text-white"
            >
              Live Commentary
              <ArrowRight className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate("ask")}
              className="cta-white rounded-full px-3 py-1 text-[11px] font-semibold transition hover:brightness-95"
            >
              Ask AI
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 md:grid-cols-3">
          {latestThree.length === 0 ? (
            <p className="col-span-3 py-4 text-center text-xs text-zinc-500">
              Waiting for the next live delivery...
            </p>
          ) : (
            latestThree.map((b) => {
              const chip = ballChipStyle(b);
              return (
                <div
                  key={b.seq}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 transition hover:border-white/[0.14] hover:bg-white/[0.05]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="tabular-nums text-[11px] font-medium text-zinc-400">
                      Ov {b.over - 1}.{b.ballInOver} · {b.batterName}
                    </span>
                    <span
                      className={`tabular-nums rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${chip.cls}`}
                    >
                      {chip.label}
                    </span>
                  </div>
                  {b.aiCommentary ? (
                    <p className="line-clamp-2 text-xs leading-relaxed text-zinc-300">
                      {b.aiCommentary}
                    </p>
                  ) : (
                    <div className="space-y-1.5 py-1">
                      <div className="h-2.5 w-full rounded shimmer-line" />
                      <div className="h-2.5 w-2/3 rounded shimmer-line" />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </motion.div>

      {/* Full Batting & Bowling Stats */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        <div className="glass-card overflow-x-auto rounded-[24px] p-4 sm:p-5">
          <h2 className="mb-3 text-[14px] font-semibold text-white">
            Batting Stats{scorecard?.battingTeam ? ` · ${scorecard.battingTeam}` : ""}
          </h2>
          {!scorecard?.batters || scorecard.batters.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500">No batting stats recorded yet.</p>
          ) : (
            <table className="w-full min-w-[320px] text-left text-xs">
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
                {scorecard.batters.map((bat) => (
                  <tr key={bat.name}>
                    <td className="py-2 pr-2">
                      <span className={bat.out ? "text-zinc-400" : "font-medium text-white"}>
                        {bat.name}
                        {!bat.out && <span className="ml-1 text-emerald-400">*</span>}
                      </span>
                      {bat.out && bat.wicketType && (
                        <span className="ml-1.5 text-[10px] uppercase text-zinc-500">
                          {bat.wicketType.replace("_", " ")}
                        </span>
                      )}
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

        <div className="glass-card overflow-x-auto rounded-[24px] p-4 sm:p-5">
          <h2 className="mb-3 text-[14px] font-semibold text-white">
            Bowling Stats{scorecard?.bowlingTeam ? ` · ${scorecard.bowlingTeam}` : ""}
          </h2>
          {!scorecard?.bowlers || scorecard.bowlers.length === 0 ? (
            <p className="py-4 text-center text-xs text-zinc-500">No bowling stats recorded yet.</p>
          ) : (
            <table className="w-full min-w-[300px] text-left text-xs">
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
                {scorecard.bowlers.map((bo) => (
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
