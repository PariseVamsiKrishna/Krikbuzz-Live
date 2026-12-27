export interface User {
  id: string;
  email: string;
  name: string;
  role: "fan" | "admin";
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface BatterStat {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  wicketType: string | null;
}

export interface BowlerStat {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
}

export interface Scorecard {
  innings: number;
  battingTeam?: string;
  bowlingTeam?: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  target?: number | null;
  currentOver?: number;
  batters?: BatterStat[];
  bowlers?: BowlerStat[];
}

export interface BallScorecardSnapshot {
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
}

export interface Ball {
  seq: number;
  matchId: string;
  innings: number;
  over: number;
  ballInOver: number;
  isLegal: boolean;
  runsBatter: number;
  runsExtras: number;
  totalRuns: number;
  extraType: string;
  isWicket: boolean;
  wicketType: string | null;
  batterName: string;
  nonStriker?: string | null;
  playerOut?: string | null;
  bowlerName: string;
  aiCommentary: string | null;
  scorecard: BallScorecardSnapshot;
  createdAt: string;
}

export interface InningsSummary {
  innings: number;
  highlights: string[];
  createdAt?: string;
}

export type PlayerRole = "BATTER" | "BOWLER" | "ALL_ROUNDER" | "WICKET_KEEPER";

export interface MatchData {
  id: string;
  teamA: string;
  teamB: string;
  status: string;
  currentInnings: number;
  currentOver: number;
  lastSeq: number;
  oversPerInnings?: number;
  battingTeam?: string;
  bowlingTeam?: string;
  mode?: "MANUAL" | "SIMULATED";
  simulatorPaused?: boolean;
  teamASquad?: string[];
  teamBSquad?: string[];
  teamARoles?: Record<string, PlayerRole>;
  teamBRoles?: Record<string, PlayerRole>;
  scheduledAt?: string | null;
  tossInfo?: string | null;
  venue?: string | null;
  result?: string | null;
  leagueId?: string | null;
  resultType?: "WIN" | "TIE" | "DRAW" | "NR" | string | null;
  scorecard: Scorecard;
  inningsSummaries: InningsSummary[];
}

export interface CreateMatchPayload {
  id?: string;
  teamA: string;
  teamB: string;
  battingFirst: string;
  oversPerInnings: number;
  venue?: string;
  tossInfo?: string;
  mode: "MANUAL" | "SIMULATED";
  status?: "LIVE" | "UPCOMING";
  teamASquad?: string[];
  teamBSquad?: string[];
  teamARoles?: Record<string, PlayerRole>;
  teamBRoles?: Record<string, PlayerRole>;
  scheduledAt?: string;
  leagueId?: string;
}

export interface UpdateMatchPayload {
  status?: "LIVE" | "UPCOMING" | "COMPLETED";
  simulatorPaused?: boolean;
  tossInfo?: string;
  venue?: string;
  mode?: "MANUAL" | "SIMULATED";
  battingFirst?: string;
  leagueId?: string;
  resultType?: "WIN" | "TIE" | "DRAW" | "NR";
}

export interface SimulateBallPayload {
  runsBatter?: number;
  runsExtras?: number;
  extraType?: string;
  isWicket?: boolean;
  wicketType?: string | null;
  batterName?: string;
  nonStriker?: string;
  playerOut?: string | null;
  bowlerName?: string;
  commentary?: string;
  generateAiCommentary?: boolean;
}

export interface Prediction {
  id: number;
  matchId: string;
  innings: number;
  over: number;
  bucket: "0-5" | "6-10" | "11+";
  pointsAwarded: number;
  scored: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  correctPredictions: number;
  totalPredictions: number;
}

export interface ChatMessage {
  id: number;
  matchId: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export type MatchCategory = "live" | "upcoming" | "completed";

export interface CategoryMatchesPage {
  category: MatchCategory;
  matches: MatchData[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
  counts: Record<MatchCategory, number>;
}

export type ConnectionState = "live" | "mock" | "reconnecting" | "offline";

export interface MatchContextPayload {
  matchId: string;
  teamA: string;
  teamB: string;
  status: string;
  venue: string | null;
  tossInfo: string | null;
  oversPerInnings: number;
  innings: number;
  battingTeam: string;
  bowlingTeam: string;
  score: {
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    target: number | null;
  };
  teamASquad: string[];
  teamBSquad: string[];
  batters: BatterStat[];
  bowlers: BowlerStat[];
  recentBalls: Array<{
    seq: number;
    over: number;
    ballInOver: number;
    batter: string;
    bowler: string;
    runsBatter: number;
    runsExtra: number;
    extraType: string;
    isWicket: boolean;
    commentary: string | null;
  }>;
}

export type NavView = "home" | "live" | "scorecard" | "stats" | "highlights" | "team" | "chat" | "leaderboard" | "ask" | "admin";

export function isViewAllowedForMatchStatus(view: NavView, status?: string | null): boolean {
  if (view === "home" || view === "admin" || view === "team" || view === "ask") return true;
  const st = (status || "").toUpperCase();
  if (st === "COMPLETED") return view !== "chat";
  return st === "LIVE";
}

export function defaultViewForMatchStatus(status?: string | null): NavView {
  return (status || "").toUpperCase() === "UPCOMING" ? "team" : "live";
}

export type FeedFilter = "all" | "highlights";

export interface OverStat {
  over: number;
  runs: number;
  wickets: number;
  balls: number;
}

export interface MatchHighlight {
  id: number | null;
  innings: number;
  seq: number;
  over: number;
  ballInOver: number;
  type: "FOUR" | "SIX" | "HALF_CENTURY" | "CENTURY" | "WICKET" | "CATCH_OUT" | string;
  batterName: string;
  bowlerName: string | null;
  wicketType: string | null;
  runs: number;
  description: string;
  createdAt: string;
}

export interface OverSummary {
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
}

export interface InningsFullStats {
  scorecard: Scorecard;
  extras: number;
  fours: number;
  sixes: number;
  dotBalls?: number;
  overSummaries: OverSummary[];
  highlights: MatchHighlight[];
}

export interface MatchFullStats {
  matchId: string;
  teamA: string;
  teamB: string;
  status: string;
  venue: string | null;
  tossInfo: string | null;
  oversPerInnings: number;
  currentInnings: number;
  matchCycle: number;
  result: string | null;
  innings: InningsFullStats[];
  highlights: MatchHighlight[];
  highlightsByCategory: {
    centuries: MatchHighlight[];
    halfCenturies: MatchHighlight[];
    wickets: MatchHighlight[];
    catchOuts: MatchHighlight[];
    boundaries: MatchHighlight[];
  };
}

export interface League {
  id: string;
  name: string;
  format: "T20" | "ODI" | "WTC" | "CUSTOM" | string;
  status: "ACTIVE" | "COMPLETED" | string;
  pointsWin: number;
  pointsTie: number;
  pointsDraw: number;
  pointsNr: number;
  completedAt: string | null;
  createdAt: string;
  matchCount: number;
}

export interface LeagueStanding {
  rank: number;
  team: string;
  matches: number;
  won: number;
  lost: number;
  tied: number;
  drawn: number;
  nr: number;
  points: number;
  pct: number;
}

export interface LeagueDetail {
  league: League;
  standings: LeagueStanding[];
  matches: MatchData[];
}

export interface CreateLeaguePayload {
  id?: string;
  name: string;
  format: "T20" | "ODI" | "WTC" | "CUSTOM";
  pointsWin?: number;
  pointsTie?: number;
  pointsDraw?: number;
  pointsNr?: number;
}
