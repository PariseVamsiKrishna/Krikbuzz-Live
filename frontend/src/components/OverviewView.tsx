"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronDown,
  Flame,
  Gauge,
  TrendingUp,
  Zap,
} from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { MatchScorecardPanel } from "@/components/MatchScorecardPanel";
import { OVERS_PER_INNINGS } from "@/lib/mockEngine";
import { Ball, MatchData, MatchFullStats, OverStat, Scorecard } from "@/types/krikbuzz";

interface OverviewViewProps {
  match: MatchData | null;
  scorecard: Scorecard | null;
  fullStats?: MatchFullStats | null;
  fullStatsLoading?: boolean;
  fullStatsError?: string | null;
  onRetryFullStats?: () => void;
  balls: Ball[];
  overStats: OverStat[];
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
  fullStats = null,
  fullStatsLoading = false,
  fullStatsError = null,
  onRetryFullStats,
  balls,
  overStats,
}: OverviewViewProps) {
  const [hoveredOver, setHoveredOver] = useState<number | null>(null);
  const [selectedInnings, setSelectedInnings] = useState<number | null>(null);

  const availableInnings = fullStats?.innings || [];
  const fallbackInningsNums = (() => {
    const nums = new Set<number>();
    for (const b of balls) nums.add(b.innings);
    if (match?.currentInnings === 2) {
      nums.add(1);
      nums.add(2);
    } else if (nums.size === 0) {
      nums.add(scorecard?.innings ?? match?.currentInnings ?? 1);
    }
    return Array.from(nums).sort((a, b) => a - b);
  })();

  const inningsNums =
    availableInnings.length > 0
      ? availableInnings.map((i) => i.scorecard.innings)
      : fallbackInningsNums;

  const activeInningsNum =
    selectedInnings && inningsNums.includes(selectedInnings)
      ? selectedInnings
      : scorecard?.innings ?? match?.currentInnings ?? 1;

  const activeInnStats = availableInnings.find((i) => i.scorecard.innings === activeInningsNum);
  const fallbackBalls = balls
    .filter((b) => b.innings === activeInningsNum)
    .sort((a, b) => a.seq - b.seq);
  const fallbackRuns = fallbackBalls.reduce((s, b) => s + b.totalRuns, 0);
  const fallbackWickets = fallbackBalls.filter((b) => b.isWicket).length;
  const fallbackLegal = fallbackBalls.filter((b) => b.isLegal).length;
  const fallbackOversStr = `${Math.floor(fallbackLegal / 6)}.${fallbackLegal % 6}`;
  const fallbackTeam =
    activeInningsNum === 1
      ? match?.battingTeam && match.currentInnings === 1
        ? match.battingTeam
        : match?.teamA
      : match?.bowlingTeam && match.currentInnings === 1
      ? match.bowlingTeam
      : scorecard?.battingTeam ?? match?.teamB;

  const displayScorecard = activeInnStats?.scorecard ?? (
    activeInningsNum === (scorecard?.innings ?? match?.currentInnings ?? 1)
      ? scorecard
      : fallbackBalls.length > 0
      ? {
          innings: activeInningsNum,
          battingTeam: fallbackTeam,
          runs: fallbackRuns,
          wickets: fallbackWickets,
          legalBalls: fallbackLegal,
          overs: fallbackOversStr,
          runRate: fallbackLegal > 0 ? Math.round(((fallbackRuns * 6) / fallbackLegal) * 100) / 100 : 0,
          target: null,
          currentOver: Math.max(1, Math.ceil(fallbackLegal / 6)),
        }
      : null
  );

  const runs = displayScorecard?.runs ?? 0;
  const wickets = displayScorecard?.wickets ?? 0;
  const legalBalls = displayScorecard?.legalBalls ?? 0;
  const crr = displayScorecard?.runRate ?? 0;
  const oversStr = displayScorecard?.overs ?? "0.0";
  const oversNumeric = parseFloat(oversStr) || 0;
  const target = displayScorecard?.target ?? null;
  const innings = displayScorecard?.innings ?? activeInningsNum;
  const isCompleted = (match?.status || fullStats?.status || "").toUpperCase() === "COMPLETED";
  const isUpcoming = (match?.status || fullStats?.status || "").toUpperCase() === "UPCOMING";
  const currentOver =
    activeInnStats && activeInnStats.scorecard.innings !== match?.currentInnings
      ? activeInnStats.scorecard.currentOver ?? Math.max(1, Math.ceil(legalBalls / 6))
      : displayScorecard?.currentOver ?? match?.currentOver ?? Math.floor(legalBalls / 6) + 1;

  const activeOverStats: OverStat[] = activeInnStats
    ? activeInnStats.overSummaries.map((o) => ({
        over: o.over,
        runs: o.runs,
        wickets: o.wickets,
        balls: o.legalBalls,
      }))
    : activeInningsNum === (scorecard?.innings ?? match?.currentInnings ?? 1)
    ? overStats
    : Array.from(
        fallbackBalls.reduce((map, b) => {
          const prev = map.get(b.over) || { over: b.over, runs: 0, wickets: 0, balls: 0 };
          prev.runs += b.totalRuns;
          if (b.isWicket) prev.wickets += 1;
          if (b.isLegal) prev.balls += 1;
          map.set(b.over, prev);
          return map;
        }, new Map<number, OverStat>()).values()
      ).sort((a, b) => a.over - b.over);

  const lastSix = (activeInnStats || activeInningsNum !== (scorecard?.innings ?? 1)
    ? fallbackBalls.slice(-6)
    : balls.slice(0, 6).reverse());
  const lastBall = lastSix[lastSix.length - 1];

  const oversPerInnings = fullStats?.oversPerInnings ?? match?.oversPerInnings ?? OVERS_PER_INNINGS;
  const totalLegalBalls = oversPerInnings * 6;
  const currentOverRuns = activeOverStats.find((o) => o.over === currentOver)?.runs ?? 0;
  const projectedScore = legalBalls > 0 ? Math.round((runs * totalLegalBalls) / legalBalls) : 0;
  const runsNeeded = target != null ? Math.max(0, target - runs) : null;
  const ballsLeft = Math.max(0, totalLegalBalls - legalBalls);

  // Build balanced Manhattan chart slots starting from 5 overs and expanding as overs are bowled
  const slotCount = Math.max(Math.min(oversPerInnings, 5), activeOverStats.length, currentOver);
  const chartData: OverStat[] = Array.from({ length: slotCount }, (_, idx) => {
    const o = idx + 1;
    return activeOverStats.find((s) => s.over === o) || { over: o, runs: 0, wickets: 0, balls: 0 };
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
      {/* Innings dropdown selector */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative inline-flex items-center">
          <label htmlFor="stats-innings-select" className="mr-2 text-xs font-medium text-zinc-400">
            Innings
          </label>
          <select
            id="stats-innings-select"
            value={activeInningsNum}
            onChange={(e) => setSelectedInnings(Number(e.target.value))}
            className="appearance-none rounded-full border border-white/15 bg-zinc-900/90 py-1.5 pl-3.5 pr-9 text-xs font-semibold text-white backdrop-blur-xl transition hover:border-white/30 focus:border-white/40 focus:outline-none"
          >
            {inningsNums.map((num) => {
              const info = availableInnings.find((i) => i.scorecard.innings === num)?.scorecard;
              const label =
                num === 1
                  ? `1st Innings${info ? ` · ${info.battingTeam} (${info.runs}/${info.wickets})` : ""}`
                  : `2nd Innings${info ? ` · ${info.battingTeam} (${info.runs}/${info.wickets})` : ""}`;
              return (
                <option key={num} value={num} className="bg-zinc-950 text-white">
                  {label}
                </option>
              );
            })}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-zinc-400" />
        </div>
        {fullStats?.result && (
          <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            {fullStats.result}
          </span>
        )}
      </div>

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
              Score · {displayScorecard?.battingTeam || match?.teamA || "IND"}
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
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                isCompleted || isUpcoming || activeInningsNum !== match?.currentInnings
                  ? "border-white/15 bg-white/[0.05] text-zinc-300"
                  : "border-emerald-500/25 bg-emerald-500/15 text-emerald-400"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              {isCompleted || activeInningsNum !== match?.currentInnings
                ? `Over ${currentOver} Final`
                : isUpcoming
                ? "Not Started"
                : `Over ${currentOver} Live`}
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

      {/* Full Both-Innings Match Scorecard & Highlights (via /api/matches/{id}/stats) */}
      <MatchScorecardPanel
        stats={fullStats}
        loading={fullStatsLoading}
        error={fullStatsError}
        onRetry={onRetryFullStats}
        title="Match Scorecard & Stats"
      />
    </div>
  );
}
