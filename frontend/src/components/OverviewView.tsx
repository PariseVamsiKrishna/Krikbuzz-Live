"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown, Flame, Gauge, TrendingUp, Zap } from "lucide-react";
import { AnimatedNumber } from "@/components/AnimatedNumber";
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
      ? match?.currentInnings === 1
        ? match?.battingTeam ?? match?.teamA
        : match?.bowlingTeam ?? match?.teamA
      : match?.currentInnings === 2
      ? scorecard?.battingTeam ?? match?.battingTeam ?? match?.teamB
      : match?.bowlingTeam ?? match?.teamB;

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

  const lastSix =
    activeInnStats || activeInningsNum !== (scorecard?.innings ?? 1)
      ? fallbackBalls.slice(-6)
      : balls.filter((b) => b.innings === activeInningsNum).slice(0, 6).reverse();
  const lastBall = lastSix[lastSix.length - 1];

  const oversPerInnings = fullStats?.oversPerInnings ?? match?.oversPerInnings ?? OVERS_PER_INNINGS;
  const totalLegalBalls = oversPerInnings * 6;
  const currentOverRuns = activeOverStats.find((o) => o.over === currentOver)?.runs ?? 0;
  const projectedScore = legalBalls > 0 ? Math.round((runs * totalLegalBalls) / legalBalls) : 0;
  const runsNeeded = target != null ? Math.max(0, target - runs) : null;
  const ballsLeft = Math.max(0, totalLegalBalls - legalBalls);

  const slotCount = Math.max(Math.min(oversPerInnings, 5), activeOverStats.length, currentOver);
  const chartData: OverStat[] = Array.from({ length: slotCount }, (_, idx) => {
    const o = idx + 1;
    return activeOverStats.find((s) => s.over === o) || { over: o, runs: 0, wickets: 0, balls: 0 };
  });
  const maxRuns = Math.max(12, ...chartData.map((d) => d.runs));

  // Responsive SVG line graph geometry
  const svgW = 640;
  const svgH = 210;
  const padL = 34;
  const padR = 24;
  const padT = 28;
  const padB = 30;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;
  const yMax = Math.ceil(maxRuns / 4) * 4;

  const points = chartData.map((d, idx) => {
    const x =
      chartData.length === 1 ? padL + plotW / 2 : padL + (idx / (chartData.length - 1)) * plotW;
    const y = padT + plotH - (d.runs / yMax) * plotH;
    return { ...d, x, y };
  });
  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");
  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : "";
  const hoveredPt = points.find((p) => p.over === hoveredOver) || null;

  // Progress ring
  const progressPct =
    innings === 2 && target != null && target > 0
      ? Math.min(100, Math.round((runs / target) * 100))
      : Math.min(100, Math.round((legalBalls / totalLegalBalls) * 100));
  const ringSize = 186;
  const strokeWidth = 18;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (progressPct / 100) * circumference;

  // Classic Cricbuzz-style key stats for selected innings
  const batters = activeInnStats?.scorecard.batters ?? (activeInningsNum === scorecard?.innings ? scorecard?.batters : []) ?? [];
  const bowlers = activeInnStats?.scorecard.bowlers ?? (activeInningsNum === scorecard?.innings ? scorecard?.bowlers : []) ?? [];
  const topBatter = [...batters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const bestBowler = [...bowlers].sort((a, b) => b.wickets - a.wickets || a.economy - b.economy)[0];
  const fours = activeInnStats?.fours ?? batters.reduce((s, b) => s + b.fours, 0);
  const sixes = activeInnStats?.sixes ?? batters.reduce((s, b) => s + b.sixes, 0);
  const extras = activeInnStats?.extras ?? fallbackBalls.reduce((s, b) => s + b.runsExtras, 0);
  const highestOver = [...activeOverStats].sort((a, b) => b.runs - a.runs)[0];
  const dotBalls = activeInnStats?.dotBalls ?? fallbackBalls.filter((b) => b.isLegal && b.totalRuns === 0).length;
  const hasDotBallData = activeInnStats?.dotBalls !== undefined || fallbackBalls.length > 0;
  void oversNumeric;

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
              {oversStr}
            </span>
            <span className="tabular-nums rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
              CRR {crr.toFixed(2)}
            </span>
          </div>
        </motion.div>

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
              {isCompleted ? "Result" : runsNeeded != null ? "Need to Win" : "Projected"}
            </span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            {isCompleted ? (
              <span className="text-sm font-bold leading-snug text-emerald-300">
                {fullStats?.result || match?.result || `${runs}/${wickets} (${oversStr})`}
              </span>
            ) : (
              <>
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
              </>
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

      {/* Line Graph + Progress Ring */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[1.85fr_1fr]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.14 }}
          className="glass-card flex min-h-[290px] flex-col rounded-[24px] p-5"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-tight text-white">Runs per over</h2>
              <p className="text-[11px] text-zinc-500">Hover any point for over breakdown</p>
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

          <div className="relative mt-auto w-full">
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="h-[210px] w-full overflow-visible">
              <defs>
                <linearGradient id="runs-line-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
                  <stop offset="100%" stopColor="rgba(255,255,255,0.01)" />
                </linearGradient>
                <filter id="runs-line-glow" x="-15%" y="-15%" width="130%" height="130%">
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Grid lines */}
              {[0, 0.5, 1].map((frac) => {
                const y = padT + plotH - frac * plotH;
                const val = Math.round(frac * yMax);
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="rgba(255,255,255,0.08)"
                      strokeDasharray={frac === 0 ? undefined : "4 4"}
                    />
                    <text
                      x={padL - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-zinc-500 text-[10px] tabular-nums"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Area + Animated Line */}
              {areaPath && (
                <motion.path
                  d={areaPath}
                  fill="url(#runs-line-fill)"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.45 }}
                />
              )}
              {linePath && (
                <motion.path
                  d={linePath}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth="2.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  filter="url(#runs-line-glow)"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                />
              )}

              {/* Data points + labels */}
              {points.map((p) => {
                const isHovered = hoveredOver === p.over;
                const hasWicket = p.wickets > 0;
                const hitW = Math.min(40, Math.max(8, plotW / Math.max(1, points.length)));
                return (
                  <g
                    key={p.over}
                    tabIndex={0}
                    role="button"
                    aria-label={`Over ${p.over}: ${p.runs} runs${p.wickets > 0 ? `, ${p.wickets} wicket${p.wickets > 1 ? "s" : ""}` : ""}`}
                    onMouseEnter={() => setHoveredOver(p.over)}
                    onMouseLeave={() => setHoveredOver(null)}
                    onFocus={() => setHoveredOver(p.over)}
                    onBlur={() => setHoveredOver(null)}
                    className="cursor-pointer focus:outline-none"
                  >
                    <rect
                      x={p.x - hitW / 2}
                      y={padT}
                      width={hitW}
                      height={plotH + padB}
                      fill="transparent"
                    />
                    {isHovered && (
                      <line
                        x1={p.x}
                        y1={padT}
                        x2={p.x}
                        y2={padT + plotH}
                        stroke="rgba(255,255,255,0.22)"
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={isHovered ? 7 : 5}
                      fill={hasWicket ? "#f43f5e" : "#ffffff"}
                      stroke={hasWicket ? "rgba(255,255,255,0.9)" : "#09090b"}
                      strokeWidth="2"
                      className="transition-all"
                    />
                    <text
                      x={p.x}
                      y={p.y - 12}
                      textAnchor="middle"
                      className="fill-zinc-200 text-[10px] font-semibold tabular-nums"
                    >
                      {p.runs}
                    </text>
                    <text
                      x={p.x}
                      y={svgH - 8}
                      textAnchor="middle"
                      className={`text-[11px] tabular-nums ${
                        p.over === currentOver ? "fill-white font-semibold" : "fill-zinc-500"
                      }`}
                    >
                      O{p.over}
                    </text>
                  </g>
                );
              })}
            </svg>

            {hoveredPt && (
              <div
                className="pointer-events-none absolute top-0 z-20 -translate-x-1/2 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-950 shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                style={{ left: `${(hoveredPt.x / svgW) * 100}%` }}
              >
                O{hoveredPt.over} · {hoveredPt.runs} runs
                {hoveredPt.wickets > 0 ? ` · ${hoveredPt.wickets}W` : ""}
              </div>
            )}
          </div>
        </motion.div>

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

      {/* Cricbuzz-style Key Match Stats (no scorecard tables, no highlights list) */}
      <div className="glass-card rounded-[24px] p-5">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-white">
            Key Stats · {displayScorecard?.battingTeam || `Innings ${innings}`}
          </h2>
          {fullStatsError && !fullStats && onRetryFullStats && (
            <button
              type="button"
              onClick={onRetryFullStats}
              className="rounded-lg border border-amber-400/40 px-2.5 py-1 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
            >
              Retry stats
            </button>
          )}
        </div>

        {fullStatsLoading && !fullStats ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-16 rounded-2xl shimmer-line" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              { label: "Run Rate", value: crr.toFixed(2), sub: `${oversStr} / ${oversPerInnings} ov` },
              { label: "Boundaries", value: `${fours + sixes}`, sub: `${fours} fours · ${sixes} sixes` },
              { label: "Extras", value: String(extras), sub: "Wides, no-balls & byes" },
              { label: "Wickets Fallen", value: String(wickets), sub: `${Math.max(0, 10 - wickets)} in hand` },
              {
                label: "Top Batter",
                value: topBatter ? `${topBatter.runs} (${topBatter.balls})` : "—",
                sub: topBatter ? `${topBatter.name} · SR ${topBatter.strikeRate.toFixed(0)}` : "No batter yet",
              },
              {
                label: "Best Bowler",
                value: bestBowler ? `${bestBowler.wickets}/${bestBowler.runs}` : "—",
                sub: bestBowler ? `${bestBowler.name} · Econ ${bestBowler.economy.toFixed(1)}` : "No bowler yet",
              },
              {
                label: "Highest Over",
                value: highestOver ? `${highestOver.runs} runs` : "—",
                sub: highestOver ? `Over ${highestOver.over}` : "No overs yet",
              },
              {
                label: "Dot Balls",
                value: hasDotBallData ? String(dotBalls) : "—",
                sub: hasDotBallData ? `of ${legalBalls || fallbackBalls.filter((b) => b.isLegal).length} legal balls` : "Live window only",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3.5 py-3"
              >
                <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  {item.label}
                </p>
                <p className="tabular-nums mt-1 text-lg font-bold text-white">{item.value}</p>
                <p className="mt-0.5 truncate text-[11px] text-zinc-400">{item.sub}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
