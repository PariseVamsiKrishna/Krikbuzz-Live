"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, LayoutGrid, Radio, Search, Trophy, User as UserIcon, WifiOff, X } from "lucide-react";
import { AdminStudioView } from "@/components/AdminStudioView";
import { AnimatedNumber } from "@/components/AnimatedNumber";
import { AskAiView } from "@/components/AskAiView";
import { AuthModal } from "@/components/AuthModal";
import { AuthScreen } from "@/components/AuthScreen";
import { LeaguesView } from "@/components/LeaguesView";
import { LiveFeedView } from "@/components/LiveFeedView";
import { MatchesBoardView } from "@/components/MatchesBoardView";
import { MatchHighlightsPanel, MatchScorecardPanel } from "@/components/MatchScorecardPanel";
import { MobileNav } from "@/components/MobileNav";
import { OverviewView } from "@/components/OverviewView";
import { PredictionsView } from "@/components/PredictionsView";
import { Sidebar } from "@/components/Sidebar";
import { TeamView } from "@/components/TeamView";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { TOTAL_LEGAL_BALLS } from "@/lib/mockEngine";
import {
  AuthResponse,
  Ball,
  CategoryMatchesPage,
  FeedFilter,
  MatchCategory,
  MatchFullStats,
  NavView,
  User,
} from "@/types/krikbuzz";

const BOARD_PAGE_SIZE = 6;

const VIEW_META: Record<NavView, { title: string; desc: string }> = {
  home: { title: "Matches", desc: "Live, upcoming and completed matches" },
  live: { title: "Live", desc: "Ball-by-ball commentary & over prediction" },
  scorecard: { title: "Scorecard", desc: "Full batting & bowling scorecard for both innings" },
  stats: { title: "Stats", desc: "Runs-per-over line chart & key match stats" },
  highlights: { title: "Highlights", desc: "Centuries, fifties, catch outs, wickets & boundaries" },
  team: { title: "Team", desc: "Squads and playing lineups" },
  ask: { title: "Ask AI", desc: "Live match context synced for grounded explanations" },
  admin: { title: "Admin Studio", desc: "Schedule matches, run toss & score ball-by-ball" },
};

function readStoredAuth(): { token: string; user: User } | null {
  for (const store of [localStorage, sessionStorage]) {
    try {
      const savedToken = store.getItem("krikbuzz:token");
      const savedUser = store.getItem("krikbuzz:user");
      if (!savedToken?.trim() || !savedUser) continue;
      const parsed = JSON.parse(savedUser) as Partial<User>;
      if (parsed?.id && parsed?.email && parsed?.name && (parsed.role === "fan" || parsed.role === "admin")) {
        return { token: savedToken, user: parsed as User };
      }
    } catch {
      // ignore corrupted storage entries
    }
  }
  return null;
}

function writeStoredAuth(auth: AuthResponse, rememberMe: boolean) {
  clearStoredAuth();
  try {
    const store = rememberMe ? localStorage : sessionStorage;
    store.setItem("krikbuzz:token", auth.token);
    store.setItem("krikbuzz:user", JSON.stringify(auth.user));
  } catch {
    // ignore storage quota errors
  }
}

function clearStoredAuth() {
  for (const store of [localStorage, sessionStorage]) {
    try {
      store.removeItem("krikbuzz:token");
      store.removeItem("krikbuzz:user");
    } catch {
      // ignore storage errors
    }
  }
}

export default function KrikbuzzMatchCentre() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const restored = readStoredAuth();
    if (restored) {
      setToken(restored.token);
      setUser(restored.user);
    }
    setAuthReady(true);
  }, []);

  function handleAuthSuccess(auth: AuthResponse, rememberMe = true) {
    writeStoredAuth(auth, rememberMe);
    setToken(auth.token);
    setUser(auth.user);
  }

  function handleLogout() {
    clearStoredAuth();
    setToken(null);
    setUser(null);
  }

  if (!authReady) {
    return <div className="min-h-screen bg-[#09090b]" />;
  }

  if (!token || !user) {
    return <AuthScreen onSuccess={handleAuthSuccess} />;
  }

  return (
    <AuthenticatedMatchCentre
      user={user}
      token={token}
      onAuthSuccess={handleAuthSuccess}
      onLogout={handleLogout}
    />
  );
}

