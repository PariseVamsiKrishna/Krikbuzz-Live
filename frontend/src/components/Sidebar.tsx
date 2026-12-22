"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Home,
  MessageSquare,
  Radio,
  Search,
  Sparkles,
  Target,
  Trophy,
} from "lucide-react";
import { FeedFilter, NavView, User } from "@/types/krikbuzz";

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  feedFilter: FeedFilter;
  onSelectFeedFilter: (filter: FeedFilter) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  openOver: number;
  unreadChat: number;
  matchInnings: number;
  progressPct: number;
  user: User | null;
  isAdmin?: boolean;
  onOpenAuth: () => void;
  onOpenSearch: () => void;
}

function getInitials(user: User | null): string {
  if (!user?.name) return "VK";
  const parts = user.name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function Sidebar({
  activeView,
  onSelectView,
  feedFilter,
  onSelectFeedFilter,
  collapsed,
  onToggleCollapse,
  openOver,
  unreadChat,
  matchInnings,
  progressPct,
  user,
  isAdmin = false,
  onOpenAuth,
  onOpenSearch,
}: SidebarProps) {
  const [feedOpen, setFeedOpen] = useState(true);
  const [hoveredItem, setHoveredItem] = useState<string | null>(null);

  const primaryItems: Array<{
    id: NavView;
    label: string;
    icon: typeof Home;
    badge?: string;
    badgeKind?: "coral" | "glass";
    hasSubmenu?: boolean;
  }> = [
    { id: "overview", label: "Overview", icon: Home },
    { id: "feed", label: "Live Feed", icon: Activity, hasSubmenu: true },
    {
      id: "predict",
      label: "Predictions",
      icon: Target,
      badge: `O${openOver}`,
      badgeKind: "glass",
    },
    {
      id: "chat",
      label: "Fan Chat",
      icon: MessageSquare,
      badge: unreadChat > 0 ? String(unreadChat) : undefined,
      badgeKind: "coral",
    },
  ];

  const aiItems: Array<{
    id: NavView;
    label: string;
    icon: typeof Sparkles;
  }> = [
    { id: "ask", label: "Ask the Match", icon: Sparkles },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
    ...(isAdmin ? [{ id: "admin" as NavView, label: "Admin Studio", icon: Radio }] : []),
  ];

  const feedSubItems: Array<{ id: FeedFilter; label: string }> = [
    { id: "all", label: "All Balls" },
    { id: "highlights", label: "Boundaries & Wickets" },
    { id: "summary", label: "Innings Summary" },
  ];

  const renderNavButton = (
    item: {
      id: NavView;
      label: string;
      icon: typeof Home;
      badge?: string;
      badgeKind?: "coral" | "glass";
      hasSubmenu?: boolean;
    },
    isActive: boolean
  ) => {
    const Icon = item.icon;
    return (
      <div
        key={item.id}
        className="relative"
        onMouseEnter={() => setHoveredItem(item.id)}
        onMouseLeave={() => setHoveredItem(null)}
      >
        {/* Signature luminous thin white left-edge indicator */}
        {isActive && (
          <motion.span
            layoutId="sidebar-edge-indicator"
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="absolute -left-[12px] top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.85)]"
          />
        )}

        <button
          type="button"
          onClick={() => {
            if (item.hasSubmenu && !collapsed && activeView === "feed") {
              setFeedOpen((o) => !o);
            } else {
              if (item.hasSubmenu) setFeedOpen(true);
              onSelectView(item.id);
            }
          }}
          aria-label={collapsed ? item.label : undefined}
          aria-current={isActive ? "page" : undefined}
          className={`group relative flex w-full items-center rounded-2xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-white/70 ${
            collapsed ? "justify-center px-0 py-3" : "justify-between px-3.5 py-2.5"
          } ${
            isActive
              ? "nav-active-white font-semibold"
              : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
          }`}
        >
          <span className="flex items-center gap-3 min-w-0">
            <span className="relative shrink-0">
              <Icon className="h-[18px] w-[18px]" strokeWidth={isActive ? 2.2 : 1.8} />
              {/* Collapsed corner coral badge */}
              {collapsed && item.badge && item.badgeKind === "coral" && (
                <span className="tabular-nums absolute -right-2.5 -top-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow-[0_0_10px_rgba(244,63,94,0.6)]">
                  {item.badge}
                </span>
              )}
            </span>

            {!collapsed && (
              <span className="truncate text-[13.5px] tracking-[-0.01em]">{item.label}</span>
            )}
          </span>

          {!collapsed && (
            <span className="flex items-center gap-1.5 shrink-0">
              {item.badge && item.badgeKind === "coral" && (
                <span className="tabular-nums inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white shadow-[0_2px_10px_rgba(244,63,94,0.5)]">
                  {item.badge}
                </span>
              )}
              {item.badge && item.badgeKind === "glass" && (
                <span
                  className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    isActive
                      ? "bg-zinc-950/15 text-zinc-900"
                      : "bg-white/[0.08] text-zinc-300 border border-white/[0.08]"
                  }`}
                >
                  {item.badge}
                </span>
              )}
              {item.hasSubmenu && (
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    feedOpen ? "rotate-180" : ""
                  } ${isActive ? "text-zinc-700" : "text-zinc-400"}`}
                />
              )}
            </span>
          )}
        </button>

        {/* Collapsed floating white tooltip pill (matches reference frame 4) */}
        <AnimatePresence>
          {collapsed && hoveredItem === item.id && (
            <motion.div
              initial={{ opacity: 0, x: -6, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -6, scale: 0.96 }}
              transition={{ duration: 0.14 }}
              className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
            >
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                    item.badgeKind === "coral"
                      ? "bg-rose-500 text-white"
                      : "bg-zinc-900/10 text-zinc-800"
                  }`}
                >
                  {item.badgeKind === "coral" ? `${item.badge} live` : item.badge}
                </span>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Expandable Accordion Submenu for Live Feed */}
        <AnimatePresence initial={false}>
          {item.hasSubmenu && !collapsed && feedOpen && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="ml-5 mt-1.5 space-y-0.5 border-l border-white/[0.12] pl-3.5">
                {feedSubItems.map((sub) => {
                  const subActive = activeView === "feed" && feedFilter === sub.id;
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => {
                        onSelectFeedFilter(sub.id);
                        onSelectView("feed");
                      }}
                      className={`block w-full rounded-lg px-2 py-1.5 text-left text-xs transition ${
                        subActive
                          ? "bg-white/[0.08] font-semibold text-white"
                          : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                      }`}
                    >
                      {sub.label}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  };

  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 256 }}
      transition={{ type: "spring", stiffness: 260, damping: 28 }}
      className="glass-sidebar relative hidden md:flex md:shrink-0 md:flex-col rounded-[28px] px-3 py-5 h-[calc(100vh-32px)] sticky top-4 select-none z-30"
    >
      {/* Floating Circular White Chevron Toggle on Right Edge */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="absolute -right-3.5 top-7 z-40 flex h-7 w-7 items-center justify-center rounded-full bg-white text-zinc-950 shadow-[0_6px_22px_rgba(255,255,255,0.28)] transition hover:scale-105 active:scale-95 focus-visible:outline-2 focus-visible:outline-white"
      >
        {collapsed ? (
          <ChevronRight className="h-4 w-4" strokeWidth={2.4} />
        ) : (
          <ChevronLeft className="h-4 w-4" strokeWidth={2.4} />
        )}
      </button>

      {/* Logo Mark */}
      <div
        className={`mb-5 flex items-center gap-2.5 ${
          collapsed ? "justify-center px-0" : "px-2"
        }`}
      >
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
          <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_0_14px_rgba(56,189,248,0.55)]">
            <defs>
              <linearGradient id="kb-logo-grad" x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38bdf8" />
                <stop offset="0.55" stopColor="#3b82f6" />
                <stop offset="1" stopColor="#6366f1" />
              </linearGradient>
            </defs>
            <path
              d="M5 26c4-11 9-16 14-10 4 4 4 10 10 10 5 0 7-6 7-11"
              fill="none"
              stroke="url(#kb-logo-grad)"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="31" cy="11" r="2.6" fill="#ffffff" />
          </svg>
        </div>
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.span
              initial={{ opacity: 0, width: 0 }}
              animate={{ opacity: 1, width: "auto" }}
              exit={{ opacity: 0, width: 0 }}
              transition={{ duration: 0.16 }}
              className="overflow-hidden whitespace-nowrap text-[22px] font-bold tracking-tight text-white"
            >
              krikbuzz
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Search / Quick Ask Pill */}
      <button
        type="button"
        onClick={onOpenSearch}
        aria-label="Search or Ask AI (Command+K)"
        className={`mb-6 flex items-center rounded-2xl border border-white/[0.08] bg-white/[0.05] text-zinc-400 transition hover:border-white/[0.16] hover:bg-white/[0.08] hover:text-zinc-200 focus-visible:outline-2 focus-visible:outline-white/60 ${
          collapsed ? "mx-auto h-10 w-10 justify-center" : "w-full justify-between px-3 py-2.5"
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Search className="h-4 w-4 shrink-0" />
          {!collapsed && <span className="truncate text-xs">Search or Ask AI...</span>}
        </span>
        {!collapsed && (
          <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
            ⌘K
          </kbd>
        )}
      </button>

      {/* Navigation Groups */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-5 overflow-visible pr-0.5">
        <div>
          {!collapsed && (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Match Centre
            </p>
          )}
          <div className="space-y-1">
            {primaryItems.map((item) => renderNavButton(item, activeView === item.id))}
          </div>
        </div>

        <div>
          {!collapsed && (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              AI &amp; System
            </p>
          )}
          <div className="space-y-1">
            {aiItems.map((item) => renderNavButton(item, activeView === item.id))}
          </div>
        </div>
      </nav>

      {/* Footer: Match Progress + User Profile */}
      <div className="mt-4 space-y-2.5">
        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div className="glass-card rounded-2xl p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-white">
                  <span>Match Progress</span>
                  <span className="tabular-nums text-[11px] text-zinc-300">{progressPct}%</span>
                </div>
                <p className="mt-0.5 text-[11px] text-zinc-400">
                  Innings {matchInnings} · {progressPct}% complete
                </p>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.12]">
                  <motion.div
                    animate={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
                    transition={{ type: "spring", stiffness: 120, damping: 20 }}
                    className="h-full rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.75)]"
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          type="button"
          onClick={onOpenAuth}
          className={`glass-card flex w-full items-center gap-3 rounded-2xl transition focus-visible:outline-2 focus-visible:outline-white/70 ${
            collapsed ? "justify-center p-2" : "p-2.5"
          }`}
          title={user ? `${user.name} (${user.role})` : "Sign in"}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-zinc-950 shadow-[0_4px_16px_rgba(255,255,255,0.22)]">
            {getInitials(user)}
          </span>
          {!collapsed && (
            <div className="min-w-0 text-left">
              <p className="truncate text-[13px] font-semibold text-white">
                {user ? user.name : "Guest Fan"}
              </p>
              <p className="truncate text-[11px] capitalize text-zinc-400">
                {user ? user.role : "Click to Sign In"}
              </p>
            </div>
          )}
        </button>
      </div>
    </motion.aside>
  );
}
