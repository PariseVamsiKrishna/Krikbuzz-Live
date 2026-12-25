"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import { CountryFlag, resolveCountry } from "@/components/CountryFlag";
import { api, ApiClientError, FORCE_MOCK_MODE } from "@/lib/api";
import {
  CreateLeaguePayload,
  League,
  LeagueDetail,
  LeagueStanding,
  MatchData,
  User,
} from "@/types/krikbuzz";

interface LeaguesViewProps {
  user: User;
  token: string;
  availableMatches: MatchData[];
  onSelectMatch: (matchId: string) => void;
}

const SAMPLE_MOCK_LEAGUES: League[] = [
  {
    id: "wtc-2025-27",
    name: "World Test Championship",
    format: "WTC",
    status: "ACTIVE",
    pointsWin: 12,
    pointsTie: 6,
    pointsDraw: 4,
    pointsNr: 4,
    completedAt: null,
    createdAt: new Date().toISOString(),
    matchCount: 1,
  },
];

const SAMPLE_MOCK_STANDINGS: LeagueStanding[] = [
  { rank: 1, team: "South Africa", matches: 10, won: 7, lost: 3, tied: 0, drawn: 0, nr: 0, points: 84, pct: 70.0 },
  { rank: 2, team: "New Zealand", matches: 10, won: 5, lost: 1, tied: 0, drawn: 4, nr: 0, points: 76, pct: 63.33 },
  { rank: 3, team: "Australia", matches: 15, won: 9, lost: 5, tied: 0, drawn: 1, nr: 0, points: 112, pct: 62.22 },
  { rank: 4, team: "India", matches: 13, won: 5, lost: 4, tied: 0, drawn: 4, nr: 0, points: 76, pct: 48.72 },
  { rank: 5, team: "England", matches: 17, won: 8, lost: 8, tied: 0, drawn: 1, nr: 0, points: 86, pct: 42.16 },
  { rank: 6, team: "Bangladesh", matches: 10, won: 3, lost: 5, tied: 0, drawn: 2, nr: 0, points: 44, pct: 36.67 },
  { rank: 7, team: "West Indies", matches: 14, won: 3, lost: 8, tied: 0, drawn: 3, nr: 0, points: 46, pct: 27.38 },
  { rank: 8, team: "Sri Lanka", matches: 8, won: 1, lost: 3, tied: 0, drawn: 4, nr: 0, points: 13, pct: 13.54 },
  { rank: 9, team: "Pakistan", matches: 11, won: 3, lost: 7, tied: 0, drawn: 1, nr: 0, points: 16, pct: 12.12 },
];