interface AuthenticatedMatchCentreProps {
  user: User;
  token: string;
  onAuthSuccess: (auth: AuthResponse, rememberMe?: boolean) => void;
  onLogout: () => void;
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

function AuthenticatedMatchCentre({
  user,
  token,
  onAuthSuccess,
  onLogout,
}: AuthenticatedMatchCentreProps) {
  // Start on Matches Board (no match selected) immediately after login
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<NavView>("home");
  const [boardTab, setBoardTab] = useState<"dashboard" | "leagues">("dashboard");
  const [boardCategory, setBoardCategory] = useState<MatchCategory>("live");
  const [boardPage, setBoardPage] = useState(0);
  const [boardData, setBoardData] = useState<CategoryMatchesPage | null>(null);
  const [boardLoading, setBoardLoading] = useState(true);
  const [boardError, setBoardError] = useState<string | null>(null);
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [fullStats, setFullStats] = useState<MatchFullStats | null>(null);
  const [fullStatsLoading, setFullStatsLoading] = useState(false);
  const [fullStatsError, setFullStatsError] = useState<string | null>(null);

  useEffect(() => {
    try {
      if (localStorage.getItem("krikbuzz:alerts") === "true") {
        setAlertsEnabled(true);
      }
    } catch {
      // ignore storage errors
    }
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setAuthOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleWicket = useCallback(
    (ball: Ball) => {
      if (!alertsEnabled || typeof window === "undefined" || !("Notification" in window)) return;
      if (Notification.permission === "granted") {
        new Notification("WICKET! Krikbuzz Live", {
          body: `${ball.batterName} out (${ball.wicketType || "OUT"}) off ${ball.bowlerName} — ${ball.scorecard.runs}/${ball.scorecard.wickets}`,
          icon: "/icon.svg",
        });
      }
    },
    [alertsEnabled]
  );

  const {
    matches,
    adminMatches,
    match,
    scorecard,
    balls,
    overStats,
    leaderboard,
    myPredictions,
    connectionState,
    isMockMode,
    catchUpBehind,
    nextReplayInSec,
    skipToLive,
    loading,
    error,
    retry,
    submitPrediction,
    refreshMyPredictions,
    refreshAdminMatches,
    fetchCategoryPage,
    fetchMatchFullStats,
    askMatch,
    createMatch,
    updateMatch,
    postBall,
    updateCommentary,
    regenerateAiCommentary,
  } = useMatchSocket({
    matchId: selectedMatchId,
    token,
    onWicket: handleWicket,
  });

  useEffect(() => {
    refreshMyPredictions(token);
  }, [token, refreshMyPredictions, match?.currentOver]);

  useEffect(() => {
    if (activeView === "admin" && user.role === "admin") {
      refreshAdminMatches(token);
    }
  }, [activeView, user.role, token, refreshAdminMatches]);

  const loadFullStats = useCallback(
    async (targetId: string, kind: "stats" | "scorecard") => {
      setFullStatsLoading(true);
      setFullStatsError(null);
      try {
        const res = await fetchMatchFullStats(targetId, kind);
        setFullStats(res);
      } catch {
        setFullStatsError("Could not load full match scorecard and stats.");
      } finally {
        setFullStatsLoading(false);
      }
    },
    [fetchMatchFullStats]
  );

  useEffect(() => {
    if (!selectedMatchId) {
      setFullStats(null);
      return;
    }
    if (activeView !== "scorecard" && activeView !== "stats" && activeView !== "highlights") return;
    const kind = activeView === "scorecard" ? "scorecard" : "stats";
    loadFullStats(selectedMatchId, kind);
  }, [selectedMatchId, activeView, match?.lastSeq, match?.status, loadFullStats]);

  function openMatch(id: string) {
    setSelectedMatchId(id);
    setFullStats(null);
    setActiveView("live");
  }

  function handleSelectView(view: NavView) {
    if (view === "home") {
      setSelectedMatchId(null);
      setActiveView("home");
      return;
    }
    setActiveView(view);
  }

  const currentInnings = scorecard?.innings ?? match?.currentInnings ?? 1;
  const currentOver = match?.currentOver ?? 1;
  const openOver = currentOver + 1;
  const legalBalls = scorecard?.legalBalls ?? 0;
  const totalLegalBalls = match?.oversPerInnings ? match.oversPerInnings * 6 : TOTAL_LEGAL_BALLS;
  const progressPct =
    currentInnings === 2 && scorecard?.target
      ? Math.min(100, Math.round(((scorecard.runs ?? 0) / scorecard.target) * 100))
      : Math.min(100, Math.round((legalBalls / totalLegalBalls) * 100));

  async function handleToggleAlerts() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (alertsEnabled) {
      setAlertsEnabled(false);
      localStorage.setItem("krikbuzz:alerts", "false");
      return;
    }
    const perm =
      Notification.permission === "default"
        ? await Notification.requestPermission()
        : Notification.permission;
    if (perm === "granted") {
      setAlertsEnabled(true);
      localStorage.setItem("krikbuzz:alerts", "true");
    }
  }

  const isBoard = selectedMatchId === null && activeView !== "admin";
  const matchStatusUpper = (match?.status || "").toUpperCase();
  const isMatchLive = matchStatusUpper === "LIVE";
  const isMatchCompleted = matchStatusUpper === "COMPLETED";
  const isMatchUpcoming = matchStatusUpper === "UPCOMING";

  const loadBoardPage = useCallback(
    async (category: MatchCategory, page: number) => {
      setBoardLoading(true);
      setBoardError(null);
      try {
        const res = await fetchCategoryPage(category, page, BOARD_PAGE_SIZE);
        setBoardData(res);
      } catch {
        setBoardError("Backend is waking up or unreachable. Please click Retry.");
      } finally {
        setBoardLoading(false);
      }
    },
    [fetchCategoryPage]
  );

  useEffect(() => {
    if (!isBoard) return;
    let cancelled = false;
    setBoardLoading(true);
    setBoardError(null);
    fetchCategoryPage(boardCategory, boardPage, BOARD_PAGE_SIZE)
      .then((res) => {
        if (!cancelled) setBoardData(res);
      })
      .catch(() => {
        if (!cancelled) setBoardError("Backend is waking up or unreachable. Please click Retry.");
      })
      .finally(() => {
        if (!cancelled) setBoardLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isBoard, boardCategory, boardPage, fetchCategoryPage]);

  function handleChangeBoardCategory(next: MatchCategory) {
    setBoardCategory(next);
    setBoardPage(0);
  }

  function handleRetryBoard() {
    loadBoardPage(boardCategory, boardPage);
    if (connectionState === "offline") retry();
  }

  const meta = VIEW_META[activeView];
  const lastSix = balls.slice(0, 6).reverse();

  // Initial post-login Matches Board (no match dashboard shown yet)
  if (isBoard) {
    return (
      <div className="min-h-screen p-3 md:p-4">
        <main className="glass-shell mx-auto min-h-[calc(100vh-32px)] max-w-[1440px] rounded-[28px] p-4 sm:p-6">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center">
                <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_0_14px_rgba(56,189,248,0.55)]">
                  <defs>
                    <linearGradient id="kb-board-grad" x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
                      <stop stopColor="#38bdf8" />
                      <stop offset="0.55" stopColor="#3b82f6" />
                      <stop offset="1" stopColor="#6366f1" />
                    </linearGradient>
                  </defs>
                  <path
                    d="M5 26c4-11 9-16 14-10 4 4 4 10 10 10 5 0 7-6 7-11"
                    fill="none"
                    stroke="url(#kb-board-grad)"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="31" cy="11" r="2.6" fill="#ffffff" />
                </svg>
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white">
                  {boardTab === "leagues" ? "Leagues" : "Dashboard"}
                </h1>
                <p className="text-xs text-zinc-400">
                  {boardTab === "leagues"
                    ? "Browse leagues, standings, and click any country name to view its flag"
                    : "Live, upcoming, and completed matches"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${
                  boardError || connectionState === "offline"
                    ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
                    : "border-white/15 bg-white/[0.05] text-zinc-100"
                }`}
              >
                {boardError || connectionState === "offline" ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    Offline
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                    {connectionState === "mock" ? "Demo Data" : "Connected"}
                  </>
                )}
              </span>

              {user.role === "admin" && (
                <button
                  type="button"
                  onClick={() => setActiveView("admin")}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.1]"
                >
                  <Radio className="h-3.5 w-3.5" />
                  Admin Studio
                </button>
              )}

              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-100 transition hover:bg-white/[0.1]"
              >
                <UserIcon className="h-3.5 w-3.5" />
                {user.name}
              </button>
            </div>
          </header>

          {/* Top-level Dashboard / Leagues switcher */}
          <div
            role="tablist"
            aria-label="Home sections"
            className="mb-5 inline-flex gap-1 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === "dashboard"}
              onClick={() => setBoardTab("dashboard")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                boardTab === "dashboard" ? "cta-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Dashboard
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={boardTab === "leagues"}
              onClick={() => setBoardTab("leagues")}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                boardTab === "leagues" ? "cta-white" : "text-zinc-400 hover:text-white"
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              Leagues
            </button>
          </div>

          {boardTab === "dashboard" ? (
            <MatchesBoardView
              category={boardCategory}
              onChangeCategory={handleChangeBoardCategory}
              data={boardData}
              loading={boardLoading}
              error={boardError}
              onRetry={handleRetryBoard}
              onPageChange={setBoardPage}
              onSelectMatch={openMatch}
            />
          ) : (
            <LeaguesView
              user={user}
              token={token}
              availableMatches={matches}
              onSelectMatch={openMatch}
            />
          )}
        </main>

        <AuthModal
          open={authOpen}
          user={user}
          onClose={() => setAuthOpen(false)}
          onSuccess={(auth) => onAuthSuccess(auth, true)}
          onLogout={onLogout}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen p-3 pb-24 md:p-4 md:pb-4">
      <div className="mx-auto flex max-w-[1440px] gap-4">
        <Sidebar
          activeView={activeView}
          onSelectView={handleSelectView}
          feedFilter={feedFilter}
          onSelectFeedFilter={setFeedFilter}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          openOver={openOver}
          matchInnings={currentInnings}
          progressPct={progressPct}
          user={user}
          isAdmin={user.role === "admin"}
          isLive={isMatchLive}
          onOpenAuth={() => setAuthOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />

        <main className="glass-shell min-h-[calc(100vh-32px)] min-w-0 flex-1 rounded-[28px] p-4 sm:p-6">
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[26px]">
                {meta.title}
              </h1>
              <p aria-live="polite" className="mt-0.5 truncate text-xs text-zinc-400">
                {activeView === "admin" ? (
                  meta.desc
                ) : (
                  <>
                    {match?.venue || match?.id || "Match"} · {match?.teamA || "Team A"} vs{" "}
                    {match?.teamB || "Team B"} · Innings {currentInnings}
                    <span className="ml-2 font-semibold text-zinc-300 tabular-nums md:hidden">
                      ({scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0} in {scorecard?.overs ?? "0.0"})
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedMatchId && activeView !== "admin" && match && (
                <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xl">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isMatchLive
                        ? "animate-pulse bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                        : isMatchUpcoming
                        ? "bg-amber-400"
                        : "bg-zinc-500"
                    }`}
                  />
                  <span className="max-w-[180px] truncate">
                    {match.teamA} vs {match.teamB}
                  </span>
                </span>
              )}

              <span
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-xl ${
                  isMatchCompleted
                    ? "border-white/15 bg-white/[0.05] text-zinc-300"
                    : isMatchUpcoming
                    ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                    : connectionState === "live" || connectionState === "mock"
                    ? "border-white/15 bg-white/[0.05] text-zinc-100"
                    : connectionState === "reconnecting"
                    ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                    : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                }`}
              >
                {isMatchCompleted ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-zinc-400" />
                    <span className="tabular-nums">
                      Completed · {scorecard?.overs ?? "0.0"} ov
                    </span>
                  </>
                ) : isMatchUpcoming ? (
                  <>
                    <span className="h-2 w-2 rounded-full bg-amber-400" />
                    Upcoming
                  </>
                ) : connectionState === "offline" ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    Offline
                  </>
                ) : connectionState === "reconnecting" ? (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    Reconnecting...
                  </>
                ) : catchUpBehind > 0 ? (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    <span className="tabular-nums">Catching up · {catchUpBehind} behind</span>
                  </>
                ) : (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                    <span className="tabular-nums">
                      {connectionState === "mock" ? "Live Demo" : "Live"} ·{" "}
                      {scorecard?.overs ?? "0.0"} ov
                    </span>
                  </>
                )}
              </span>

              <button
                type="button"
                onClick={handleToggleAlerts}
                aria-label={alertsEnabled ? "Disable wicket alerts" : "Enable wicket alerts"}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition focus-visible:outline-2 focus-visible:outline-white/70 ${
                  alertsEnabled
                    ? "border-white/25 bg-white/15 text-white"
                    : "border-white/12 bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                {alertsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                aria-label="Account"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.08] hover:text-white md:hidden"
              >
                <UserIcon className="h-4 w-4" />
              </button>
            </div>
          </header>

          {catchUpBehind > 0 && activeView !== "admin" && (
            <div
              role="status"
              aria-live="polite"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/12 px-4 py-3 text-xs text-amber-100 backdrop-blur-xl"
            >
              <div className="flex items-center gap-2.5">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                <span className="tabular-nums">
                  Catching up from network drop ·{" "}
                  <strong>
                    {catchUpBehind} {catchUpBehind === 1 ? "ball" : "balls"} behind
                  </strong>{" "}
                  · Next ball in <strong>{nextReplayInSec}s</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={skipToLive}
                className="cta-white rounded-full px-4 py-1.5 text-xs font-semibold transition hover:brightness-95 active:scale-[0.98]"
              >
                Skip to Live
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={retry}
                className="rounded-lg border border-amber-400/40 px-2.5 py-1 font-semibold hover:bg-amber-500/20"
              >
                Retry
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeView === "live" && (
                <div className="space-y-4">
                  {/* Live Score Banner */}
                  <div className="glass-card flex flex-wrap items-center justify-between gap-4 rounded-[24px] p-5">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                        {scorecard?.battingTeam || match?.teamA} · Innings {currentInnings}
                        {match?.status ? ` · ${match.status}` : ""}
                      </p>
                      <div className="mt-1 flex flex-wrap items-baseline gap-3">
                        <span className="tabular-nums text-4xl font-bold leading-none text-white">
                          <AnimatedNumber value={scorecard?.runs ?? 0} />/{scorecard?.wickets ?? 0}
                        </span>
                        <span className="tabular-nums text-sm text-zinc-300">
                          {scorecard?.overs ?? "0.0"} ov · CRR {(scorecard?.runRate ?? 0).toFixed(2)}
                        </span>
                        {scorecard?.target != null && (
                          <span className="tabular-nums rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                            Target {scorecard.target}
                          </span>
                        )}
                        {match?.status === "COMPLETED" && match.result && (
                          <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                            {match.result}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {lastSix.length === 0 ? (
                        <span className="text-xs text-zinc-500">Awaiting first delivery</span>
                      ) : (
                        lastSix.map((b) => {
                          const chip = ballChipStyle(b);
                          return (
                            <span
                              key={b.seq}
                              className={`tabular-nums inline-flex h-7 min-w-7 items-center justify-center rounded-full border px-2 text-xs font-bold ${chip.cls}`}
                            >
                              {chip.label}
                            </span>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Commentary (+ Next Over Prediction for LIVE matches only) */}
                  <div className={`grid gap-4 ${isMatchLive ? "xl:grid-cols-[1.55fr_1fr]" : "grid-cols-1"}`}>
                    <LiveFeedView
                      balls={balls}
                      filter={feedFilter}
                      onChangeFilter={setFeedFilter}
                      searchQuery={searchQuery}
                      loading={loading}
                    />
                    {isMatchLive && (
                      <PredictionsView
                        mode="predict"
                        stacked
                        match={match}
                        myPredictions={myPredictions}
                        leaderboard={leaderboard}
                        user={user}
                        isMockMode={isMockMode}
                        token={token}
                        onSubmitPrediction={submitPrediction}
                        onRequireAuth={() => setAuthOpen(true)}
                      />
                    )}
                  </div>
                </div>
              )}

              {activeView === "scorecard" && (
                <MatchScorecardPanel
                  stats={fullStats?.matchId === selectedMatchId ? fullStats : null}
                  loading={fullStatsLoading}
                  error={fullStatsError}
                  onRetry={() => selectedMatchId && loadFullStats(selectedMatchId, "scorecard")}
                  title={isMatchCompleted ? "Completed Match Scorecard" : "Match Scorecard"}
                />
              )}

              {activeView === "stats" && (
                <OverviewView
                  match={match}
                  scorecard={scorecard}
                  fullStats={fullStats?.matchId === selectedMatchId ? fullStats : null}
                  fullStatsLoading={fullStatsLoading}
                  fullStatsError={fullStatsError}
                  onRetryFullStats={() =>
                    selectedMatchId && loadFullStats(selectedMatchId, "stats")
                  }
                  balls={balls}
                  overStats={overStats}
                />
              )}

              {activeView === "highlights" && (
                <MatchHighlightsPanel
                  stats={fullStats?.matchId === selectedMatchId ? fullStats : null}
                  loading={fullStatsLoading}
                  error={fullStatsError}
                  onRetry={() => selectedMatchId && loadFullStats(selectedMatchId, "stats")}
                />
              )}

              {activeView === "team" && <TeamView match={match} scorecard={scorecard} />}

              {activeView === "ask" && (
                <AskAiView
                  match={match}
                  scorecard={scorecard}
                  balls={balls}
                  user={user}
                  token={token}
                  isMockMode={isMockMode}
                  onAsk={askMatch}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}

              {activeView === "admin" && (
                <AdminStudioView
                  user={user}
                  token={token}
                  matches={adminMatches.filter((m) => {
                    const st = (m.status || "").toUpperCase();
                    return st === "UPCOMING" || st === "LIVE";
                  })}
                  activeMatch={match}
                  scorecard={scorecard}
                  balls={balls}
                  onSelectMatch={setSelectedMatchId}
                  onCreateMatch={createMatch}
                  onUpdateMatch={updateMatch}
                  onPostBall={postBall}
                  onUpdateCommentary={updateCommentary}
                  onRegenerateAiCommentary={regenerateAiCommentary}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      <MobileNav
        activeView={activeView}
        onSelectView={handleSelectView}
        isAdmin={user.role === "admin"}
      />

      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-24 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label="Search or Ask AI"
          >
            <motion.div
              initial={{ opacity: 0, y: -12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.97 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-shell w-full max-w-lg rounded-3xl p-4"
            >
              <div className="flex items-center gap-2.5 border-b border-white/[0.08] pb-3">
                <Search className="h-4 w-4 text-zinc-400" />
                <input
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter commentary by player, or jump to Ask AI..."
                  className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  aria-label="Close search"
                  className="rounded-lg p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView("live");
                    setFeedFilter("all");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Live Commentary
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView("scorecard");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Scorecard
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView("stats");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Match Stats
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView("highlights");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Highlights
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView("team");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Team Squads
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleSelectView("ask");
                    setSearchOpen(false);
                  }}
                  className="cta-white rounded-full px-3 py-1.5 text-xs font-semibold"
                >
                  Ask AI
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AuthModal
        open={authOpen}
        user={user}
        onClose={() => setAuthOpen(false)}
        onSuccess={(auth) => onAuthSuccess(auth, true)}
        onLogout={onLogout}
      />
    </div>
  );
}
