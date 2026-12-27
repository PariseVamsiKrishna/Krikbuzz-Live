"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowLeftRight,
  CalendarClock,
  Check,
  Copy,
  Pause,
  Play,
  Plus,
  Radio,
  Send,
  ShieldAlert,
  Sparkles,
  Trophy,
  Users,
  Wand2,
  Zap,
} from "lucide-react";
import { api, ApiClientError, FORCE_MOCK_MODE } from "@/lib/api";
import {
  Ball,
  CreateMatchPayload,
  League,
  MatchData,
  PlayerRole,
  Scorecard,
  SimulateBallPayload,
  UpdateMatchPayload,
  User,
} from "@/types/krikbuzz";

type AdminTab = "create" | "scorer" | "leagues" | "demo";
type OutcomeKind = "RUNS" | "WIDE" | "NO_BALL" | "WICKET";

interface SquadSlot {
  name: string;
  role: PlayerRole;
}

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

const ROLE_OPTIONS: Array<{ value: PlayerRole; label: string; short: string; cls: string }> = [
  { value: "BATTER", label: "Batter", short: "BAT", cls: "border-sky-500/35 bg-sky-500/15 text-sky-300" },
  { value: "WICKET_KEEPER", label: "Wicket-Keeper", short: "WK", cls: "border-amber-500/35 bg-amber-500/15 text-amber-300" },
  { value: "ALL_ROUNDER", label: "All-Rounder", short: "AR", cls: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300" },
  { value: "BOWLER", label: "Bowler", short: "BWL", cls: "border-violet-500/35 bg-violet-500/15 text-violet-300" },
];

const SAMPLE_TEAM_A: SquadSlot[] = [
  { name: "Rohit Sharma", role: "BATTER" },
  { name: "Shubman Gill", role: "BATTER" },
  { name: "Virat Kohli", role: "BATTER" },
  { name: "Suryakumar Yadav", role: "BATTER" },
  { name: "Rishabh Pant", role: "WICKET_KEEPER" },
  { name: "Hardik Pandya", role: "ALL_ROUNDER" },
  { name: "Ravindra Jadeja", role: "ALL_ROUNDER" },
  { name: "Axar Patel", role: "ALL_ROUNDER" },
  { name: "Kuldeep Yadav", role: "BOWLER" },
  { name: "Mohammed Shami", role: "BOWLER" },
  { name: "Jasprit Bumrah", role: "BOWLER" },
];

const SAMPLE_TEAM_B: SquadSlot[] = [
  { name: "Travis Head", role: "BATTER" },
  { name: "Mitchell Marsh", role: "ALL_ROUNDER" },
  { name: "Steve Smith", role: "BATTER" },
  { name: "Marnus Labuschagne", role: "BATTER" },
  { name: "Glenn Maxwell", role: "ALL_ROUNDER" },
  { name: "Marcus Stoinis", role: "ALL_ROUNDER" },
  { name: "Josh Inglis", role: "WICKET_KEEPER" },
  { name: "Pat Cummins", role: "BOWLER" },
  { name: "Mitchell Starc", role: "BOWLER" },
  { name: "Adam Zampa", role: "BOWLER" },
  { name: "Josh Hazlewood", role: "BOWLER" },
];

const RUN_VALUES = [0, 1, 2, 3, 4, 6];
const WIDE_EXTRA_OPTIONS = [0, 1, 2, 3, 4];
const NB_BAT_OPTIONS = [0, 1, 2, 3, 4, 6];
const WICKET_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "CAUGHT", label: "Catch" },
  { value: "BOWLED", label: "Bowled / Wicket" },
  { value: "LBW", label: "LBW" },
  { value: "RUN_OUT", label: "Run Out" },
  { value: "STUMPED", label: "Stumped" },
];

function emptyEleven(): SquadSlot[] {
  return Array.from({ length: 11 }, (_, idx) => ({
    name: "",
    role: idx === 4 ? "WICKET_KEEPER" : idx < 5 ? "BATTER" : idx < 8 ? "ALL_ROUNDER" : "BOWLER",
  }));
}

