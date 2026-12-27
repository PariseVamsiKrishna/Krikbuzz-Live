"use client";

import { MapPin, Shield, Users } from "lucide-react";
import { MatchData, PlayerRole, Scorecard } from "@/types/krikbuzz";

interface TeamViewProps {
  match: MatchData | null;
  scorecard: Scorecard | null;
}

const ROLE_META: Record<PlayerRole, { label: string; group: string; short: string; cls: string }> = {
  BATTER: {
    label: "Batter",
    group: "Batters",
    short: "BAT",
    cls: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  WICKET_KEEPER: {
    label: "Wicket-Keeper",
    group: "Wicket-Keepers",
    short: "WK",
    cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  ALL_ROUNDER: {
    label: "All-Rounder",
    group: "All-Rounders",
    short: "AR",
    cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  BOWLER: {
    label: "Bowler",
    group: "Bowlers",
    short: "BWL",
    cls: "bg-violet-500/15 text-violet-300 border-violet-500/30",
  },
};

const ROLE_ORDER: PlayerRole[] = ["BATTER", "WICKET_KEEPER", "ALL_ROUNDER", "BOWLER"];

function SquadCard({
  teamName,
  players,
  roles,
  roleLabel,
  isFallback,
}: {
  teamName: string;
  players: string[];
  roles?: Record<string, PlayerRole>;
  roleLabel: string;
  isFallback: boolean;
}) {
  const hasAnyRoles = players.some((name) => Boolean(roles?.[name]));

  const groups = ROLE_ORDER.map((r) => ({
    role: r,
    meta: ROLE_META[r],
    members: players.filter((name) => roles?.[name] === r),
  })).filter((g) => g.members.length > 0);

  const unassigned = players.filter((name) => !roles?.[name]);

  return (
    <div className="glass-card rounded-[24px] p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-[0_4px_14px_rgba(255,255,255,0.2)]">
            <Shield className="h-4 w-4" strokeWidth={2.2} />
          </span>
          <div>
            <h3 className="text-base font-bold text-white">{teamName}</h3>
            <p className="text-[11px] text-zinc-400">
              {roleLabel} · {players.length} {players.length === 1 ? "player" : "players"}
              {isFallback ? " (from live play)" : ""}
            </p>
          </div>
        </div>
      </div>

      {players.length === 0 ? (
        <p className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-4 py-6 text-center text-xs text-zinc-500">
          Squad list has not been published yet.
        </p>
      ) : hasAnyRoles ? (
        <div className="space-y-4">
          {groups.map((g) => (
            <div key={g.role}>
              <div className="mb-2 flex items-center gap-2">
                <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${g.meta.cls}`}>
                  {g.meta.group}
                </span>
                <span className="tabular-nums text-[10px] text-zinc-500">{g.members.length}</span>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2">
                {g.members.map((name, idx) => (
                  <li
                    key={`${name}-${idx}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-100"
                  >
                    <span className="truncate">{name}</span>
                    <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold ${g.meta.cls}`}>
                      {g.meta.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {unassigned.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Other Squad Members ({unassigned.length})
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {unassigned.map((name, idx) => (
                  <li
                    key={`${name}-${idx}`}
                    className="rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-200"
                  >
                    <span className="truncate">{name}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {players.map((name, idx) => (
            <li
              key={`${name}-${idx}`}
              className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-100"
            >
              <span className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[10px] font-bold text-zinc-300">
                {idx + 1}
              </span>
              <span className="truncate">{name}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TeamView({ match, scorecard }: TeamViewProps) {
  if (!match) {
    return (
      <div className="glass-card rounded-[24px] p-8 text-center text-xs text-zinc-500">
        Select a match to view team squads.
      </div>
    );
  }

  const battingTeam = scorecard?.battingTeam || match.battingTeam || match.teamA;
  const teamAIsBatting = battingTeam.toLowerCase() === match.teamA.toLowerCase();

  const recordedBatters = (scorecard?.batters || []).map((b) => b.name);
  const recordedBowlers = (scorecard?.bowlers || []).map((b) => b.name);

  const hasSquadA = (match.teamASquad?.length ?? 0) > 0;
  const hasSquadB = (match.teamBSquad?.length ?? 0) > 0;

  const squadA = hasSquadA
    ? match.teamASquad!
    : teamAIsBatting
    ? recordedBatters
    : recordedBowlers;
  const squadB = hasSquadB
    ? match.teamBSquad!
    : teamAIsBatting
    ? recordedBowlers
    : recordedBatters;

  return (
    <div className="space-y-4">
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-5 py-4">
        <div className="flex items-center gap-2.5">
          <Users className="h-4 w-4 text-white" />
          <div>
            <h2 className="text-sm font-semibold text-white">
              {match.teamA} vs {match.teamB} · Squads
            </h2>
            <p className="text-[11px] text-zinc-400">
              {match.tossInfo || `Format: T${match.oversPerInnings ?? 5} · Status: ${match.status}`}
            </p>
          </div>
        </div>
        {match.venue && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-300">
            <MapPin className="h-3 w-3 text-zinc-400" />
            {match.venue}
          </span>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <SquadCard
          teamName={match.teamA}
          players={squadA}
          roles={match.teamARoles}
          roleLabel={match.status === "UPCOMING" ? "Squad" : teamAIsBatting ? "Batting" : "Bowling"}
          isFallback={!hasSquadA && squadA.length > 0}
        />
        <SquadCard
          teamName={match.teamB}
          players={squadB}
          roles={match.teamBRoles}
          roleLabel={match.status === "UPCOMING" ? "Squad" : teamAIsBatting ? "Bowling" : "Batting"}
          isFallback={!hasSquadB && squadB.length > 0}
        />
      </div>
    </div>
  );
}