export function LeaguesView({ user, token, availableMatches, onSelectMatch }: LeaguesViewProps) {
  const [leagues, setLeagues] = useState<League[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LeagueDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ ok: boolean; text: string } | null>(null);

  // Country flag modal opened when user clicks any country name
  const [flagTeam, setFlagTeam] = useState<{ team: string; standing?: LeagueStanding } | null>(null);

  // Admin: create league form
  const [showCreate, setShowCreate] = useState(false);
  const [leagueName, setLeagueName] = useState("");
  const [leagueFormat, setLeagueFormat] = useState<"T20" | "ODI" | "WTC">("T20");
  const [creating, setCreating] = useState(false);
  const [assignMatchId, setAssignMatchId] = useState("");

  const isAdmin = user.role === "admin";

  const loadLeagues = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (FORCE_MOCK_MODE) {
      setLeagues(SAMPLE_MOCK_LEAGUES);
      setLoading(false);
      return;
    }
    try {
      const res = await api.getLeagues();
      setLeagues(res.leagues || []);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load leagues");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadDetail = useCallback(async (id: string) => {
    setDetailLoading(true);
    setError(null);
    if (FORCE_MOCK_MODE) {
      const found = SAMPLE_MOCK_LEAGUES.find((l) => l.id === id) || SAMPLE_MOCK_LEAGUES[0];
      setDetail({
        league: found,
        standings: SAMPLE_MOCK_STANDINGS,
        matches: availableMatches.filter((m) => m.id === "sa-vs-pak" || m.leagueId === id),
      });
      setDetailLoading(false);
      return;
    }
    try {
      const res = await api.getLeagueDetail(id);
      setDetail(res);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not load league details");
    } finally {
      setDetailLoading(false);
    }
  }, [availableMatches]);

  useEffect(() => {
    loadLeagues();
  }, [loadLeagues]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  async function handleCreateLeague(e: FormEvent) {
    e.preventDefault();
    if (!leagueName.trim()) return;
    setCreating(true);
    setBanner(null);
    try {
      const payload: CreateLeaguePayload = { name: leagueName.trim(), format: leagueFormat };
      if (FORCE_MOCK_MODE) {
        const mock: League = {
          id: leagueName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name: leagueName.trim(),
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
        setSelectedId(mock.id);
      } else {
        const res = await api.createLeague(payload, token);
        setLeagues((prev) => [res.league, ...prev]);
        setSelectedId(res.league.id);
      }
      setLeagueName("");
      setShowCreate(false);
      setBanner({ ok: true, text: "League created." });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to create league" });
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleStatus() {
    if (!detail) return;
    const next = detail.league.status === "COMPLETED" ? "ACTIVE" : "COMPLETED";
    setBanner(null);
    try {
      if (FORCE_MOCK_MODE) {
        setDetail({
          ...detail,
          league: {
            ...detail.league,
            status: next,
            completedAt: next === "COMPLETED" ? new Date().toISOString() : null,
          },
        });
      } else {
        const res = await api.updateLeagueStatus(detail.league.id, next, token);
        setDetail({ ...detail, league: res.league });
        setLeagues((prev) => prev.map((l) => (l.id === res.league.id ? res.league : l)));
      }
      setBanner({ ok: true, text: `League marked ${next}.` });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to update league" });
    }
  }

  async function handleAssignMatch() {
    if (!detail || !assignMatchId) return;
    setBanner(null);
    try {
      if (!FORCE_MOCK_MODE) {
        await api.updateMatch(assignMatchId, { leagueId: detail.league.id }, token);
      }
      setAssignMatchId("");
      await loadDetail(detail.league.id);
      setBanner({ ok: true, text: "Match added to league." });
    } catch (err) {
      setBanner({ ok: false, text: err instanceof ApiClientError ? err.message : "Failed to add match" });
    }
  }

  const unassignedMatches = availableMatches.filter((m) => !m.leagueId);

  return (
    <div className="space-y-4">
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

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => (selectedId ? loadDetail(selectedId) : loadLeagues())}
            className="rounded-lg border border-amber-400/40 px-3 py-1 font-semibold hover:bg-amber-500/20"
          >
            Retry
          </button>
        </div>
      )}

      {/* DETAIL VIEW: Selected League Standings + Matches */}
      {selectedId ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedId(null);
                setDetail(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-zinc-200 hover:bg-white/[0.1]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Leagues
            </button>

            {isAdmin && detail && (
              <div className="flex flex-wrap items-center gap-2">
                {unassignedMatches.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={assignMatchId}
                      onChange={(e) => setAssignMatchId(e.target.value)}
                      className="rounded-full border border-white/15 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:outline-none"
                    >
                      <option value="">Add match...</option>
                      {unassignedMatches.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.teamA} vs {m.teamB} ({m.id})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!assignMatchId}
                      onClick={handleAssignMatch}
                      className="cta-white rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
                    >
                      Add
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={handleToggleStatus}
                  className="rounded-full border border-white/15 bg-white/[0.05] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/[0.1]"
                >
                  {detail.league.status === "COMPLETED" ? "Reopen League" : "Mark Completed"}
                </button>
              </div>
            )}
          </div>

          {detailLoading && !detail ? (
            <div className="glass-card h-48 rounded-[24px] shimmer-line" />
          ) : detail ? (
            <>
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-[24px] p-5">
                <div>
                  <div className="flex items-center gap-2">
                    <Trophy className="h-4 w-4 text-amber-300" />
                    <h2 className="text-lg font-bold text-white">{detail.league.name}</h2>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    {detail.league.format} · Win {detail.league.pointsWin} · Tie {detail.league.pointsTie} · Draw {detail.league.pointsDraw} · NR {detail.league.pointsNr} · Click any country name to view its flag
                  </p>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                    detail.league.status === "COMPLETED"
                      ? "border-white/15 bg-white/[0.06] text-zinc-300"
                      : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {detail.league.status}
                </span>
              </div>

              {/* Points Table (matches user screenshot columns exactly) */}
              <div className="glass-card overflow-x-auto rounded-[24px] p-4 sm:p-5">
                <h3 className="mb-3 text-sm font-semibold text-white">Points Table</h3>
                {detail.standings.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    Points update automatically as matches in this league finish.
                  </p>
                ) : (
                  <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.1] text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        <th className="pb-2.5 pr-3">Rank</th>
                        <th className="pb-2.5 pr-3">Team</th>
                        <th className="pb-2.5 text-right">Matches</th>
                        <th className="pb-2.5 text-right">Won</th>
                        <th className="pb-2.5 text-right">Lost</th>
                        <th className="pb-2.5 text-right">Tied</th>
                        <th className="pb-2.5 text-right">Drawn</th>
                        <th className="pb-2.5 text-right">NR</th>
                        <th className="pb-2.5 text-right">Points</th>
                        <th className="pb-2.5 text-right">PCT</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] tabular-nums">
                      {detail.standings.map((row) => (
                        <tr key={row.team} className="transition hover:bg-white/[0.03]">
                          <td className="py-3 pr-3 font-semibold text-zinc-300">{row.rank}</td>
                          <td className="py-3 pr-3">
                            <button
                              type="button"
                              onClick={() => setFlagTeam({ team: row.team, standing: row })}
                              className="inline-flex items-center gap-2.5 font-semibold text-white underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-white/70"
                            >
                              <CountryFlag team={row.team} className="h-4 w-6" />
                              <span>{row.team}</span>
                            </button>
                          </td>
                          <td className="py-3 text-right text-zinc-200">{row.matches}</td>
                          <td className="py-3 text-right text-emerald-300">{row.won}</td>
                          <td className="py-3 text-right text-rose-300">{row.lost}</td>
                          <td className="py-3 text-right text-zinc-300">{row.tied}</td>
                          <td className="py-3 text-right text-zinc-300">{row.drawn}</td>
                          <td className="py-3 text-right text-zinc-300">{row.nr}</td>
                          <td className="py-3 text-right font-bold text-white">{row.points}</td>
                          <td className="py-3 text-right font-semibold text-zinc-200">
                            {row.pct.toFixed(3)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Matches in this League */}
              <div className="space-y-2.5">
                <h3 className="px-1 text-xs font-semibold uppercase tracking-widest text-zinc-500">
                  Matches in League ({detail.matches.length})
                </h3>
                {detail.matches.length === 0 ? (
                  <div className="glass-card rounded-2xl p-6 text-center text-xs text-zinc-500">
                    No matches assigned to this league yet.
                  </div>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {detail.matches.map((m) => (
                      <div key={m.id} className="glass-card rounded-[22px] p-4">
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              m.status === "LIVE"
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                : m.status === "UPCOMING"
                                ? "border-amber-500/35 bg-amber-500/15 text-amber-300"
                                : "border-white/15 bg-white/[0.06] text-zinc-300"
                            }`}
                          >
                            {m.status}
                          </span>
                          <span className="tabular-nums text-[10px] text-zinc-500">
                            T{m.oversPerInnings ?? 5}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-white">
                          <button
                            type="button"
                            onClick={() => setFlagTeam({ team: m.teamA })}
                            className="inline-flex items-center gap-1.5 hover:underline"
                          >
                            <CountryFlag team={m.teamA} className="h-3.5 w-5" />
                            {m.teamA}
                          </button>
                          <span className="font-normal text-zinc-500">vs</span>
                          <button
                            type="button"
                            onClick={() => setFlagTeam({ team: m.teamB })}
                            className="inline-flex items-center gap-1.5 hover:underline"
                          >
                            <CountryFlag team={m.teamB} className="h-3.5 w-5" />
                            {m.teamB}
                          </button>
                        </div>
                        <p className="tabular-nums mt-1.5 text-xs text-zinc-400">
                          {m.scorecard.runs}/{m.scorecard.wickets} ({m.scorecard.overs} ov)
                        </p>
                        {m.result && (
                          <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {m.result}
                          </p>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectMatch(m.id)}
                          className="mt-3 flex w-full items-center justify-between border-t border-white/[0.06] pt-2.5 text-xs font-semibold text-zinc-300 hover:text-white"
                        >
                          <span>Open Match</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      ) : (
        /* LEAGUES LIST VIEW */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-zinc-400">
              Active leagues and leagues completed within the last year.
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowCreate((s) => !s)}
                className="cta-white inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                New League
              </button>
            )}
          </div>

          {showCreate && isAdmin && (
            <form onSubmit={handleCreateLeague} className="glass-card flex flex-wrap items-end gap-3 rounded-[22px] p-4">
              <div className="flex-1 min-w-[200px]">
                <label className="mb-1 block text-xs text-zinc-400">League Name</label>
                <input
                  required
                  value={leagueName}
                  onChange={(e) => setLeagueName(e.target.value)}
                  placeholder="e.g. ICC World Test Championship"
                  className="w-full rounded-xl border border-white/12 bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-zinc-400">Points Format</label>
                <select
                  value={leagueFormat}
                  onChange={(e) => setLeagueFormat(e.target.value as "T20" | "ODI" | "WTC")}
                  className="rounded-xl border border-white/12 bg-zinc-900 px-3 py-2 text-sm text-white focus:outline-none"
                >
                  <option value="T20">T20 (W2 / T1 / NR1 / D0)</option>
                  <option value="ODI">ODI (W2 / T1 / NR1 / D0)</option>
                  <option value="WTC">WTC (W12 / T6 / D4 / NR4)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={creating}
                className="cta-white rounded-xl px-5 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {creating ? "Creating..." : "Create"}
              </button>
            </form>
          )}

          {loading ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {[1, 2].map((i) => (
                <div key={i} className="glass-card h-28 rounded-[24px] shimmer-line" />
              ))}
            </div>
          ) : leagues.length === 0 ? (
            <div className="glass-card rounded-[24px] p-10 text-center text-sm text-zinc-400">
              No leagues yet.{isAdmin ? " Click New League to create one." : ""}
            </div>
          ) : (
            <div className="grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {leagues.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setSelectedId(l.id)}
                  className="glass-card group flex flex-col rounded-[24px] p-5 text-left transition hover:border-white/25 hover:bg-white/[0.07]"
                >
                  <div className="mb-3 flex w-full items-center justify-between gap-2">
                    <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                      {l.format}
                    </span>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        l.status === "COMPLETED"
                          ? "border-white/15 bg-white/[0.06] text-zinc-400"
                          : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white">{l.name}</h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    {l.matchCount} {l.matchCount === 1 ? "match" : "matches"} · Win {l.pointsWin} pts
                  </p>
                  <div className="mt-4 flex w-full items-center justify-between border-t border-white/[0.06] pt-3 text-xs font-semibold text-zinc-300 group-hover:text-white">
                    <span>View Points Table &amp; Matches</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Country Flag Modal (displayed when user clicks any country name) */}
      <AnimatePresence>
        {flagTeam && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setFlagTeam(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
            role="dialog"
            aria-modal="true"
            aria-label={`${flagTeam.team} flag`}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-shell w-full max-w-xs rounded-[28px] p-5 text-center"
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
                  {resolveCountry(flagTeam.team)?.code || "TEAM"}
                </span>
                <button
                  type="button"
                  onClick={() => setFlagTeam(null)}
                  aria-label="Close flag"
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mx-auto mb-4 flex justify-center">
                <CountryFlag team={flagTeam.team} className="h-28 w-44 rounded-xl border-white/20 shadow-xl" />
              </div>
              <h4 className="text-lg font-bold text-white">
                {resolveCountry(flagTeam.team)?.name || flagTeam.team}
              </h4>
              {flagTeam.standing && (
                <p className="tabular-nums mt-1.5 text-xs text-zinc-300">
                  Rank #{flagTeam.standing.rank} · {flagTeam.standing.won}W {flagTeam.standing.lost}L ·{" "}
                  <strong>{flagTeam.standing.points} pts</strong> ({flagTeam.standing.pct.toFixed(3)}%)
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
