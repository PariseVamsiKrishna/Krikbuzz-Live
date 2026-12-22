"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { MatchData } from "@/types/krikbuzz";

interface MatchSwitcherProps {
  matches: MatchData[];
  selectedMatchId: string;
  onSelect: (matchId: string) => void;
}

function statusDot(status: string) {
  const s = status.toUpperCase();
  if (s === "LIVE") return "bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.9)]";
  if (s === "UPCOMING") return "bg-amber-400";
  return "bg-zinc-500";
}

export function MatchSwitcher({ matches, selectedMatchId, onSelect }: MatchSwitcherProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const current = matches.find((m) => m.id === selectedMatchId) || matches[0];
  if (!current) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-white backdrop-blur-xl transition hover:border-white/25 hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-white/70"
      >
        <span className={`h-2 w-2 rounded-full ${statusDot(current.status)}`} />
        <span className="max-w-[140px] truncate">
          {current.teamA} vs {current.teamB}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 text-zinc-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.97 }}
            transition={{ duration: 0.14 }}
            role="listbox"
            className="glass-shell absolute right-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden rounded-2xl p-1.5"
          >
            <p className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-500">
              Switch Match ({matches.length})
            </p>
            <div className="max-h-72 space-y-0.5 overflow-y-auto">
              {matches.map((m) => {
                const selected = m.id === selectedMatchId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelect(m.id);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                      selected
                        ? "bg-white text-zinc-950"
                        : "text-zinc-200 hover:bg-white/[0.07]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${statusDot(m.status)}`} />
                        <span className="truncate text-xs font-semibold">
                          {m.teamA} vs {m.teamB}
                        </span>
                      </div>
                      <p
                        className={`tabular-nums mt-0.5 pl-4 text-[10px] ${
                          selected ? "text-zinc-600" : "text-zinc-500"
                        }`}
                      >
                        {m.status} · {m.scorecard.runs}/{m.scorecard.wickets} ({m.scorecard.overs})
                        {m.mode === "MANUAL" ? " · Manual" : ""}
                      </p>
                    </div>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-zinc-950" />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
