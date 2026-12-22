"use client";

import { MapPin, Shield, Users } from "lucide-react";
import { MatchData, Scorecard } from "@/types/krikbuzz";

interface TeamViewProps {
  match: MatchData | null;
  scorecard: Scorecard | null;
}

function SquadCard({
  teamName,
  players,
  roleLabel,
  isFallback,
}: {
  teamName: string;
  players: string[];
  roleLabel: string;
  isFallback: boolean;
}) {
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
          roleLabel={teamAIsBatting ? "Batting" : "Bowling"}
          isFallback={!hasSquadA && squadA.length > 0}
        />
        <SquadCard
          teamName={match.teamB}
          players={squadB}
          roleLabel={teamAIsBatting ? "Bowling" : "Batting"}
          isFallback={!hasSquadB && squadB.length > 0}
        />
      </div>
    </div>
  );
}