function defaultDateTimeLocal(): string {
  const d = new Date();
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function roleShort(role?: PlayerRole): { short: string; cls: string } | null {
  if (!role) return null;
  return ROLE_OPTIONS.find((r) => r.value === role) || null;
}

function ballChipStyle(ball: Ball) {
  if (ball.isWicket) return { label: "W", cls: "bg-rose-500/20 text-rose-400 border-rose-500/35" };
  if (ball.runsBatter === 6) return { label: "6", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/35" };
  if (ball.runsBatter === 4) return { label: "4", cls: "bg-violet-500/20 text-violet-300 border-violet-500/35" };
  if (ball.extraType === "WIDE") return { label: `${ball.totalRuns}w`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" };
  if (ball.extraType === "NO_BALL") return { label: `${ball.totalRuns}nb`, cls: "bg-amber-500/20 text-amber-300 border-amber-500/35" };
  if (ball.totalRuns === 0) return { label: "•", cls: "bg-white/[0.05] text-zinc-400 border-white/[0.08]" };
  return { label: String(ball.totalRuns), cls: "bg-white/[0.08] text-white border-white/[0.12]" };
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Tab 1: Match Creation (Teams, optional Venue, Date/Time, Overs, 11 Players + Roles per Team)
  const [teamAInput, setTeamAInput] = useState("India");
  const [teamBInput, setTeamBInput] = useState("Australia");
  const [venue, setVenue] = useState("");
  const [scheduledAtInput, setScheduledAtInput] = useState(defaultDateTimeLocal);
  const [oversPerInningsInput, setOversPerInningsInput] = useState("20");
  const [leagueId, setLeagueId] = useState("");
  const [leagues, setLeagues] = useState<League[]>([]);
  const [leagueName, setLeagueName] = useState("");
  const [leagueFormat, setLeagueFormat] = useState<"T20" | "ODI" | "WTC">("T20");
  const [creatingLeague, setCreatingLeague] = useState(false);
  const [assignMatchByLeague, setAssignMatchByLeague] = useState<Record<string, string>>({});
  const [squadA, setSquadA] = useState<SquadSlot[]>(emptyEleven);
  const [squadB, setSquadB] = useState<SquadSlot[]>(emptyEleven);
  const [creating, setCreating] = useState(false);

  const loadLeagues = useCallback(async () => {
    if (FORCE_MOCK_MODE) return;
    try {
      const r = await api.getLeagues();
      setLeagues(r.leagues || []);
    } catch {
      // ignore fetch error; user can retry via tab
    }
  }, []);

  useEffect(() => {
    loadLeagues();
  }, [loadLeagues]);

  // Tab 2A: Toss gate (for UPCOMING match)
  const [tossWinner, setTossWinner] = useState<string>("");
  const [tossDecision, setTossDecision] = useState<"BAT" | "BOWL" | "">("");
  const [startingToss, setStartingToss] = useState(false);

  // Tab 2B: Player Selection + Tap-only Scorer + Commentary + Explicit Send
  const [striker, setStriker] = useState("");
  const [nonStriker, setNonStriker] = useState("");
  const [bowler, setBowler] = useState("");
  const [lastBowler, setLastBowler] = useState<string | null>(null);
  const [needsBowlerPick, setNeedsBowlerPick] = useState(false);
  const [editingPlayers, setEditingPlayers] = useState(false);

  const [outcomeKind, setOutcomeKind] = useState<OutcomeKind | null>(null);
  const [selectedRuns, setSelectedRuns] = useState<number>(0);
  const [extraRuns, setExtraRuns] = useState<number>(0);
  const [wicketType, setWicketType] = useState<string>("CAUGHT");
  const [whoIsOut, setWhoIsOut] = useState<"STRIKER" | "NON_STRIKER">("STRIKER");
  const [nextBatter, setNextBatter] = useState<string>("");
  const [commentary, setCommentary] = useState("");
  const [postingBall, setPostingBall] = useState(false);

  // Inline commentary edit drafts
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [busySeq, setBusySeq] = useState<number | null>(null);
  const [endResultType, setEndResultType] = useState<"WIN" | "TIE" | "DRAW" | "NR" | "">("");
  const [simulatingDemo, setSimulatingDemo] = useState(false);
  const [lastDemoBall, setLastDemoBall] = useState<{ ball: Ball; scorecard?: Scorecard } | null>(null);

  useEffect(() => {
    // Only tick the countdown while viewing the Toss gate on an upcoming match
    if (tab !== "scorer" || activeMatch?.status !== "UPCOMING") return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [tab, activeMatch?.status]);

  const currentInnings = activeMatch?.currentInnings ?? scorecard?.innings ?? 1;
  const activeBattingTeam = scorecard?.battingTeam ?? activeMatch?.battingTeam ?? activeMatch?.teamA ?? "";
  const activeBowlingTeam = scorecard?.bowlingTeam ?? activeMatch?.bowlingTeam ?? activeMatch?.teamB ?? "";
  const battingIsA = activeBattingTeam.toLowerCase() === (activeMatch?.teamA ?? "").toLowerCase();

  const battingSquad = useMemo(
    () => (battingIsA ? activeMatch?.teamASquad || [] : activeMatch?.teamBSquad || []),
    [battingIsA, activeMatch?.teamASquad, activeMatch?.teamBSquad]
  );
  const bowlingSquad = useMemo(
    () => (battingIsA ? activeMatch?.teamBSquad || [] : activeMatch?.teamASquad || []),
    [battingIsA, activeMatch?.teamASquad, activeMatch?.teamBSquad]
  );
  const battingRoles = useMemo(
    () => (battingIsA ? activeMatch?.teamARoles || {} : activeMatch?.teamBRoles || {}),
    [battingIsA, activeMatch?.teamARoles, activeMatch?.teamBRoles]
  );
  const bowlingRoles = useMemo(
    () => (battingIsA ? activeMatch?.teamBRoles || {} : activeMatch?.teamARoles || {}),
    [battingIsA, activeMatch?.teamARoles, activeMatch?.teamBRoles]
  );

  // Sort bowlers so BOWLER & ALL_ROUNDER appear first in the picker
  const sortedBowlingSquad = useMemo(() => {
    const rank = (name: string) => {
      const r = bowlingRoles[name];
      if (r === "BOWLER") return 0;
      if (r === "ALL_ROUNDER") return 1;
      return 2;
    };
    return [...bowlingSquad].sort((a, b) => rank(a) - rank(b));
  }, [bowlingSquad, bowlingRoles]);

  const outBatters = useMemo(() => {
    const set = new Set<string>();
    for (const b of scorecard?.batters || []) {
      if (b.out) set.add(b.name);
    }
    return set;
  }, [scorecard?.batters]);

  const availableBatters = useMemo(
    () => battingSquad.filter((p) => !outBatters.has(p)),
    [battingSquad, outBatters]
  );

  const remainingForNextBatter = useMemo(
    () => availableBatters.filter((p) => p !== striker && p !== nonStriker),
    [availableBatters, striker, nonStriker]
  );

  // Reset toss & player pickers when match or innings changes
  useEffect(() => {
    setTossWinner("");
    setTossDecision("");
    setStriker("");
    setNonStriker("");
    setBowler("");
    setLastBowler(null);
    setNeedsBowlerPick(false);
    setEditingPlayers(false);
    setOutcomeKind(null);
    setExtraRuns(0);
    setWhoIsOut("STRIKER");
    setNextBatter("");
    setCommentary("");
    setDrafts({});
  }, [activeMatch?.id, currentInnings]);

  // Hydrate players from latest recorded ball on page reload if empty
  useEffect(() => {
    if (striker || nonStriker || bowler || !activeMatch || balls.length === 0) return;
    const latest = balls.find((b) => b.innings === currentInnings);
    if (!latest) return;
    let s = latest.batterName;
    let ns = latest.nonStriker || "";
    const runningRuns =
      latest.extraType === "WIDE"
        ? Math.max(0, latest.runsExtras - 1)
        : latest.extraType === "BYE" || latest.extraType === "LEG_BYE"
        ? latest.runsExtras
        : latest.runsBatter;
    const overEnded = latest.isLegal && latest.ballInOver === 6;
    if ((runningRuns % 2 === 1) !== overEnded) {
      [s, ns] = [ns, s];
    }
    const dismissed = latest.isWicket ? latest.playerOut || latest.batterName : null;
    if (s && s !== dismissed && !outBatters.has(s)) setStriker(s);
    if (ns && ns !== dismissed && !outBatters.has(ns) && ns !== s) setNonStriker(ns);
    if (overEnded) {
      setLastBowler(latest.bowlerName);
      setNeedsBowlerPick(true);
    } else if (latest.bowlerName) {
      setBowler(latest.bowlerName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMatch?.id, currentInnings, balls.length]);

  // Compute exact preview math before any early return so hooks always run in the same order
  const legalBefore = scorecard?.legalBalls ?? 0;
  const totalOvers = activeMatch?.oversPerInnings ?? 5;
  const totalLegalBalls = totalOvers * 6;
  const runsBefore = scorecard?.runs ?? 0;
  const wicketsBefore = scorecard?.wickets ?? 0;

  const preview = useMemo(() => {
    if (!outcomeKind) return null;
    const isLegal = outcomeKind !== "WIDE" && outcomeKind !== "NO_BALL";
    const runsBatter =
      outcomeKind === "RUNS" ? selectedRuns : outcomeKind === "NO_BALL" ? extraRuns : 0;
    const runsExtras =
      outcomeKind === "WIDE" ? 1 + extraRuns : outcomeKind === "NO_BALL" ? 1 : 0;
    const runningRuns =
      outcomeKind === "WICKET" ? 0 : outcomeKind === "RUNS" ? selectedRuns : extraRuns;
    const totalAdded = runsBatter + runsExtras;
    const isWicket = outcomeKind === "WICKET";
    const outName = isWicket ? (whoIsOut === "STRIKER" ? striker : nonStriker) : null;
    const legalAfter = legalBefore + (isLegal ? 1 : 0);
    const overEnded = isLegal && legalAfter > 0 && legalAfter % 6 === 0;
    const oddRuns = runningRuns % 2 === 1;
    const wicketsAfter = wicketsBefore + (isWicket ? 1 : 0);
    const allOut =
      wicketsAfter >= 10 || (isWicket && remainingForNextBatter.length === 0);
    const oversComplete = legalAfter >= totalLegalBalls;
    const targetHit =
      currentInnings === 2 && scorecard?.target != null && runsBefore + totalAdded >= scorecard.target;
    const inningsEnded = allOut || oversComplete || targetHit;

    let nextStriker = striker;
    let nextNonStriker = nonStriker;
    if (isWicket && !allOut && nextBatter) {
      if (outName === striker) nextStriker = nextBatter;
      else nextNonStriker = nextBatter;
    }
    const swapHappens = oddRuns !== overEnded;
    if (swapHappens) {
      [nextStriker, nextNonStriker] = [nextNonStriker, nextStriker];
    }

    const label =
      outcomeKind === "RUNS"
        ? selectedRuns === 0
          ? "Dot ball"
          : `${selectedRuns} run${selectedRuns > 1 ? "s" : ""}`
        : outcomeKind === "WIDE"
        ? `Wide (+${totalAdded})`
        : outcomeKind === "NO_BALL"
        ? `No Ball (+${totalAdded})`
        : `WICKET (${WICKET_OPTIONS.find((w) => w.value === wicketType)?.label || wicketType})`;

    return {
      isLegal,
      runsBatter,
      runsExtras,
      extraType: outcomeKind === "WIDE" ? "WIDE" : outcomeKind === "NO_BALL" ? "NO_BALL" : "NONE",
      totalAdded,
      isWicket,
      outName,
      runsAfter: runsBefore + totalAdded,
      wicketsAfter,
      oversAfter: `${Math.floor(legalAfter / 6)}.${legalAfter % 6}`,
      overEnded,
      oddRuns,
      swapHappens,
      allOut,
      inningsEnded,
      nextStriker,
      nextNonStriker,
      label,
    };
  }, [
    outcomeKind,
    selectedRuns,
    extraRuns,
    wicketType,
    whoIsOut,
    striker,
    nonStriker,
    nextBatter,
    remainingForNextBatter.length,
    legalBefore,
    runsBefore,
    wicketsBefore,
    totalLegalBalls,
    currentInnings,
    scorecard?.target,
  ]);

  if (!user || user.role !== "admin") {
    return (
      <div className="glass-card mx-auto max-w-md rounded-[24px] p-8 text-center">
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
          <ShieldAlert className="h-6 w-6" />
        </span>
        <h2 className="text-lg font-bold text-white">403 Admin Access Required</h2>
        <p className="mt-1.5 text-xs text-zinc-400">
          Sign in with an Admin account to create matches, run the toss, and score ball-by-ball.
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

  function updateSlot(side: "A" | "B", idx: number, patch: Partial<SquadSlot>) {
    const updater = (prev: SquadSlot[]) =>
      prev.map((slot, i) => (i === idx ? { ...slot, ...patch } : slot));
    if (side === "A") setSquadA(updater);
    else setSquadB(updater);
  }

  const filledCountA = squadA.filter((s) => s.name.trim().length > 0).length;
  const filledCountB = squadB.filter((s) => s.name.trim().length > 0).length;

  function validateSquad(slots: SquadSlot[], label: string): string | null {
    const names = slots.map((s) => s.name.trim());
    if (names.some((n) => !n)) return `${label} must have all 11 player names filled in.`;
    const lower = new Set(names.map((n) => n.toLowerCase()));
    if (lower.size !== 11) return `${label} has duplicate player names — all 11 must be unique.`;
    return null;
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
    const teamA = teamAInput.trim();
    const teamB = teamBInput.trim();
    if (!teamA || !teamB) {
      setBanner({ ok: false, text: "Both team names are required." });
      return;
    }
    if (teamA.toLowerCase() === teamB.toLowerCase()) {
      setBanner({ ok: false, text: "Team A and Team B must be different." });
      return;
    }
    const errA = validateSquad(squadA, teamA);
    if (errA) {
      setBanner({ ok: false, text: errA });
      return;
    }
    const errB = validateSquad(squadB, teamB);
    if (errB) {
      setBanner({ ok: false, text: errB });
      return;
    }
    const parsedTime = scheduledAtInput ? new Date(scheduledAtInput) : null;
    if (!parsedTime || Number.isNaN(parsedTime.getTime())) {
      setBanner({ ok: false, text: "Please select a valid match date and time." });
      return;
    }

    const teamARoles: Record<string, PlayerRole> = {};
    const teamBRoles: Record<string, PlayerRole> = {};
    const teamASquad = squadA.map((s) => {
      const n = s.name.trim();
      teamARoles[n] = s.role;
      return n;
    });
    const teamBSquad = squadB.map((s) => {
      const n = s.name.trim();
      teamBRoles[n] = s.role;
      return n;
    });

    const parsedOvers = Number.parseInt(oversPerInningsInput.trim(), 10);
    if (!Number.isFinite(parsedOvers) || parsedOvers < 1 || parsedOvers > 500) {
      setBanner({ ok: false, text: "Overs per innings must be a whole number between 1 and 500." });
      return;
    }

    setBanner(null);
    setCreating(true);
    try {
      const payload: CreateMatchPayload = {
        teamA,
        teamB,
        battingFirst: teamA,
        oversPerInnings: parsedOvers,
        venue: venue.trim() || undefined,
        scheduledAt: parsedTime.toISOString(),
        mode: "MANUAL",
        status: "UPCOMING",
        teamASquad,
        teamBSquad,
        teamARoles,
        teamBRoles,
        leagueId: leagueId || undefined,
      };
      const created = await onCreateMatch(payload, token);
      onSelectMatch(created.id);
      if (payload.leagueId) await loadLeagues();
      setBanner({
        ok: true,
        text: `Match "${teamA} vs ${teamB}" scheduled with 11 players per team. Complete the toss when match time arrives!`,
      });
      setTab("scorer");
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to create match" });
    } finally {
      setCreating(false);
    }
  }

  async function handleCreateLeague(e: FormEvent) {
    e.preventDefault();
    const name = leagueName.trim();
    if (!name) return;
    if (!FORCE_MOCK_MODE && !token) {
      onRequireAuth();
      return;
    }
    setBanner(null);
    setCreatingLeague(true);
    try {
      if (FORCE_MOCK_MODE) {
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `league-${Date.now()}`;
        const mock: League = {
          id: slug,
          name,
          format: leagueFormat,
          status: "ACTIVE",
          pointsWin: leagueFormat === "WTC" ? 12 : 2,
          pointsTie: leagueFormat === "WTC" ? 6 : 1,
          pointsDraw: leagueFormat === "WTC" ? 4 : 0,
          pointsNr: leagueFormat === "WTC" ? 4 : 1,
          completedAt: null,
          createdAt: new Date().toISOString(),
          matchCount: 0,
        };
        setLeagues((prev) => [mock, ...prev]);
        setLeagueId(mock.id);
      } else {
        const res = await api.createLeague({ name, format: leagueFormat }, token!);
        setLeagues((prev) => [res.league, ...prev]);
        setLeagueId(res.league.id);
      }
      setLeagueName("");
      setBanner({ ok: true, text: `League "${name}" created. Select it in New Match or add an existing match below.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to create league" });
    } finally {
      setCreatingLeague(false);
    }
  }

  async function handleToggleLeagueStatus(league: League) {
    if (!FORCE_MOCK_MODE && !token) {
      onRequireAuth();
      return;
    }
    const next = league.status === "COMPLETED" ? "ACTIVE" : "COMPLETED";
    setBanner(null);
    try {
      if (FORCE_MOCK_MODE) {
        setLeagues((prev) =>
          prev.map((l) =>
            l.id === league.id
              ? { ...l, status: next, completedAt: next === "COMPLETED" ? new Date().toISOString() : null }
              : l
          )
        );
      } else {
        const res = await api.updateLeagueStatus(league.id, next, token!);
        setLeagues((prev) => prev.map((l) => (l.id === res.league.id ? res.league : l)));
      }
      setBanner({ ok: true, text: `League "${league.name}" marked ${next}.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to update league" });
    }
  }

  async function handleAssignMatchToLeague(targetLeague: League) {
    const matchId = assignMatchByLeague[targetLeague.id];
    if (!matchId) return;
    setBanner(null);
    try {
      await onUpdateMatch(matchId, { leagueId: targetLeague.id }, token);
      setAssignMatchByLeague((prev) => ({ ...prev, [targetLeague.id]: "" }));
      await loadLeagues();
      setBanner({ ok: true, text: `Match "${matchId}" added to ${targetLeague.name}.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to add match to league" });
    }
  }

  async function handleConfirmToss() {
    if (!activeMatch || !tossWinner || !tossDecision) return;
    const otherTeam = tossWinner === activeMatch.teamA ? activeMatch.teamB : activeMatch.teamA;
    const battingFirst = tossDecision === "BAT" ? tossWinner : otherTeam;
    const tossInfo = `${tossWinner} won the toss and chose to ${tossDecision === "BAT" ? "bat" : "bowl"} first`;
    setBanner(null);
    setStartingToss(true);
    try {
      await onUpdateMatch(
        activeMatch.id,
        { status: "LIVE", battingFirst, tossInfo },
        token
      );
      setBanner({
        ok: true,
        text: `${tossInfo}. Now pick the opening batters and bowler!`,
      });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to save toss" });
    } finally {
      setStartingToss(false);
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

  const canSendBall = Boolean(
    activeMatch &&
      activeMatch.status === "LIVE" &&
      legalBefore < totalLegalBalls &&
      striker &&
      nonStriker &&
      bowler &&
      !needsBowlerPick &&
      preview &&
      (!preview.isWicket || preview.allOut || Boolean(nextBatter)) &&
      !postingBall
  );

  async function handleSendBall() {
    if (!preview || !canSendBall || !activeMatch) return;
    setBanner(null);
    setPostingBall(true);
    try {
      const res = await onPostBall(
        {
          runsBatter: preview.runsBatter,
          runsExtras: preview.runsExtras,
          extraType: preview.extraType,
          isWicket: preview.isWicket,
          wicketType: preview.isWicket ? wicketType : null,
          batterName: striker,
          nonStriker,
          playerOut: preview.outName,
          bowlerName: bowler,
          commentary: commentary.trim() || undefined,
          generateAiCommentary: false,
        },
        token
      );

      if (preview.inningsEnded) {
        setStriker("");
        setNonStriker("");
        setBowler("");
        setLastBowler(null);
        setNeedsBowlerPick(false);
        setBanner({
          ok: true,
          text:
            currentInnings === 1
              ? `Innings 1 complete! ${activeBattingTeam} posted ${preview.runsAfter}/${preview.wicketsAfter} (${preview.oversAfter} ov). Target: ${preview.runsAfter + 1} — pick opening players for Innings 2!`
              : `${preview.label} sent — ${preview.runsAfter}/${preview.wicketsAfter} (${preview.oversAfter} ov). Match complete!`,
        });
      } else {
        setStriker(preview.nextStriker);
        setNonStriker(preview.nextNonStriker);
        if (preview.overEnded) {
          setLastBowler(bowler);
          setBowler("");
          setNeedsBowlerPick(true);
        }
        const notes: string[] = [];
        if (preview.swapHappens) notes.push(`Strike swapped → ${preview.nextStriker} on strike`);
        if (preview.overEnded) notes.push("Over complete — pick next bowler");
        setBanner({
          ok: true,
          text: `${preview.label} sent${res ? ` (#${res.seq})` : ""} — ${preview.runsAfter}/${preview.wicketsAfter} (${preview.oversAfter} ov)${
            notes.length ? ` · ${notes.join(" · ")}` : ""
          }`,
        });
      }

      setOutcomeKind(null);
      setExtraRuns(0);
      setWhoIsOut("STRIKER");
      setNextBatter("");
      setCommentary("");
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to send ball" });
    } finally {
      setPostingBall(false);
    }
  }

  async function handleSimulateDemoBall(target: MatchData) {
    if (!FORCE_MOCK_MODE && !token) {
      onRequireAuth();
      return;
    }
    setSimulatingDemo(true);
    setBanner(null);
    try {
      const res = await api.simulateBall(target.id, token!, {});
      setLastDemoBall(res);
      const sc = res.scorecard;
      setBanner({
        ok: true,
        text: `Simulated ball #${res.ball.seq}: ${res.ball.isWicket ? "WICKET" : `${res.ball.totalRuns} run${res.ball.totalRuns === 1 ? "" : "s"}`}${
          sc ? ` — ${sc.runs}/${sc.wickets} (${sc.overs} ov)` : ""
        }`,
      });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to simulate ball" });
    } finally {
      setSimulatingDemo(false);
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
      setBanner({ ok: true, text: `Live commentary updated for ball #${seq}.` });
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

  const isUpcoming = activeMatch?.status === "UPCOMING";
  const isCompleted = activeMatch?.status === "COMPLETED";
  const scheduledMs = activeMatch?.scheduledAt ? Date.parse(activeMatch.scheduledAt) : 0;
  const tossUnlocked = !scheduledMs || Number.isNaN(scheduledMs) || nowMs >= scheduledMs;
  const needsOpeningPlayers = !isUpcoming && !isCompleted && (!striker || !nonStriker || editingPlayers);
  const showBowlerPicker = !isUpcoming && !isCompleted && !needsOpeningPlayers && (needsBowlerPick || !bowler);

  const lastSix = balls.filter((b) => b.innings === currentInnings).slice(0, 6).reverse();
  const nextBallNum = `${Math.floor(legalBefore / 6)}.${(legalBefore % 6) + 1}`;
  const strikerStat = scorecard?.batters?.find((b) => b.name === striker);
  const nonStrikerStat = scorecard?.batters?.find((b) => b.name === nonStriker);
  const bowlerStat = scorecard?.bowlers?.find((b) => b.name === bowler);

  return (
    <div className="space-y-4">
      {/* Header Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Admin workflow"
          className="flex flex-wrap items-center gap-3 sm:gap-4"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "create"}
            onClick={() => setTab("create")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "create"
                ? "cta-white border-white"
                : "border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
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
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "scorer"
                ? "cta-white border-white"
                : "border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            2. Toss &amp; Live Scorer
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "leagues"}
            onClick={() => {
              setTab("leagues");
              loadLeagues();
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "leagues"
                ? "cta-white border-white"
                : "border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <Trophy className="h-3.5 w-3.5" />
            3. Leagues
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "demo"}
            onClick={() => setTab("demo")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold transition ${
              tab === "demo"
                ? "cta-white border-white"
                : "border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08] hover:text-white"
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            4. Demo Simulator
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

      {/* TAB 1: Create Scheduled Match with 11 Players & Roles per Team */}
      {tab === "create" && (
        <div className="grid gap-4 xl:grid-cols-[1.55fr_1fr]">
          <form onSubmit={handleCreateMatch} className="glass-card space-y-5 rounded-[24px] p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-white">Schedule New Match</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Add both teams, date/time, optional venue, and all 11 players with their roles per team.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSquadA(SAMPLE_TEAM_A.map((p) => ({ ...p })));
                  setSquadB(SAMPLE_TEAM_B.map((p) => ({ ...p })));
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.12]"
              >
                <Sparkles className="h-3 w-3" />
                Fill 11 Sample Players
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-team-a" className="mb-1 block text-xs font-medium text-zinc-300">
                  Team A Name *
                </label>
                <input
                  id="admin-team-a"
                  required
                  value={teamAInput}
                  onChange={(e) => setTeamAInput(e.target.value)}
                  placeholder="e.g. India"
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-team-b" className="mb-1 block text-xs font-medium text-zinc-300">
                  Team B Name *
                </label>
                <input
                  id="admin-team-b"
                  required
                  value={teamBInput}
                  onChange={(e) => setTeamBInput(e.target.value)}
                  placeholder="e.g. Australia"
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="admin-venue" className="mb-1 block text-xs font-medium text-zinc-300">
                  Venue <span className="text-zinc-500">(optional)</span>
                </label>
                <input
                  id="admin-venue"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  placeholder="e.g. Wankhede Stadium, Mumbai"
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-scheduled-at" className="mb-1 block text-xs font-medium text-zinc-300">
                  Match Date &amp; Time *
                </label>
                <input
                  id="admin-scheduled-at"
                  type="datetime-local"
                  required
                  value={scheduledAtInput}
                  onChange={(e) => setScheduledAtInput(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none [color-scheme:dark]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="admin-overs" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Overs per Innings <span className="text-zinc-500">(any value, 1–500)</span>
              </label>
              <input
                id="admin-overs"
                type="number"
                inputMode="numeric"
                min={1}
                max={500}
                value={oversPerInningsInput}
                onChange={(e) => setOversPerInningsInput(e.target.value)}
                placeholder="e.g. 20, 50, 90, or 450"
                className="tabular-nums w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none sm:max-w-xs"
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                Type any over count (e.g. 12, 20, 50, 90, or up to 450 for a Test-length match; end as Win/Draw/Tie/NR).
              </p>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between gap-2">
                <label htmlFor="admin-league" className="block text-xs font-medium text-zinc-300">
                  League <span className="text-zinc-500">(optional)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setTab("leagues")}
                  className="text-[11px] font-medium text-zinc-300 underline-offset-2 hover:text-white hover:underline"
                >
                  Create / manage leagues
                </button>
              </div>
              <select
                id="admin-league"
                value={leagueId}
                onChange={(e) => setLeagueId(e.target.value)}
                className="w-full rounded-xl border border-white/[0.12] bg-zinc-900 px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
              >
                <option value="">Standalone match (no league)</option>
                {leagues.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.format})
                  </option>
                ))}
              </select>
            </div>

            {/* Mandatory 11 Players per Team + Role Type */}
            <div className="grid gap-4 lg:grid-cols-2">
              {([
                { side: "A" as const, name: teamAInput || "Team A", slots: squadA, count: filledCountA },
                { side: "B" as const, name: teamBInput || "Team B", slots: squadB, count: filledCountB },
              ]).map((team) => (
                <div key={team.side} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-white">
                      <Users className="h-3.5 w-3.5 text-zinc-400" />
                      {team.name} Squad
                    </span>
                    <span
                      className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        team.count === 11
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {team.count} / 11
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {team.slots.map((slot, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <span className="tabular-nums w-5 shrink-0 text-right text-[10px] font-semibold text-zinc-500">
                          {idx + 1}
                        </span>
                        <input
                          value={slot.name}
                          onChange={(e) => updateSlot(team.side, idx, { name: e.target.value })}
                          placeholder={`Player ${idx + 1}`}
                          aria-label={`${team.name} player ${idx + 1}`}
                          className="min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-white/[0.05] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-600 focus:border-white/35 focus:outline-none"
                        />
                        <div className="flex shrink-0 gap-0.5">
                          {ROLE_OPTIONS.map((r) => (
                            <button
                              key={r.value}
                              type="button"
                              onClick={() => updateSlot(team.side, idx, { role: r.value })}
                              title={r.label}
                              className={`rounded-md border px-1.5 py-1 text-[9px] font-bold transition ${
                                slot.role === r.value
                                  ? r.cls
                                  : "border-white/[0.06] bg-white/[0.02] text-zinc-500 hover:text-zinc-300"
                              }`}
                            >
                              {r.short}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={creating || filledCountA < 11 || filledCountB < 11}
              className="cta-white w-full rounded-2xl py-3 text-sm font-semibold transition hover:brightness-95 disabled:opacity-45"
            >
              {creating ? "Scheduling Match..." : "Create Scheduled Match"}
            </button>
          </form>

          {/* Existing Matches List (UPCOMING & LIVE only — completed matches are excluded) */}
          <div className="glass-card rounded-[24px] p-5">
            <h3 className="mb-3 text-sm font-bold text-white">Active Matches ({matches.length})</h3>
            {matches.length === 0 ? (
              <p className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-6 text-center text-xs text-zinc-500">
                No upcoming or live matches right now. Schedule a new match on the left.
              </p>
            ) : (
            <div className="max-h-[700px] space-y-2.5 overflow-y-auto pr-0.5">
              {matches.map((m) => (
                <div key={m.id} className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">
                        {m.teamA} vs {m.teamB}
                      </p>
                      <p className="tabular-nums mt-0.5 truncate text-[11px] text-zinc-400">
                        <span className="font-mono text-zinc-300">{m.id}</span> ·{" "}
                        {m.status === "UPCOMING" && m.scheduledAt
                          ? new Date(m.scheduledAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })
                          : `${m.scorecard.runs}/${m.scorecard.wickets} (${m.scorecard.overs}/${m.oversPerInnings ?? 5})`}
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
                      {m.status === "UPCOMING" ? "Toss & Start" : "Score Match"}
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
                    {m.status !== "UPCOMING" && (
                      <div className="flex items-center gap-1.5">
                        {m.status === "LIVE" && (
                          <select
                            aria-label={`Result type for ${m.teamA} vs ${m.teamB}`}
                            value={endResultType}
                            onChange={(e) =>
                              setEndResultType(e.target.value as "WIN" | "TIE" | "DRAW" | "NR" | "")
                            }
                            className="rounded-full border border-white/10 bg-zinc-900 px-2 py-1 text-[10px] text-zinc-200 focus:outline-none"
                          >
                            <option value="">Auto</option>
                            <option value="WIN">WIN</option>
                            <option value="TIE">TIE</option>
                            <option value="DRAW">DRAW</option>
                            <option value="NR">NR</option>
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            handleToggleMatchUpdate(
                              m,
                              m.status === "LIVE"
                                ? {
                                    status: "COMPLETED",
                                    ...(endResultType ? { resultType: endResultType } : {}),
                                  }
                                : { status: "LIVE" }
                            )
                          }
                          className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/10"
                        >
                          {m.status === "LIVE" ? "End Match" : "Reopen"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: League Management (create leagues, add matches, mark completed) */}
      {tab === "leagues" && (() => {
        const unassignedMatches = matches.filter((m) => !m.leagueId);
        return (
          <div className="grid gap-4 xl:grid-cols-[1fr_1.45fr]">
            <form onSubmit={handleCreateLeague} className="glass-card space-y-4 rounded-[24px] p-5">
              <div>
                <h2 className="text-base font-bold text-white">Create League</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Create a league to track points tables, then add new or existing matches to it.
                </p>
              </div>
              <div>
                <label htmlFor="admin-league-name" className="mb-1 block text-xs font-medium text-zinc-300">
                  League Name *
                </label>
                <input
                  id="admin-league-name"
                  required
                  value={leagueName}
                  onChange={(e) => setLeagueName(e.target.value)}
                  placeholder="e.g. ICC World Test Championship"
                  className="w-full rounded-xl border border-white/[0.12] bg-white/[0.06] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="admin-league-format" className="mb-1 block text-xs font-medium text-zinc-300">
                  Points Format
                </label>
                <select
                  id="admin-league-format"
                  value={leagueFormat}
                  onChange={(e) => setLeagueFormat(e.target.value as "T20" | "ODI" | "WTC")}
                  className="w-full rounded-xl border border-white/[0.12] bg-zinc-900 px-3.5 py-2.5 text-sm text-white focus:border-white/40 focus:outline-none"
                >
                  <option value="T20">T20 (W2 / T1 / NR1 / D0)</option>
                  <option value="ODI">ODI (W2 / T1 / NR1 / D0)</option>
                  <option value="WTC">WTC (W12 / T6 / D4 / NR4)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creatingLeague || !leagueName.trim()}
                className="cta-white inline-flex w-full items-center justify-center gap-1.5 rounded-2xl py-2.5 text-sm font-semibold transition hover:brightness-95 disabled:opacity-45"
              >
                <Plus className="h-4 w-4" />
                {creatingLeague ? "Creating..." : "Create League"}
              </button>
            </form>

            <div className="glass-card rounded-[24px] p-5">
              <h3 className="mb-3 text-sm font-bold text-white">Leagues ({leagues.length})</h3>
              {leagues.length === 0 ? (
                <p className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-6 text-center text-xs text-zinc-500">
                  No leagues yet. Create one on the left — or continue creating standalone matches in New Match.
                </p>
              ) : (
                <div className="space-y-3">
                  {leagues.map((l) => (
                    <div key={l.id} className="space-y-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-white">{l.name}</p>
                          <p className="tabular-nums mt-0.5 text-[11px] text-zinc-400">
                            {l.format} · {l.matchCount} {l.matchCount === 1 ? "match" : "matches"} · Win {l.pointsWin} / Tie {l.pointsTie} / Draw {l.pointsDraw} / NR {l.pointsNr}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                            l.status === "COMPLETED"
                              ? "border-white/15 bg-white/[0.06] text-zinc-300"
                              : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                          }`}
                        >
                          {l.status}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {l.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => {
                              setLeagueId(l.id);
                              setTab("create");
                            }}
                            className="cta-white inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold"
                          >
                            <Plus className="h-3 w-3" />
                            New Match in League
                          </button>
                        )}
                        {l.status === "ACTIVE" && unassignedMatches.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <select
                              aria-label={`Select match to add to ${l.name}`}
                              value={assignMatchByLeague[l.id] || ""}
                              onChange={(e) =>
                                setAssignMatchByLeague((prev) => ({ ...prev, [l.id]: e.target.value }))
                              }
                              className="rounded-full border border-white/12 bg-zinc-900 px-3 py-1 text-[11px] text-white focus:outline-none"
                            >
                              <option value="">Add existing match...</option>
                              {unassignedMatches.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.teamA} vs {m.teamB} ({m.id})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              disabled={!assignMatchByLeague[l.id]}
                              onClick={() => handleAssignMatchToLeague(l)}
                              className="rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/[0.14] disabled:opacity-40"
                            >
                              Add
                            </button>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleLeagueStatus(l)}
                          className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1]"
                        >
                          {l.status === "COMPLETED" ? "Reopen League" : "Mark Completed"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* TAB 2: Toss Gate -> Player Picker Bar -> Tap-only Live Scorer */}
      {tab === "scorer" && activeMatch && (
        <div className="space-y-4">
          {/* STATE A: UPCOMING -> Toss Setup unlocked at match start time */}
          {isUpcoming && (
            <div className="glass-card space-y-5 rounded-[24px] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    <CalendarClock className="h-3 w-3" />
                    Toss Setup
                  </span>
                  <h2 className="mt-2 text-xl font-bold text-white">
                    {activeMatch.teamA} vs {activeMatch.teamB}
                  </h2>
                  {activeMatch.venue && <p className="text-xs text-zinc-400">{activeMatch.venue}</p>}
                </div>
                {scheduledMs > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-right">
                    <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                      {tossUnlocked ? "Ready for toss" : "Opens in"}
                    </p>
                    <p className="tabular-nums text-lg font-bold text-white">
                      {tossUnlocked ? "LIVE TIME" : formatCountdown(scheduledMs - nowMs)}
                    </p>
                    <p className="text-[10px] text-zinc-400">
                      {new Date(scheduledMs).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    </p>
                  </div>
                )}
              </div>

              {!tossUnlocked && (
                <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                  Toss controls unlock automatically at the scheduled match time.
                </p>
              )}

              <div className={tossUnlocked ? "space-y-4" : "pointer-events-none space-y-4 opacity-45"}>
                <div>
                  <p className="mb-2 text-xs font-semibold text-zinc-300">1. Who won the toss?</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {[activeMatch.teamA, activeMatch.teamB].map((team) => (
                      <button
                        key={team}
                        type="button"
                        onClick={() => setTossWinner(team)}
                        className={`rounded-2xl border py-4 text-sm font-bold transition ${
                          tossWinner === team
                            ? "cta-white border-transparent"
                            : "border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.09]"
                        }`}
                      >
                        {team}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-semibold text-zinc-300">2. Elected to...</p>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {([
                      { value: "BAT" as const, label: "Bat First" },
                      { value: "BOWL" as const, label: "Bowl First" },
                    ]).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={!tossWinner}
                        onClick={() => setTossDecision(opt.value)}
                        className={`rounded-2xl border py-4 text-sm font-bold transition disabled:opacity-40 ${
                          tossDecision === opt.value
                            ? "cta-white border-transparent"
                            : "border-white/12 bg-white/[0.04] text-white hover:bg-white/[0.09]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {tossWinner && tossDecision && (
                  <p className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
                    <strong>{tossWinner}</strong> won the toss and chose to{" "}
                    <strong>{tossDecision === "BAT" ? "bat" : "bowl"}</strong> first —{" "}
                    <strong>
                      {tossDecision === "BAT"
                        ? tossWinner
                        : tossWinner === activeMatch.teamA
                        ? activeMatch.teamB
                        : activeMatch.teamA}
                    </strong>{" "}
                    will open the batting.
                  </p>
                )}

                <button
                  type="button"
                  disabled={!tossUnlocked || !tossWinner || !tossDecision || startingToss}
                  onClick={handleConfirmToss}
                  className="cta-white w-full rounded-2xl py-3 text-sm font-semibold transition hover:brightness-95 disabled:opacity-45"
                >
                  {startingToss ? "Starting Match..." : "Confirm Toss & Go Live"}
                </button>
              </div>
            </div>
          )}

          {/* STATE B/C: Live / Completed Scoreboard + Pickers + Tap-Only Scorer */}
          {!isUpcoming && (
            <>
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[22px] p-4">
                <div className="space-y-0.5">
                  <p className="text-[11px] font-medium text-zinc-400">
                    Inn {currentInnings} · <strong className="text-white">{activeBattingTeam}</strong> batting vs{" "}
                    {activeBowlingTeam}
                  </p>
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span className="tabular-nums text-3xl font-bold text-white">
                      {runsBefore}/{wicketsBefore}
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

              {/* Opening Players Picker Bar */}
              {needsOpeningPlayers && (
                <div className="glass-card space-y-4 rounded-[24px] border border-emerald-500/25 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-white">
                      Pick Players for Innings {currentInnings}
                    </h2>
                    {editingPlayers && (
                      <button
                        type="button"
                        onClick={() => setEditingPlayers(false)}
                        className="text-xs text-zinc-400 hover:text-white"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  {/* Striker */}
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-zinc-300">
                      Striker ({activeBattingTeam}) *
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableBatters.map((p) => {
                        const badge = roleShort(battingRoles[p]);
                        const selected = striker === p;
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => {
                              setStriker(p);
                              if (nonStriker === p) setNonStriker("");
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                              selected
                                ? "cta-white border-transparent"
                                : "border-white/12 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]"
                            }`}
                          >
                            {p}
                            {badge && !selected && (
                              <span className={`rounded-full border px-1.5 py-0 text-[9px] font-bold ${badge.cls}`}>
                                {badge.short}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Non-Striker */}
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-zinc-300">
                      Non-Striker ({activeBattingTeam}) *
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {availableBatters
                        .filter((p) => p !== striker)
                        .map((p) => {
                          const badge = roleShort(battingRoles[p]);
                          const selected = nonStriker === p;
                          return (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setNonStriker(p)}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                selected
                                  ? "cta-white border-transparent"
                                  : "border-white/12 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]"
                              }`}
                            >
                              {p}
                              {badge && !selected && (
                                <span className={`rounded-full border px-1.5 py-0 text-[9px] font-bold ${badge.cls}`}>
                                  {badge.short}
                                </span>
                              )}
                            </button>
                          );
                        })}
                    </div>
                  </div>

                  {/* Bowler */}
                  <div>
                    <p className="mb-1.5 text-xs font-medium text-zinc-300">
                      Bowler ({activeBowlingTeam}) *
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {sortedBowlingSquad.map((p) => {
                        const badge = roleShort(bowlingRoles[p]);
                        const selected = bowler === p;
                        const bowledLastOver = p === lastBowler;
                        return (
                          <button
                            key={p}
                            type="button"
                            disabled={bowledLastOver}
                            onClick={() => {
                              setBowler(p);
                              setNeedsBowlerPick(false);
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                              selected
                                ? "cta-white border-transparent"
                                : "border-white/12 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.1]"
                            }`}
                          >
                            {p}
                            {badge && !selected && (
                              <span className={`rounded-full border px-1.5 py-0 text-[9px] font-bold ${badge.cls}`}>
                                {badge.short}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!striker || !nonStriker || !bowler}
                    onClick={() => {
                      setEditingPlayers(false);
                      setNeedsBowlerPick(false);
                    }}
                    className="cta-white w-full rounded-2xl py-2.5 text-xs font-semibold disabled:opacity-45"
                  >
                    Confirm Players &amp; Start Scoring
                  </button>
                </div>
              )}

              {/* New Over Bowler Picker Bar */}
              {showBowlerPicker && (
                <div className="glass-card space-y-3 rounded-[24px] border border-violet-500/30 p-5">
                  <h2 className="text-sm font-bold text-white">
                    {lastBowler ? "Over Complete — Pick Next Bowler" : "Pick Bowler"} ({activeBowlingTeam})
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {lastBowler
                      ? `${lastBowler} bowled the previous over and cannot bowl consecutive overs.`
                      : "Tap a bowler from the squad below."}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {sortedBowlingSquad.map((p) => {
                      const badge = roleShort(bowlingRoles[p]);
                      const disabled = p === lastBowler;
                      return (
                        <button
                          key={p}
                          type="button"
                          disabled={disabled}
                          onClick={() => {
                            setBowler(p);
                            setNeedsBowlerPick(false);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1.5 text-xs font-semibold text-zinc-100 transition hover:bg-white/[0.12] disabled:cursor-not-allowed disabled:opacity-30"
                        >
                          {p}
                          {badge && (
                            <span className={`rounded-full border px-1.5 py-0 text-[9px] font-bold ${badge.cls}`}>
                              {badge.short}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Main Tap-Only Live Scorer Card */}
              {!isCompleted && !needsOpeningPlayers && !showBowlerPicker && (
                <div className="glass-card space-y-4 rounded-[24px] p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-white">Next Ball · {nextBallNum}</h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStriker(nonStriker);
                          setNonStriker(striker);
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1]"
                      >
                        <ArrowLeftRight className="h-3 w-3" />
                        Swap Strike
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPlayers(true)}
                        className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.1]"
                      >
                        Change Players
                      </button>
                    </div>
                  </div>

                  {/* Active Players Summary */}
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] px-3.5 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                        On Strike *
                      </p>
                      <p className="truncate text-sm font-bold text-white">{striker}</p>
                      <p className="tabular-nums text-[11px] text-zinc-400">
                        {strikerStat ? `${strikerStat.runs} (${strikerStat.balls})` : "0 (0)"}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                        Non-Striker
                      </p>
                      <p className="truncate text-sm font-bold text-white">{nonStriker}</p>
                      <p className="tabular-nums text-[11px] text-zinc-400">
                        {nonStrikerStat ? `${nonStrikerStat.runs} (${nonStrikerStat.balls})` : "0 (0)"}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] px-3.5 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-300">
                        Bowler
                      </p>
                      <p className="truncate text-sm font-bold text-white">{bowler}</p>
                      <p className="tabular-nums text-[11px] text-zinc-400">
                        {bowlerStat
                          ? `${bowlerStat.wickets}/${bowlerStat.runs} (${bowlerStat.overs})`
                          : "0/0 (0.0)"}
                      </p>
                    </div>
                  </div>

                  {/* Step 1: Pick Runs */}
                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                      Pick Ball Outcome
                    </p>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {RUN_VALUES.map((r) => {
                        const active = outcomeKind === "RUNS" && selectedRuns === r;
                        return (
                          <motion.button
                            key={r}
                            type="button"
                            whileTap={{ scale: 0.94 }}
                            onClick={() => {
                              setOutcomeKind("RUNS");
                              setSelectedRuns(r);
                              setExtraRuns(0);
                            }}
                            className={`rounded-2xl border py-3 text-center transition ${
                              active
                                ? "cta-white border-transparent"
                                : r === 6
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                                : r === 4
                                ? "border-violet-500/35 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25"
                                : "border-white/10 bg-white/[0.05] text-white hover:bg-white/[0.11]"
                            }`}
                          >
                            <span className="tabular-nums block text-2xl font-bold leading-none">{r}</span>
                            <span className="mt-1 block text-[10px] opacity-75">
                              {r === 0 ? "Dot" : r === 1 ? "Single" : r === 4 ? "Four" : r === 6 ? "Six" : "Runs"}
                            </span>
                          </motion.button>
                        );
                      })}
                    </div>

                    <div className="mt-2 grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOutcomeKind("WIDE");
                          setExtraRuns(0);
                        }}
                        className={`rounded-2xl border py-3 text-sm font-bold transition ${
                          outcomeKind === "WIDE"
                            ? "bg-amber-400 text-zinc-950 border-transparent"
                            : "border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        }`}
                      >
                        Wide
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOutcomeKind("NO_BALL");
                          setExtraRuns(0);
                        }}
                        className={`rounded-2xl border py-3 text-sm font-bold transition ${
                          outcomeKind === "NO_BALL"
                            ? "bg-amber-400 text-zinc-950 border-transparent"
                            : "border-amber-500/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25"
                        }`}
                      >
                        No Ball
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOutcomeKind("WICKET");
                          setExtraRuns(0);
                          setWhoIsOut("STRIKER");
                          setNextBatter("");
                        }}
                        className={`rounded-2xl border py-3 text-sm font-bold transition ${
                          outcomeKind === "WICKET"
                            ? "bg-rose-500 text-white border-transparent"
                            : "border-rose-500/45 bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                        }`}
                      >
                        Out / Wicket
                      </button>
                    </div>
                  </div>

                  {/* Extra runs sub-picker for Wide / No Ball */}
                  {(outcomeKind === "WIDE" || outcomeKind === "NO_BALL") && (
                    <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-3.5">
                      <p className="mb-2 text-xs font-medium text-amber-200">
                        {outcomeKind === "WIDE"
                          ? "Additional runs taken on this Wide (base +1 already added):"
                          : "Runs off the bat on this No Ball (base +1 already added):"}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(outcomeKind === "WIDE" ? WIDE_EXTRA_OPTIONS : NB_BAT_OPTIONS).map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setExtraRuns(n)}
                            className={`tabular-nums rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                              extraRuns === n
                                ? "bg-amber-400 text-zinc-950 border-transparent"
                                : "border-amber-500/30 bg-white/[0.04] text-amber-100 hover:bg-amber-500/20"
                            }`}
                          >
                            +{n} (Total {1 + n})
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Wicket sub-pickers: dismissal type, who is out, next batter */}
                  {outcomeKind === "WICKET" && (
                    <div className="space-y-3 rounded-2xl border border-rose-500/30 bg-rose-500/[0.06] p-4">
                      <div>
                        <p className="mb-1.5 text-xs font-medium text-rose-200">How was the batter out?</p>
                        <div className="flex flex-wrap gap-1.5">
                          {WICKET_OPTIONS.map((w) => (
                            <button
                              key={w.value}
                              type="button"
                              onClick={() => setWicketType(w.value)}
                              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                                wicketType === w.value
                                  ? "bg-rose-500 text-white border-transparent"
                                  : "border-rose-500/30 bg-white/[0.04] text-rose-200 hover:bg-rose-500/20"
                              }`}
                            >
                              {w.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-medium text-rose-200">Who is out?</p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setWhoIsOut("STRIKER")}
                            className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${
                              whoIsOut === "STRIKER"
                                ? "cta-white border-transparent"
                                : "border-white/15 bg-white/[0.04] text-zinc-200"
                            }`}
                          >
                            {striker} (Striker)
                          </button>
                          <button
                            type="button"
                            onClick={() => setWhoIsOut("NON_STRIKER")}
                            className={`rounded-full border px-3.5 py-1 text-xs font-semibold ${
                              whoIsOut === "NON_STRIKER"
                                ? "cta-white border-transparent"
                                : "border-white/15 bg-white/[0.04] text-zinc-200"
                            }`}
                          >
                            {nonStriker} (Non-Striker)
                          </button>
                        </div>
                      </div>

                      <div>
                        <p className="mb-1.5 text-xs font-medium text-rose-200">
                          Pick Next Batter ({remainingForNextBatter.length} remaining)
                        </p>
                        {wicketsBefore + 1 >= 10 || remainingForNextBatter.length === 0 ? (
                          <p className="text-xs font-semibold text-amber-300">
                            All Out — this wicket will end the innings.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {remainingForNextBatter.map((p) => {
                              const badge = roleShort(battingRoles[p]);
                              return (
                                <button
                                  key={p}
                                  type="button"
                                  onClick={() => setNextBatter(p)}
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                                    nextBatter === p
                                      ? "cta-white border-transparent"
                                      : "border-white/12 bg-white/[0.05] text-zinc-100 hover:bg-white/[0.12]"
                                  }`}
                                >
                                  {p}
                                  {badge && nextBatter !== p && (
                                    <span className={`rounded-full border px-1.5 py-0 text-[9px] font-bold ${badge.cls}`}>
                                      {badge.short}
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Auto-Math Preview Bar */}
                  {preview && (
                    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs text-zinc-200">
                      <span className="font-semibold text-white">{preview.label}</span>
                      {" · "}
                      <span className="tabular-nums">
                        Score → {preview.runsAfter}/{preview.wicketsAfter} ({preview.oversAfter} ov)
                      </span>
                      {" · "}
                      <span>{preview.isLegal ? "Legal ball" : "Extra ball (re-bowl)"}</span>
                      {preview.swapHappens && (
                        <span className="text-emerald-300">
                          {" · "}Swap strike → {preview.nextStriker} faces next
                        </span>
                      )}
                      {preview.overEnded && !preview.inningsEnded && (
                        <span className="text-violet-300">{" · "}Over ends (pick next bowler)</span>
                      )}
                      {preview.inningsEnded && (
                        <span className="text-amber-300">{" · "}Innings ends</span>
                      )}
                    </div>
                  )}

                  {/* Manual Commentary (ONLY text field at score time) */}
                  <div>
                    <label htmlFor="scorer-commentary" className="mb-1 block text-xs font-medium text-zinc-300">
                      Commentary
                    </label>
                    <textarea
                      id="scorer-commentary"
                      rows={2}
                      maxLength={300}
                      value={commentary}
                      onChange={(e) => setCommentary(e.target.value)}
                      placeholder="Type live commentary for this ball..."
                      className="w-full rounded-xl border border-white/[0.12] bg-white/[0.05] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/40 focus:outline-none"
                    />
                  </div>

                  {/* Explicit Send Button */}
                  <button
                    type="button"
                    disabled={!canSendBall}
                    onClick={handleSendBall}
                    className="cta-white inline-flex w-full items-center justify-center gap-2 rounded-2xl py-3 text-sm font-bold transition hover:brightness-95 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                    {postingBall
                      ? "Sending..."
                      : preview
                      ? `Send Ball (${preview.label})`
                      : "Select an Outcome to Send"}
                  </button>
                </div>
              )}

              {isCompleted && (
                <div className="glass-card flex items-center justify-between gap-3 rounded-[22px] p-5">
                  <div>
                    <h2 className="text-sm font-bold text-white">Match Completed</h2>
                    <p className="text-xs text-emerald-300 font-medium">
                      {activeMatch.result || "This match has ended."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleMatchUpdate(activeMatch, { status: "LIVE" })}
                    className="rounded-full border border-white/15 bg-white/[0.06] px-4 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.12]"
                  >
                    Reopen Match
                  </button>
                </div>
              )}

              {/* Ball-by-Ball Commentary History */}
              <div className="space-y-2.5">
                <h3 className="px-1 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                  Ball-by-Ball History ({balls.length})
                </h3>
                {balls.length === 0 ? (
                  <div className="glass-card rounded-2xl p-6 text-center text-xs text-zinc-500">
                    No deliveries sent yet.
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
                            placeholder="Edit commentary..."
                            className="flex-1 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none sm:text-sm"
                          />
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={busy || !draftVal.trim()}
                              onClick={() => handlePublishCommentary(b.seq, b.aiCommentary || "")}
                              className="cta-white rounded-xl px-3.5 py-1.5 text-xs font-semibold disabled:opacity-45"
                            >
                              Save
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
            </>
          )}
        </div>
      )}

      {/* TAB 4: Demo Simulator (judge-facing admin controls for the always-live demo match) */}
      {tab === "demo" && (() => {
        const demoMatch = matches.find((m) => m.id === "demo") ?? null;
        if (!demoMatch) {
          return (
            <div className="glass-card rounded-[24px] p-8 text-center text-xs text-zinc-400">
              No <span className="font-mono text-white">demo</span> match found. Create one in{" "}
              <strong>1. New Match</strong> or enable demo seeding on the backend.
            </div>
          );
        }
        const isDemoLive = (demoMatch.status || "").toUpperCase() === "LIVE";
        const displaySc = lastDemoBall?.scorecard ?? demoMatch.scorecard;
        return (
          <div className="glass-card space-y-5 rounded-[24px] p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                  Built-in Live Simulator
                </p>
                <h2 className="mt-1 text-xl font-bold text-white">
                  {demoMatch.teamA} vs {demoMatch.teamB}{" "}
                  <span className="ml-1 font-mono text-xs font-normal text-zinc-400">(demo)</span>
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Controls for judges: trigger instant deliveries, pause/resume auto-ticks, or reopen the demo match.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    isDemoLive
                      ? "bg-emerald-500/15 text-emerald-300"
                      : "bg-white/[0.08] text-zinc-300"
                  }`}
                >
                  {demoMatch.status}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                    demoMatch.simulatorPaused
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-white/[0.06] text-zinc-300"
                  }`}
                >
                  {demoMatch.simulatorPaused ? "Auto Paused" : `Mode: ${demoMatch.mode || "SIMULATED"}`}
                </span>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="text-[11px] text-zinc-400">Score</p>
                <p className="tabular-nums mt-1 text-2xl font-bold text-white">
                  {displaySc.runs}/{displaySc.wickets}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="text-[11px] text-zinc-400">Overs · Innings</p>
                <p className="tabular-nums mt-1 text-2xl font-bold text-white">
                  {displaySc.overs} <span className="text-sm font-medium text-zinc-400">· Inn {displaySc.innings}</span>
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
                <p className="text-[11px] text-zinc-400">Latest Sequence</p>
                <p className="tabular-nums mt-1 text-2xl font-bold text-white">
                  #{lastDemoBall?.ball.seq ?? demoMatch.lastSeq}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!isDemoLive || simulatingDemo || FORCE_MOCK_MODE}
                onClick={() => handleSimulateDemoBall(demoMatch)}
                className="cta-white inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Zap className="h-3.5 w-3.5" />
                {simulatingDemo ? "Simulating..." : "Simulate 1 Ball"}
              </button>

              {isDemoLive && (
                <button
                  type="button"
                  onClick={() =>
                    handleToggleMatchUpdate(demoMatch, {
                      mode: "SIMULATED",
                      simulatorPaused: !demoMatch.simulatorPaused,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/[0.1]"
                >
                  {demoMatch.simulatorPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                  {demoMatch.simulatorPaused ? "Resume Auto" : "Pause Auto"}
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  handleToggleMatchUpdate(
                    demoMatch,
                    isDemoLive
                      ? { status: "COMPLETED" }
                      : { status: "LIVE", mode: "SIMULATED", simulatorPaused: false }
                  )
                }
                className="rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.1]"
              >
                {isDemoLive ? "End Demo" : "Reopen Live"}
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectMatch(demoMatch.id);
                  setTab("scorer");
                }}
                className="rounded-xl border border-white/12 bg-white/[0.03] px-4 py-2.5 text-xs font-semibold text-zinc-300 transition hover:bg-white/[0.08] hover:text-white"
              >
                Open in Scorer
              </button>
            </div>

            {lastDemoBall && (
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-xs text-zinc-300">
                <span className="font-mono text-white">#{lastDemoBall.ball.seq}</span> ·{" "}
                <strong>{lastDemoBall.ball.bowlerName}</strong> to{" "}
                <strong>{lastDemoBall.ball.batterName}</strong> —{" "}
                {lastDemoBall.ball.isWicket
                  ? `WICKET (${lastDemoBall.ball.wicketType || "OUT"})`
                  : `${lastDemoBall.ball.totalRuns} run${lastDemoBall.ball.totalRuns === 1 ? "" : "s"}`}
                {lastDemoBall.ball.aiCommentary ? ` · ${lastDemoBall.ball.aiCommentary}` : ""}
              </div>
            )}

            <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4">
              <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                How the demo works
              </p>
              <ul className="space-y-1.5 text-xs leading-relaxed text-zinc-300">
                <li>
                  <strong className="text-white">Auto-tick every 3s:</strong> The backend scheduler runs while{" "}
                  <span className="font-mono text-zinc-200">demo</span> is <span className="font-mono text-emerald-300">LIVE</span>,{" "}
                  <span className="font-mono text-zinc-200">SIMULATED</span>, and unpaused (uses a Redis lock when multi-instance is enabled).
                </li>
                <li>
                  <strong className="text-white">Realistic rules &amp; odds:</strong> Dot 28%, 1 run 30%, 2 runs 12%, 3 runs 2%, 4 runs 12%, 6 runs 6%, Wide 4%, No-ball 2%, Wicket 4% — with strike rotation, bowler rotation, and legal-ball over tracking.
                </li>
                <li>
                  <strong className="text-white">Endless looping, monotonic seq:</strong> After {demoMatch.oversPerInnings ?? 5} overs (or 10 wickets) per innings, it sets a target, switches to Innings 2, then rolls into a new cycle without ever resetting <span className="font-mono text-zinc-200">seq</span> so WebSocket replay stays gap-free.
                </li>
                <li>
                  <strong className="text-white">Same live pipeline &amp; quota guard:</strong> Each ball commits to PostgreSQL first, then fans out over WebSocket (<span className="font-mono text-zinc-200">AFTER_COMMIT</span>), scores predictions, and generates Gemini commentary only when at least one viewer is connected.
                </li>
              </ul>
            </div>
          </div>
        );
      })()}

      {tab === "scorer" && !activeMatch && (
        <div className="glass-card rounded-[24px] p-8 text-center text-xs text-zinc-500">
          Create or select a match in <strong>1. New Match</strong> first.
        </div>
      )}
    </div>
  );
}
