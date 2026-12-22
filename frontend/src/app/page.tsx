"use client";

import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, Plus, Search, User as UserIcon, WifiOff, X } from "lucide-react";
import { AdminStudioView } from "@/components/AdminStudioView";
import { AskAiView } from "@/components/AskAiView";
import { AuthModal } from "@/components/AuthModal";
import { AuthScreen } from "@/components/AuthScreen";
import { ChatView } from "@/components/ChatView";
import { LiveFeedView } from "@/components/LiveFeedView";
import { MatchSwitcher } from "@/components/MatchSwitcher";
import { MobileNav } from "@/components/MobileNav";
import { OverviewView } from "@/components/OverviewView";
import { PredictionsView } from "@/components/PredictionsView";
import { Sidebar } from "@/components/Sidebar";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { DEFAULT_MATCH_ID } from "@/lib/api";
import { TOTAL_LEGAL_BALLS } from "@/lib/mockEngine";
import { AuthResponse, Ball, FeedFilter, NavView, User } from "@/types/krikbuzz";

const VIEW_META: Record<NavView, { title: string; desc: string }> = {
  overview: { title: "Overview", desc: "Real-time telemetry & live bento scorecard" },
  feed: { title: "Live Feed", desc: "Ball-by-ball updates & AI commentary" },
  predict: { title: "Predictions", desc: "Call the next over and climb the board" },
  chat: { title: "Fan Chat", desc: "Moderated real-time stadium banter" },
  ask: { title: "Ask the Match", desc: "Strictly grounded AI Q&A" },
  leaderboard: { title: "Leaderboard", desc: "Live prediction rankings" },
  admin: { title: "Admin Studio", desc: "Create matches, score live & broadcast commentary" },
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

function AuthenticatedMatchCentre({
  user,
  token,
  onAuthSuccess,
  onLogout,
}: AuthenticatedMatchCentreProps) {
  const [selectedMatchId, setSelectedMatchId] = useState<string>(DEFAULT_MATCH_ID);
  const [activeView, setActiveView] = useState<NavView>("overview");
  const [feedFilter, setFeedFilter] = useState<FeedFilter>("all");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [seenChatCount, setSeenChatCount] = useState(0);

  // Restore alert preference + register lightweight PWA Service Worker after sign-in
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

  // Keyboard shortcuts: Cmd/Ctrl + K for quick search/Ask AI, Escape to close dialogs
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
    match,
    scorecard,
    balls,
    overStats,
    chatMessages,
    leaderboard,
    myPredictions,
    inningsSummaries,
    connectionState,
    isMockMode,
    loading,
    error,
    retry,
    sendChat,
    submitPrediction,
    refreshMyPredictions,
    askMatch,
    simulateNextBall,
    createMatch,
    updateMatch,
    postBall,
    updateCommentary,
    regenerateAiCommentary,
  } = useMatchSocket({
    matchId: selectedMatchId,
    onWicket: handleWicket,
  });

  useEffect(() => {
    setSeenChatCount(0);
  }, [selectedMatchId]);

  useEffect(() => {
    refreshMyPredictions(token);
  }, [token, refreshMyPredictions, match?.currentOver]);

  useEffect(() => {
    if (activeView === "chat") {
      setSeenChatCount(chatMessages.length);
    }
  }, [activeView, chatMessages.length]);

  const unreadChat =
    activeView === "chat" ? 0 : Math.max(0, chatMessages.length - seenChatCount);

  const currentInnings = scorecard?.innings ?? match?.currentInnings ?? 1;
  const currentOver = match?.currentOver ?? 1;
  const openOver = currentOver + 1;
  const legalBalls = scorecard?.legalBalls ?? 0;
  const totalLegalBalls = match?.oversPerInnings ? match.oversPerInnings * 6 : TOTAL_LEGAL_BALLS;
  const progressPct =
    currentInnings === 2 && scorecard?.target
      ? Math.min(100, Math.round(((scorecard.runs ?? 0) / scorecard.target) * 100))
      : Math.min(100, Math.round((legalBalls / totalLegalBalls) * 100));

  function handleAuthSuccess(auth: AuthResponse) {
    onAuthSuccess(auth, true);
  }

  function handleLogout() {
    onLogout();
  }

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

  async function handlePrimaryCta() {
    if (user?.role === "admin") {
      setSimulating(true);
      try {
        await simulateNextBall(token);
      } finally {
        setSimulating(false);
      }
      return;
    }
    setActiveView("predict");
  }

  const meta = VIEW_META[activeView];

  return (
    <div className="min-h-screen p-3 pb-24 md:p-4 md:pb-4">
      <div className="mx-auto flex max-w-[1440px] gap-4">
        {/* Separate Floating Left Glass Sidebar (matches reference frames) */}
        <Sidebar
          activeView={activeView}
          onSelectView={setActiveView}
          feedFilter={feedFilter}
          onSelectFeedFilter={setFeedFilter}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          openOver={openOver}
          unreadChat={unreadChat}
          matchInnings={currentInnings}
          progressPct={progressPct}
          user={user}
          isAdmin={user?.role === "admin"}
          onOpenAuth={() => setAuthOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />

        {/* Separate Floating Right Main Glass Panel */}
        <main className="glass-shell min-h-[calc(100vh-32px)] min-w-0 flex-1 rounded-[28px] p-4 sm:p-6">
          {/* Top Header Bar */}
          <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[26px]">
                {meta.title}
              </h1>
              <p aria-live="polite" className="mt-0.5 truncate text-xs text-zinc-400">
                {match?.id === "demo" || !match ? "Demo Match" : match.venue || match.id} ·{" "}
                {match?.teamA || "IND"} vs {match?.teamB || "AUS"} · Innings {currentInnings}
                <span className="ml-2 font-semibold text-zinc-300 tabular-nums md:hidden">
                  ({scorecard?.runs ?? 0}/{scorecard?.wickets ?? 0} in {scorecard?.overs ?? "0.0"})
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <MatchSwitcher
                matches={matches}
                selectedMatchId={selectedMatchId}
                onSelect={setSelectedMatchId}
              />
              {/* Secondary dark-glass Live Status Pill */}
              <span
                role="status"
                aria-live="polite"
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-xl ${
                  connectionState === "live" || connectionState === "mock"
                    ? "border-white/15 bg-white/[0.05] text-zinc-100"
                    : connectionState === "reconnecting"
                    ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                    : "border-rose-500/35 bg-rose-500/15 text-rose-300"
                }`}
              >
                {connectionState === "offline" ? (
                  <>
                    <WifiOff className="h-3.5 w-3.5" />
                    Offline
                  </>
                ) : connectionState === "reconnecting" ? (
                  <>
                    <span className="h-2 w-2 animate-pulse rounded-full bg-amber-400" />
                    Reconnecting...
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

              {/* Wicket Alerts Bell */}
              <button
                type="button"
                onClick={handleToggleAlerts}
                aria-label={alertsEnabled ? "Disable wicket alerts" : "Enable wicket alerts"}
                title={alertsEnabled ? "Wicket alerts on" : "Enable wicket alerts"}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition focus-visible:outline-2 focus-visible:outline-white/70 ${
                  alertsEnabled
                    ? "border-white/25 bg-white/15 text-white"
                    : "border-white/12 bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                }`}
              >
                {alertsEnabled ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
              </button>

              {/* Mobile Auth Icon */}
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                aria-label="Account"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-zinc-300 transition hover:bg-white/[0.08] hover:text-white md:hidden"
              >
                <UserIcon className="h-4 w-4" />
              </button>

              {/* Primary luminous white CTA */}
              <button
                type="button"
                onClick={handlePrimaryCta}
                disabled={simulating}
                className="cta-white inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition hover:brightness-95 active:scale-[0.98] disabled:opacity-60 sm:text-[13px]"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2.5} />
                {user?.role === "admin"
                  ? simulating
                    ? "Bowling..."
                    : "Simulate Ball"
                  : `Predict Over`}
              </button>
            </div>
          </header>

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

          {/* Animated View Switcher */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeView === "overview" && (
                <OverviewView
                  match={match}
                  scorecard={scorecard}
                  balls={balls}
                  overStats={overStats}
                  onNavigate={setActiveView}
                />
              )}

              {activeView === "feed" && (
                <LiveFeedView
                  balls={balls}
                  scorecard={scorecard}
                  inningsSummaries={inningsSummaries}
                  filter={feedFilter}
                  onChangeFilter={setFeedFilter}
                  searchQuery={searchQuery}
                  loading={loading}
                />
              )}

              {(activeView === "predict" || activeView === "leaderboard") && (
                <PredictionsView
                  mode={activeView}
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

              {activeView === "chat" && (
                <ChatView
                  messages={chatMessages}
                  user={user}
                  token={token}
                  isMockMode={isMockMode}
                  onSendMessage={sendChat}
                  onRequireAuth={() => setAuthOpen(true)}
                />
              )}

              {activeView === "ask" && (
                <AskAiView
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
                  matches={matches}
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

      {/* Mobile Frosted-Glass Bottom Nav */}
      <MobileNav
        activeView={activeView}
        onSelectView={setActiveView}
        unreadChat={unreadChat}
        isAdmin={user?.role === "admin"}
      />

      {/* Quick Search / Command Palette (⌘K) */}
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
                  placeholder="Filter balls by player, or jump to Ask the Match..."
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
                    setActiveView("feed");
                    setFeedFilter("all");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Filter Live Feed
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveView("ask");
                    setSearchOpen(false);
                  }}
                  className="cta-white rounded-full px-3 py-1.5 text-xs font-semibold"
                >
                  Open Ask the Match
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveView("predict");
                    setSearchOpen(false);
                  }}
                  className="rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.1]"
                >
                  Predict Over {openOver}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Auth Modal */}
      <AuthModal
        open={authOpen}
        user={user}
        onClose={() => setAuthOpen(false)}
        onSuccess={handleAuthSuccess}
        onLogout={handleLogout}
      />
    </div>
  );
}
