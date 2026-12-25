"use client";

import { Activity, BarChart3, ClipboardList, Home, MessageSquare, Radio, Sparkles } from "lucide-react";
import { NavView } from "@/types/krikbuzz";

interface MobileNavProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  isAdmin?: boolean;
}

const BASE_ITEMS: Array<{ id: NavView; label: string; icon: typeof Home }> = [
  { id: "home", label: "Home", icon: Home },
  { id: "live", label: "Live", icon: Activity },
  { id: "scorecard", label: "Score", icon: ClipboardList },
  { id: "stats", label: "Stats", icon: BarChart3 },
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "ask", label: "Ask AI", icon: Sparkles },
];

export function MobileNav({ activeView, onSelectView, isAdmin = false }: MobileNavProps) {
  const items = isAdmin
    ? [...BASE_ITEMS, { id: "admin" as NavView, label: "Admin", icon: Radio }]
    : BASE_ITEMS;
  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-3 left-3 right-3 z-40 flex items-center justify-around rounded-2xl border border-white/15 bg-zinc-950/80 px-1.5 py-1.5 backdrop-blur-2xl shadow-[0_16px_40px_rgba(0,0,0,0.75)] md:hidden"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeView === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectView(item.id)}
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
    </nav>
  );
}
