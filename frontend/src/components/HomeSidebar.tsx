"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Radio,
  Trophy,
} from "lucide-react";
import { MatchCategory, User } from "@/types/krikbuzz";

export type HomeTab = MatchCategory | "leagues";

interface HomeSidebarProps {
  activeTab: HomeTab;
  onSelectTab: (tab: HomeTab) => void;
  counts?: Record<MatchCategory, number>;
  collapsed: boolean;
  onToggleCollapse: () => void;
  user: User;
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
}

function getInitials(user: User): string {
  const parts = (user.name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "VK";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function HomeSidebar({
  activeTab,
  onSelectTab,
  counts,
  collapsed,
  onToggleCollapse,
  user,
  onOpenAuth,
  onOpenAdmin,
}: HomeSidebarProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  const navItems: Array<{
    id: HomeTab;
    label: string;
    icon: typeof Radio;
    count?: number;
  }> = [
    { id: "live", label: "Live", icon: Radio, count: counts?.live },
    { id: "upcoming", label: "Upcoming", icon: CalendarClock, count: counts?.upcoming },
    { id: "completed", label: "Completed", icon: CheckCircle2, count: counts?.completed },
    { id: "leagues", label: "Leagues", icon: Trophy },
  ];

  const isAdmin = user.role === "admin";

  const renderItem = (
    id: string,
    label: string,
    Icon: typeof Radio,
    isActive: boolean,
    onClick: () => void,
    count?: number
  ) => (
    <div
      key={id}
      className="relative"
      onMouseEnter={() => setHovered(id)}
      onMouseLeave={() => setHovered(null)}
      onFocus={() => setHovered(id)}
      onBlur={() => setHovered(null)}
    >
      {isActive && (
        <motion.span
          layoutId="home-sidebar-edge"
          transition={{ type: "spring", stiffness: 320, damping: 30 }}
          className="absolute -left-[12px] top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.85)]"
        />
      )}

      <button
        type="button"
        onClick={onClick}
        aria-label={collapsed ? label : undefined}
        aria-current={isActive ? "page" : undefined}
        className={`flex w-full items-center rounded-2xl transition-all duration-200 focus-visible:outline-2 focus-visible:outline-white/70 ${
          collapsed ? "justify-center px-0 py-3" : "justify-between px-3.5 py-2.5"
        } ${
          isActive
            ? "nav-active-white font-semibold"
            : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
        }`}
      >
        <span className="flex min-w-0 items-center gap-3">
          <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={isActive ? 2.2 : 1.8} />
          {!collapsed && <span className="truncate text-[13.5px] tracking-[-0.01em]">{label}</span>}
        </span>
        {!collapsed && typeof count === "number" && (
          <span
            className={`tabular-nums rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              isActive
                ? "bg-zinc-950/15 text-zinc-900"
                : "border border-white/[0.08] bg-white/[0.08] text-zinc-300"
            }`}
          >
            {count}
          </span>
        )}
      </button>

      <AnimatePresence>
        {collapsed && hovered === id && (
          <motion.div
            initial={{ opacity: 0, x: -6, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: -6, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            className="pointer-events-none absolute left-[calc(100%+14px)] top-1/2 z-50 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-zinc-950 shadow-[0_12px_32px_rgba(0,0,0,0.55)]"
          >
            <span>{label}</span>
            {typeof count === "number" && (
              <span className="tabular-nums rounded-full bg-zinc-900/10 px-1.5 py-0.5 text-[10px] font-bold text-zinc-800">
                {count}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <motion.aside
      animate={{ width: collapsed ? 76 : 256 }}
      transition={{ type: "spring", stiffness: 260, damping: 28 }}
      className="glass-sidebar sticky top-4 z-30 hidden h-[calc(100vh-32px)] select-none rounded-[28px] px-3 py-5 md:flex md:shrink-0 md:flex-col"
    >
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

      {/* Logo */}
      <div className={`mb-6 flex items-center gap-2.5 ${collapsed ? "justify-center px-0" : "px-2"}`}>
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
          <svg viewBox="0 0 40 40" className="h-9 w-9 drop-shadow-[0_0_14px_rgba(56,189,248,0.55)]">
            <defs>
              <linearGradient id="kb-home-grad" x1="4" y1="6" x2="36" y2="34" gradientUnits="userSpaceOnUse">
                <stop stopColor="#38bdf8" />
                <stop offset="0.55" stopColor="#3b82f6" />
                <stop offset="1" stopColor="#6366f1" />
              </linearGradient>
            </defs>
            <path
              d="M5 26c4-11 9-16 14-10 4 4 4 10 10 10 5 0 7-6 7-11"
              fill="none"
              stroke="url(#kb-home-grad)"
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

      {/* Navigation */}
      <nav aria-label="Dashboard navigation" className="flex-1 space-y-5 overflow-visible pr-0.5">
        <div>
          {!collapsed && (
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
              Dashboard
            </p>
          )}
          <div className="space-y-1">
            {navItems.map((item) =>
              renderItem(item.id, item.label, item.icon, activeTab === item.id, () => onSelectTab(item.id), item.count)
            )}
          </div>
        </div>

        {isAdmin && (
          <div>
            {!collapsed && (
              <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-zinc-500">
                System
              </p>
            )}
            <div className="space-y-1">
              {renderItem("admin", "Admin Studio", Radio, false, onOpenAdmin)}
            </div>
          </div>
        )}
      </nav>

      {/* Profile Card */}
      <div className="mt-4">
        <button
          type="button"
          onClick={onOpenAuth}
          className={`glass-card flex w-full items-center gap-3 rounded-2xl transition focus-visible:outline-2 focus-visible:outline-white/70 ${
            collapsed ? "justify-center p-2" : "p-2.5"
          }`}
          title={`${user.name} (${user.role})`}
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-xs font-bold text-zinc-950 shadow-[0_4px_16px_rgba(255,255,255,0.22)]">
            {getInitials(user)}
          </span>
          {!collapsed && (
            <div className="min-w-0 text-left">
              <p className="truncate text-[13px] font-semibold text-white">{user.name}</p>
              <p className="truncate text-[11px] capitalize text-zinc-400">{user.role}</p>
            </div>
          )}
        </button>
      </div>
    </motion.aside>
  );
}
