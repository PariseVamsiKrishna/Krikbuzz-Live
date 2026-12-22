"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Copy,
  Pause,
  Play,
  Plus,
  Radio,
  ShieldAlert,
  Sparkles,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  Ball,
  CreateMatchPayload,
  MatchData,
  Scorecard,
  SimulateBallPayload,
  UpdateMatchPayload,
  User,
} from "@/types/krikbuzz";

type AdminTab = "create" | "scorer";

interface AdminStudioViewProps {
  user: User | null;
  token: string | null;
  matches: MatchData[];
  activeMatch: MatchData | null;
  scorecard: Scorecard | null;
  balls: Ball[];
  onSelectMatch: (matchId: string) => void;
  onCreateMatch: (payload: CreateMatchPayload, token: string | null) => Promise<MatchData>;
  onUpdateMatch: (matchId: string, payload: UpdateMatchPayload, token: string | null) => Promise<MatchData>;
  onPostBall: (payload: SimulateBallPayload, token: string | null) => Promise<Ball | null>;
  onUpdateCommentary: (seq: number, commentary: string, token: string | null) => Promise<string>;
  onRegenerateAiCommentary: (seq: number, token: string | null) => Promise<string>;
  onRequireAuth: () => void;
}

const PRESET_TEAM_A = ["R. Sharma", "V. Kohli", "S. Gill", "S. Yadav", "H. Pandya", "R. Jadeja", "J. Bumrah"];
const PRESET_TEAM_B = ["B. Azam", "M. Rizwan", "F. Zaman", "I. Ahmed", "S. Afridi", "N. Shah", "H. Rauf"];
const OVERS_PRESETS = [2, 5, 10, 20, 50];
const RUN_BUTTONS = [
  { runs: 0, label: "0", sub: "Dot", cls: "border-white/10 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.11]" },
  { runs: 1, label: "1", sub: "Single", cls: "border-white/12 bg-white/[0.07] text-white hover:bg-white/[0.14]" },
  { runs: 2, label: "2", sub: "Two", cls: "border-white/12 bg-white/[0.07] text-white hover:bg-white/[0.14]" },
  { runs: 3, label: "3", sub: "Three", cls: "border-white/12 bg-white/[0.07] text-white hover:bg-white/[0.14]" },
  { runs: 4, label: "4", sub: "Four", cls: "border-violet-500/35 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25" },
  { runs: 6, label: "6", sub: "Six", cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25" },
];
const WICKET_TYPES = ["CAUGHT", "BOWLED", "LBW", "RUN_OUT", "STUMPED"];

function ballChipStyle(ball: Ball) {
  if (ball.isWicket) return { label: "W", cls: "bg-rose-500/20 text-rose-400 border-rose-500/35" };
  if (ball.runsBatter === 6) return { label: "6", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35" };
  if (ball.runsBatter === 4) return { label: "4", cls: "bg-violet-500/20 text-violet-300 border-violet-500/35" };
  if (ball.extraType === "WIDE") return { label: `${ball.totalRuns}w`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" };
  if (ball.extraType === "NO_BALL") return { label: `${ball.totalRuns}nb`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" };
  if (ball.totalRuns === 0) return { label: "•", cls: "bg-white/[0.05] text-zinc-400 border-white/[0.08]" };
  return { label: String(ball.totalRuns), cls: "bg-white/[0.08] text-white border-white/[0.12]" };
}

export function AdminStudioView({
  user,
  token,
  matches,
  activeMatch,
  scorecard,
  balls,
  onSelectMatch,
  onCreateMatch,
  onUpdateMatch,
  onPostBall,
  onUpdateCommentary,
  onRegenerateAiCommentary,
  onRequireAuth,
}: AdminStudioViewProps) {
  const [tab, setTab] = useState<AdminTab>("create");
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  // Step 1: Simple Match Creation
  const [battingFirstTeam, setBattingFirstTeam] = useState("India");
  const [bowlingFirstTeam, setBowlingFirstTeam] = useState("Australia");
  const [oversPerInnings, setOversPerInnings] = useState(5);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [venue, setVenue] = useState("");
  const [tossInfo, setTossInfo] = useState("");
  const [mode, setMode] = useState<"MANUAL" | "SIMULATED">("MANUAL");
  const [squadA, setSquadA] = useState<string[]>([]);
  const [squadB, setSquadB] = useState<string[]>([]);
  const [playerAInput, setPlayerAInput] = useState("");
  const [playerBInput, setPlayerBInput] = useState("");
  const [creating, setCreating] = useState(false);

  // Step 2: Live 1-Tap Scorer
  const [batterName, setBatterName] = useState("");
  const [bowlerName, setBowlerName] = useState("");
  const [wicketType, setWicketType] = useState("CAUGHT");
  const [commentary, setCommentary] = useState("");
  const [autoAi, setAutoAi] = useState(true);
  const [postingBall, setPostingBall] = useState(false);

  // Inline Commentary Drafts
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busySeq, setBusySeq] = useState<number | null>(null);

  const currentInnings = scorecard?.innings ?? activeMatch?.currentInnings ?? 1;
  const activeBattingTeam = scorecard?.battingTeam ?? activeMatch?.battingTeam ?? activeMatch?.teamA;
  const activeBowlingTeam = scorecard?.bowlingTeam ?? activeMatch?.bowlingTeam ?? activeMatch?.teamB;
  const battingIsA = activeBattingTeam?.toLowerCase() === activeMatch?.teamA.toLowerCase();

  const battingSquad = useMemo(
    () => (battingIsA ? activeMatch?.teamASquad || [] : activeMatch?.teamBSquad || []),
    [battingIsA, activeMatch?.teamASquad, activeMatch?.teamBSquad]
  );
  const bowlingSquad = useMemo(
    () => (battingIsA ? activeMatch?.teamBSquad || [] : activeMatch?.teamASquad || []),
    [battingIsA, activeMatch?.teamASquad, activeMatch?.teamBSquad]
  );

  // Reset batters/bowlers cleanly on match or innings switch
  useEffect(() => {
    setBatterName(battingSquad[0] || "");
    setBowlerName(bowlingSquad[0] || "");
    setDrafts({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatch?.id, currentInnings]);

  // Strict client-side guard matching server-side @PreAuthorize
  if (!user || user.role !== "admin") {
    return (
      <div className="glass-card mx-auto max-w-md rounded-[24px] p-8 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h2 className="text-lg font-bold text-white">403 Admin Access Required</h2>
        <p className="mt-1.5 text-xs text-zinc-400">
          Sign in with an Admin account to create matches, score ball-by-ball, or post live commentary.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="cta-white mt-5 rounded-full px-5 py-2 text-xs font-semibold"
        >
          Sign In as Admin
        </button>
      </div>
    );
  }

  function addTag(side: "A" | "B") {
    const raw = (side === "A" ? playerAInput : playerBInput).trim();
    if (!raw) return;
    if (side === "A") {
      if (!squadA.includes(raw)) setSquadA([...squadA, raw]);
      setPlayerAInput("");
    } else {
      if (!squadB.includes(raw)) setSquadB([...squadB, raw]);
      setPlayerBInput("");
    }
  }

  async function handleCopyId(id: string) {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleCreateMatch(e: FormEvent) {
    e.preventDefault();
    const teamA = battingFirstTeam.trim();
    const teamB = bowlingFirstTeam.trim();
    if (!teamA || !teamB) return;
    if (teamA.toLowerCase() === teamB.toLowerCase()) {
      setBanner({ ok: false, text: "Batting and Bowling teams must be different." });
      return;
    }

    setBanner(null);
    setCreating(true);
    try {
      // Omit id so backend/mock always generates a brand-new unique Match ID
      const payload: CreateMatchPayload = {
        teamA,
        teamB,
        battingFirst: teamA,
        oversPerInnings: Math.min(50, Math.max(1, Number(oversPerInnings) || 5)),
        venue: venue.trim() || undefined,
        tossInfo: tossInfo.trim() || undefined,
        mode,
        status: "LIVE",
        teamASquad: squadA.length > 0 ? squadA : undefined,
        teamBSquad: squadB.length > 0 ? squadB : undefined,
      };
      const created = await onCreateMatch(payload, token);
      onSelectMatch(created.id);
      setBanner({
        ok: true,
        text: `Match created with ID "${created.id}" (${teamA} batting, ${created.oversPerInnings ?? oversPerInnings} overs). Tap any outcome below to score!`,
      });
      setTab("scorer");
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to create match" });
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleMatchUpdate(match: MatchData, patch: UpdateMatchPayload) {
    setBanner(null);
    try {
      await onUpdateMatch(match.id, patch, token);
      setBanner({ ok: true, text: `Updated ${match.teamA} vs ${match.teamB}.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to update match" });
    }
  }

  async function recordQuickBall(outcome: {
    runsBatter: number;
    runsExtras: number;
    extraType: string;
    isWicket: boolean;
    wicketType: string | null;
    label: string;
  }) {
    if (postingBall || !activeMatch) return;
    setBanner(null);
    setPostingBall(true);
    try {
      const res = await onPostBall(
        {
          runsBatter: outcome.runsBatter,
          runsExtras: outcome.runsExtras,
          extraType: outcome.extraType,
          isWicket: outcome.isWicket,
          wicketType: outcome.wicketType,
          batterName: batterName.trim() || undefined,
          bowlerName: bowlerName.trim() || undefined,
          commentary: commentary.trim() || undefined,
          generateAiCommentary: autoAi,
        },
        token
      );
      if (res) {
        const overDone = res.isLegal && res.ballInOver === 6;
        setBanner({
          ok: true,
          text: `${outcome.label} recorded (#${res.seq}) — ${res.scorecard.runs}/${res.scorecard.wickets} (${res.scorecard.overs} ov)${
            overDone ? " · Over complete!" : ""
          }`,
        });
      }
      setCommentary("");
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to post ball" });
    } finally {
      setPostingBall(false);
    }
  }

  async function handleQuickSimulate() {
    if (postingBall) return;
    setBanner(null);
    setPostingBall(true);
    try {
      const res = await onPostBall({}, token);
      if (res) {
        setBanner({
          ok: true,
          text: `Simulated ball #${res.seq} — ${res.scorecard.runs}/${res.scorecard.wickets} (${res.scorecard.overs} ov)`,
        });
      }
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Simulation failed" });
    } finally {
      setPostingBall(false);
    }
  }

  async function handlePublishCommentary(seq: number, fallback: string) {
    const text = (drafts[seq] ?? fallback).trim();
    if (!text) return;
    setBusySeq(seq);
    setBanner(null);
    try {
      await onUpdateCommentary(seq, text, token);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[seq];
        return next;
      });
      setBanner({ ok: true, text: `Live commentary posted for ball #${seq}.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to post commentary" });
    } finally {
      setBusySeq(null);
    }
  }

  async function handleAiRewrite(seq: number) {
    setBusySeq(seq);
    setBanner(null);
    try {
      const line = await onRegenerateAiCommentary(seq, token);
      setDrafts((prev) => ({ ...prev, [seq]: line }));
      setBanner({ ok: true, text: `AI commentary broadcast for ball #${seq}.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "AI rewrite failed" });
    } finally {
      setBusySeq(null);
    }
  }

  const totalOvers = activeMatch?.oversPerInnings ?? 5;
  const isCompleted = activeMatch?.status === "COMPLETED";
  const lastSix = balls.slice(0, 6).reverse();
  const nextBallNum = (() => {
    const legal = scorecard?.legalBalls ?? 0;
    return `${Math.floor(legal / 6)}.${(legal % 6) + 1}`;
  })();

  return (
    <div className="space-y-4">
      {/* Simple 2-Step Header Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Admin workflow"
          className="inline-flex gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "create"}
            onClick={() => setTab("create")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "create" ? "cta-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            1. New Match
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "scorer"}
            onClick={() => setTab("scorer")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === "scorer" ? "cta-white" : "text-zinc-400 hover:text-white"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            2. Score Ball-by-Ball
          </button>
        </div>

        {activeMatch && (
          <button
            type="button"
            onClick={() => handleCopyId(activeMatch.id)}
            title="Copy Match ID"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
          >
            <span className="text-zinc-500">ID:</span>
            <strong className="font-mono text-white">{activeMatch.id}</strong>
            {copiedId ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3 text-zinc-400" />}
          </button>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            banner.ok
              ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
              : "border-rose-500/30 bg-rose-500/15 text-rose-300"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* STEP 1: Dead-Simple Create Match + Existing Matches */}
      {tab === "create" && (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <form onSubmit={handleCreateMatch} className="glass-card space-y-4 rounded-[24px] p-5">
            <div>
              <h2 className="text-base font-bold text-white">Create New Match</h2>
              <p className="mt-0.5 text-xs text-zinc-400">
                A new unique Match ID is auto-generated every time you create a match.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-bat-team" className="mb-1 block text-xs font-medium text-zinc-300">
                  Who is Batting First?
                </label>
                <input
                  id="admin-bat-team"
                  required
                  value={battingFirstTeam}
                  onChange={(e) => setBattingFirstTeam(e.target.value)}
                  placeholder="e.g. India"
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-bowl-team" className="mb-1 block text-xs font-medium text-zinc-300">
                  Who is Bowling First?
                </label>
                <input
                  id="admin-bowl-team"
                  required
                  value={bowlingFirstTeam}
                  onChange={(e) => setBowlingFirstTeam(e.target.value)}
                  placeholder="e.g. Australia"
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-overs" className="mb-1.5 block text-xs font-medium text-zinc-300">
                How Many Overs?
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {OVERS_PRESETS.map((ov) => (
                  <button
                    key={ov}
                    type="button"
                    onClick={() => setOversPerInnings(ov)}
                    className={`tabular-nums rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      oversPerInnings === ov
                        ? "cta-white border-transparent"
                        : "border-white/10 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.09]"
                    }`}
                  >
                    {ov}
                  </button>
                ))}
                <input
                  id="admin-overs"
                  type="number"
                  min={1}
                  max={50}
                  value={oversPerInnings}
                  onChange={(e) => setOversPerInnings(Math.min(50, Math.max(1, Number(e.target.value) || 1)))}
                  aria-label="Custom overs per innings"
                  className="tabular-nums w-20 rounded-xl border border-white/[0.12] bg-white/[0.06] px-3 py-2 text-center text-xs font-semibold text-white focus:border-white/40 focus:outline-none"
                />
              </div>
            </div>

            {/* Optional Collapsed Settings */}
            <div className="border-t border-white/[0.08] pt-3">
              <button
                type="button"
                onClick={() => setShowMoreOptions((s) => !s)}
                className="flex w-full items-center justify-between text-xs font-medium text-zinc-400 hover:text-zinc-200"
              >
                <span>Optional details (Squads, Venue, Toss, Auto-Sim)</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${showMoreOptions ? "rotate-180" : ""}`} />
              </button>

              {showMoreOptions && (
                <div className="mt-3 space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      value={venue}
                      onChange={(e) => setVenue(e.target.value)}
                      placeholder="Venue (optional)"
                      className="rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                    />
                    <input
                      value={tossInfo}
                      onChange={(e) => setTossInfo(e.target.value)}
                      placeholder="Toss info (optional)"
                      className="rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex rounded-xl border border-white/10 bg-white/[0.04] p-1">
                      <button
                        type="button"
                        onClick={() => setMode("MANUAL")}
                        className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${
                          mode === "MANUAL" ? "bg-white text-zinc-950" : "text-zinc-400"
                        }`}
                      >
                        Manual Ball-by-Ball
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode("SIMULATED")}
                        className={`rounded-lg px-3 py-1 text-[11px] font-semibold ${
                          mode === "SIMULATED" ? "bg-white text-zinc-950" : "text-zinc-400"
                        }`}
                      >
                        Auto-Simulated
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSquadA(PRESET_TEAM_A);
                        setSquadB(PRESET_TEAM_B);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1]"
                    >
                      <Sparkles className="h-3 w-3" />
                      Load Sample Squads
                    </button>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {([
                      { side: "A" as const, label: `${battingFirstTeam || "Team A"} Players`, list: squadA, setList: setSquadA, val: playerAInput, setVal: setPlayerAInput },
                      { side: "B" as const, label: `${bowlingFirstTeam || "Team B"} Players`, list: squadB, setList: setSquadB, val: playerBInput, setVal: setPlayerBInput },
                    ]).map((s) => (
                      <div key={s.side} className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-2.5">
                        <span className="mb-1 block text-[10px] font-semibold text-zinc-400">{s.label}</span>
                        <div className="flex gap-1">
                          <input
                            value={s.val}
                            onChange={(e) => s.setVal(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                addTag(s.side);
                              }
                            }}
                            placeholder="Add player..."
                            className="flex-1 rounded-lg border border-white/10 bg-white/[0.05] px-2 py-1 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => addTag(s.side)}
                            aria-label={`Add player to ${s.label}`}
                            className="rounded-lg border border-white/10 bg-white/[0.08] px-2 py-1 text-white hover:bg-white/15"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        {s.list.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {s.list.map((p) => (
                              <span
                                key={p}
                                className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-200"
                              >
                                {p}
                                <button
                                  type="button"
                                  onClick={() => s.setList(s.list.filter((x) => x !== p))}
                                  aria-label={`Remove ${p}`}
                                  className="text-zinc-400 hover:text-white"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={creating}
              className="cta-white w-full rounded-2xl py-3 text-sm font-semibold transition hover:brightness-95 disabled:opacity-50"
            >
              {creating ? "Creating Match..." : "Create Match & Start Scoring"}
            </button>
          </form>

          {/* Your Matches */}
          <div className="glass-card rounded-[24px] p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Your Matches ({matches.length})</h3>
            <div className="max-h-[420px] space-y-2.5 overflow-y-auto pr-0.5">
              {matches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {m.teamA} vs {m.teamB}
                      </p>
                      <p className="tabular-nums mt-0.5 truncate text-[11px] text-zinc-400">
                        <span className="font-mono text-zinc-300">{m.id}</span> · {m.scorecard.runs}/{m.scorecard.wickets} ({m.scorecard.overs}/{m.oversPerInnings ?? 5})
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.status === "LIVE"
                          ? "bg-emerald-500/15 text-emerald-400"
                          : m.status === "UPCOMING"
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-white/[0.08] text-zinc-400"
                      }`}
                    >
                      {m.status}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectMatch(m.id);
                        setTab("scorer");
                      }}
                      className="cta-white rounded-full px-3 py-1 text-[11px] font-semibold"
                    >
                      Score Match
                    </button>
                    {(m.mode || "SIMULATED") === "SIMULATED" && (
                      <button
                        type="button"
                        onClick={() => handleToggleMatchUpdate(m, { simulatorPaused: !m.simulatorPaused })}
                        className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10"
                      >
                        {m.simulatorPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                        {m.simulatorPaused ? "Resume" : "Pause"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleToggleMatchUpdate(m, { status: m.status === "LIVE" ? "COMPLETED" : "LIVE" })
                      }
                      className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10"
                    >
                      {m.status === "LIVE" ? "End Match" : "Reopen"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Rapid 1-Tap Ball-by-Ball Scorer + Inline Live Commentary */}
      {tab === "scorer" && (
        <div className="space-y-4">
          {/* Live Scoreboard Strip */}
          <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4">
            <div className="space-y-0.5">
              <p className="text-[11px] font-medium text-zinc-400">
                Inn {currentInnings} · <strong className="text-white">{activeBattingTeam}</strong> batting vs {activeBowlingTeam}
              </p>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="tabular-nums text-3xl font-bold text-white">
                  {scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0}
                </span>
                <span className="tabular-nums text-sm text-zinc-300">
                  {scorecard?.overs ?? "0.0"} / {totalOvers} ov
                </span>
                <span className="tabular-nums rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                  CRR {(scorecard?.runRate ?? 0).toFixed(2)}
                </span>
                {scorecard?.target != null && (
                  <span className="tabular-nums rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                    Target {scorecard.target}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {lastSix.length === 0 ? (
                <span className="text-[11px] text-zinc-500">Ready for ball 0.1</span>
              ) : (
                lastSix.map((b) => {
                  const c = ballChipStyle(b);
                  return (
                    <span
                      key={b.seq}
                      className={`tabular-nums inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-1.5 text-[11px] font-bold ${c.cls}`}
                    >
                      {c.label}
                    </span>
                  );
                })
              )}
            </div>
          </div>

          {/* 1-Tap Ball Keypad */}
          <div className="glass-card space-y-4 rounded-[24px] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                {isCompleted ? "Match Completed" : `Next Ball · ${nextBallNum}`}
              </h2>
              {isCompleted && activeMatch ? (
                <button
                  type="button"
                  onClick={() => handleToggleMatchUpdate(activeMatch, { status: "LIVE" })}
                  className="rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-xs font-semibold text-white hover:bg-white/[0.12]"
                >
                  Reopen Match
                </button>
              ) : (
                <span className="text-[11px] text-zinc-400">Tap any button to record &amp; broadcast instantly</span>
              )}
            </div>

            {/* Who is Batting & Bowling */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="scorer-batter" className="mb-1 block text-xs text-zinc-400">
                  Batting ({activeBattingTeam})
                </label>
                <input
                  id="scorer-batter"
                  list="batter-squad-list"
                  value={batterName}
                  onChange={(e) => setBatterName(e.target.value)}
                  placeholder="Enter or pick batter..."
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
                <datalist id="batter-squad-list">
                  {battingSquad.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <div>
                <label htmlFor="scorer-bowler" className="mb-1 block text-xs text-zinc-400">
                  Bowling ({activeBowlingTeam})
                </label>
                <input
                  id="scorer-bowler"
                  list="bowler-squad-list"
                  value={bowlerName}
                  onChange={(e) => setBowlerName(e.target.value)}
                  placeholder="Enter or pick bowler..."
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
                <datalist id="bowler-squad-list">
                  {bowlingSquad.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Optional Commentary BEFORE Tapping */}
            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="scorer-commentary" className="text-xs text-zinc-400">
                  Commentary for this ball (optional — or edit below after)
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-zinc-300">
                  <input
                    type="checkbox"
                    checked={autoAi}
                    onChange={(e) => setAutoAi(e.target.checked)}
                    className="accent-white"
                  />
                  Auto AI if blank
                </label>
              </div>
              <input
                id="scorer-commentary"
                maxLength={300}
                value={commentary}
                onChange={(e) => setCommentary(e.target.value)}
                placeholder="e.g. Cracked through extra cover for four!"
                className="w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/35 focus:outline-none"
              />
            </div>

            {/* Row 1: 1-Tap Runs (0, 1, 2, 3, 4, 6) */}
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {RUN_BUTTONS.map((btn) => (
                <motion.button
                  key={btn.runs}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  disabled={postingBall || isCompleted}
                  onClick={() =>
                    recordQuickBall({
                      runsBatter: btn.runs,
                      runsExtras: 0,
                      extraType: "NONE",
                      isWicket: false,
                      wicketType: null,
                      label: btn.runs === 0 ? "Dot ball" : `${btn.runs} run${btn.runs > 1 ? "s" : ""}`,
                    })
                  }
                  className={`flex flex-col items-center justify-center rounded-2xl border py-3.5 transition disabled:opacity-45 ${btn.cls}`}
                >
                  <span className="tabular-nums text-2xl font-bold leading-none">{btn.label}</span>
                  <span className="mt-1 text-[10px] font-medium opacity-75">{btn.sub}</span>
                </motion.button>
              ))}
            </div>

            {/* Row 2: 1-Tap Wide, No Ball, Wicket + Quick Sim */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={postingBall || isCompleted}
                onClick={() =>
                  recordQuickBall({
                    runsBatter: 0,
                    runsExtras: 1,
                    extraType: "WIDE",
                    isWicket: false,
                    wicketType: null,
                    label: "Wide (+1)",
                  })
                }
                className="rounded-2xl border border-amber-500/35 bg-amber-500/15 py-3 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-45"
              >
                Wide (+1)
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={postingBall || isCompleted}
                onClick={() =>
                  recordQuickBall({
                    runsBatter: 0,
                    runsExtras: 1,
                    extraType: "NO_BALL",
                    isWicket: false,
                    wicketType: null,
                    label: "No Ball (+1)",
                  })
                }
                className="rounded-2xl border border-amber-500/35 bg-amber-500/15 py-3 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25 disabled:opacity-45"
              >
                No Ball (+1)
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                disabled={postingBall || isCompleted}
                onClick={() =>
                  recordQuickBall({
                    runsBatter: 0,
                    runsExtras: 0,
                    extraType: "NONE",
                    isWicket: true,
                    wicketType,
                    label: `WICKET (${wicketType.replace("_", " ")})`,
                  })
                }
                className="rounded-2xl border border-rose-500/45 bg-rose-500/20 py-3 text-sm font-bold text-rose-300 transition hover:bg-rose-500/30 disabled:opacity-45"
              >
                Wicket!
              </motion.button>

              <button
                type="button"
                disabled={postingBall || isCompleted}
                onClick={handleQuickSimulate}
                className="rounded-2xl border border-white/15 bg-white/[0.05] py-3 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.1] disabled:opacity-45"
              >
                Auto-Sim 1 Ball
              </button>
            </div>

            {/* Wicket Type selector used by the 1-tap Wicket button */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] text-zinc-500">Wicket type:</span>
              {WICKET_TYPES.map((wt) => (
                <button
                  key={wt}
                  type="button"
                  onClick={() => setWicketType(wt)}
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition ${
                    wicketType === wt
                      ? "bg-white text-zinc-950 border-white"
                      : "border-white/10 bg-white/[0.04] text-zinc-400 hover:text-white"
                  }`}
                >
                  {wt.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          {/* Ball-by-Ball Live Commentary List (right below keypad) */}
          <div className="space-y-2.5">
            <h3 className="px-1 text-xs font-semibold uppercase tracking-widest text-zinc-500">
              Ball-by-Ball &amp; Live Commentary ({balls.length})
            </h3>
            {balls.length === 0 ? (
              <div className="glass-card rounded-2xl p-6 text-center text-xs text-zinc-500">
                No balls yet. Tap <strong>0, 1, 2, 3, 4, 6, Wide, No Ball</strong> or <strong>Wicket!</strong> above to post your first ball.
              </div>
            ) : (
              balls.slice(0, 25).map((b) => {
                const chip = ballChipStyle(b);
                const draftVal = drafts[b.seq] ?? (b.aiCommentary || "");
                const busy = busySeq === b.seq;
                return (
                  <div key={b.seq} className="glass-card rounded-2xl p-3.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums rounded-lg border border-white/10 bg-white/[0.05] px-2 py-0.5 text-xs font-semibold text-zinc-200">
                          {b.over - 1}.{b.ballInOver}
                        </span>
                        <span className={`tabular-nums rounded-lg border px-2 py-0.5 text-xs font-bold ${chip.cls}`}>
                          {chip.label}
                        </span>
                        <span className="text-xs font-medium text-white">
                          {b.bowlerName} <span className="text-zinc-500">to</span> {b.batterName}
                        </span>
                      </div>
                      <span className="tabular-nums text-[10px] text-zinc-500">seq #{b.seq}</span>
                    </div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        value={draftVal}
                        maxLength={300}
                        onChange={(e) => setDrafts((prev) => ({ ...prev, [b.seq]: e.target.value }))}
                        placeholder="Write commentary for this ball..."
                        aria-label={`Commentary for ball ${b.over - 1}.${b.ballInOver}`}
                        className="flex-1 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none sm:text-sm"
                      />
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          disabled={busy || !draftVal.trim()}
                          onClick={() => handlePublishCommentary(b.seq, b.aiCommentary || "")}
                          className="cta-white rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                        >
                          Post
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleAiRewrite(b.seq)}
                          className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.1] disabled:opacity-45"
                        >
                          <Wand2 className="h-3.5 w-3.5" />
                          AI
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
