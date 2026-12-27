"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Award,
  BarChart3,
  ClipboardList,
  Home,
  MessageSquare,
  MoreHorizontal,
  Radio,
  Search,
  Sparkles,
  Trophy,
  Users,
  X,
} from "lucide-react";
import { isViewAllowedForMatchStatus, NavView } from "@/types/krikbuzz";

interface MobileNavProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  onOpenSearch?: () => void;
  isAdmin?: boolean;
  matchStatus?: string | null;
}

const PRIMARY_ITEMS: Array<{ id: NavView; label: string; icon: typeof Home }> = [
  { id: "home", label: "Home", icon: Home },
  { id: "live", label: "Live", icon: Activity },
  { id: "scorecard", label: "Score", icon: ClipboardList },
  { id: "stats", label: "Stats", icon: BarChart3 },
  { id: "chat", label: "Chat", icon: MessageSquare },
];

export function MobileNav({
  activeView,
  onSelectView,
  onOpenSearch,
  isAdmin = false,
  matchStatus = null,
}: MobileNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  const allMoreItems: Array<{ id: NavView; label: string; icon: typeof Home }> = [
    { id: "highlights", label: "Highlights", icon: Award },
    { id: "leaderboard", label: "Leaderboard", icon: Trophy },
    { id: "team", label: "Team", icon: Users },
    { id: "ask", label: "Ask AI", icon: Sparkles },
    ...(isAdmin ? [{ id: "admin" as NavView, label: "Admin Studio", icon: Radio }] : []),
  ];

  const allowedPrimary = PRIMARY_ITEMS.filter((item) =>
    isViewAllowedForMatchStatus(item.id, matchStatus)
  );
  const allowedMore = allMoreItems.filter((item) =>
    isViewAllowedForMatchStatus(item.id, matchStatus)
  );
  const combined = [...allowedPrimary, ...allowedMore];
  const inlineOnly = combined.length <= 5;
  const primaryItems = inlineOnly ? combined : allowedPrimary;
  const moreItems = inlineOnly ? [] : allowedMore;

  const moreActive = moreItems.some((item) => item.id === activeView);

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-3 left-3 right-3 z-40 flex items-center justify-around rounded-2xl border border-white/15 bg-zinc-950/80 px-1.5 py-1.5 backdrop-blur-2xl shadow-[0_16px_40px_rgba(0,0,0,0.75)] md:hidden"
      >
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onSelectView(item.id);
              }}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition ${
                active ? "bg-white text-zinc-950 shadow-[0_4px_16px_rgba(255,255,255,0.22)]" : "text-zinc-400"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={active ? 2.3 : 1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
        {moreItems.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen((o) => !o)}
            aria-expanded={moreOpen}
            aria-label="More views"
            className={`relative flex flex-1 flex-col items-center gap-0.5 rounded-xl py-2 text-[10px] font-semibold transition ${
              moreActive || moreOpen
                ? "bg-white text-zinc-950 shadow-[0_4px_16px_rgba(255,255,255,0.22)]"
                : "text-zinc-400"
            }`}
          >
            <MoreHorizontal className="h-4 w-4" strokeWidth={moreActive || moreOpen ? 2.3 : 1.8} />
            <span>More</span>
          </button>
        )}
      </nav>

      <AnimatePresence>
        {moreOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMoreOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 pb-24 backdrop-blur-sm md:hidden"
            role="dialog"
            aria-modal="true"
            aria-label="More navigation views"
          >
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 16 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-shell w-full max-w-md rounded-3xl p-4"
            >
              <div className="mb-3 flex items-center justify-between px-1">
                <span className="text-xs font-semibold uppercase tracking-widest text-zinc-400">
                  More Views
                </span>
                <button
                  type="button"
                  onClick={() => setMoreOpen(false)}
                  aria-label="Close menu"
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {moreItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setMoreOpen(false);
                        onSelectView(item.id);
                      }}
                      className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-xs font-semibold transition ${
                        active
                          ? "cta-white border-transparent"
                          : "border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08]"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                {onOpenSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen(false);
                      onOpenSearch();
                    }}
                    className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-3 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.08]"
                  >
                    <Search className="h-4 w-4 shrink-0" />
                    <span>Search</span>
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
