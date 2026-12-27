import {
  AuthResponse,
  Ball,
  ChatMessage,
  CreateLeaguePayload,
  CreateMatchPayload,
  CategoryMatchesPage,
  League,
  LeagueDetail,
  LeaderboardEntry,
  MatchCategory,
  MatchContextPayload,
  MatchData,
  MatchFullStats,
  Prediction,
  Scorecard,
  SimulateBallPayload,
  UpdateMatchPayload,
} from "@/types/krikbuzz";

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") || "";

export const WS_BASE =
  process.env.NEXT_PUBLIC_WS_URL?.replace(/\/$/, "") ||
  (API_BASE ? API_BASE.replace(/^http/, "ws") : "");

export const FORCE_MOCK_MODE =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" || !API_BASE;

export class ApiClientError extends Error {
  status: number;
  reason?: string;
  retryAfterSeconds?: number;
  constructor(status: number, message: string, reason?: string, retryAfterSeconds?: number) {
    super(message);
    this.status = status;
    this.reason = reason;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  timeoutMs = 7000
): Promise<T> {
  if (!API_BASE) {
    throw new ApiClientError(0, "Backend URL not configured");
  }
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      cache: "no-store",
      signal: controller.signal,
    });

    if (!res.ok) {
      let message = `Request failed (${res.status})`;
      let reason: string | undefined;
      let retryAfterSeconds: number | undefined;
      try {
        const data = await res.json();
        message = data.message || data.error || message;
        reason = data.reason;
        if (typeof data.retryAfterSeconds === "number") {
          retryAfterSeconds = data.retryAfterSeconds;
        }
      } catch {
        // ignore JSON parse failure
      }
      if (retryAfterSeconds === undefined) {
        const hdr = res.headers.get("Retry-After");
        if (hdr && /^\d+$/.test(hdr)) retryAfterSeconds = Number(hdr);
      }
      if (res.status === 401 && token && !path.startsWith("/api/auth/") && typeof window !== "undefined") {
        window.dispatchEvent(new Event("krikbuzz:unauthorized"));
      }
      throw new ApiClientError(res.status, message, reason, retryAfterSeconds);
    }
    return res.json();
  } catch (err) {
    if (err instanceof ApiClientError) throw err;
    if (controller.signal.aborted) {
      throw new ApiClientError(408, "Server took too long to respond (it may be waking up). Please try again.");
    }
    throw new ApiClientError(0, "Cannot reach the backend server. Check that it is running and allows this site (CORS).");
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getMatches: () => request<{ matches: MatchData[] }>("/api/matches"),

  getMatchesByCategory: (category: MatchCategory, page = 0, size = 6) =>
    request<CategoryMatchesPage>(
      `/api/matches/category/${encodeURIComponent(category)}?page=${page}&size=${size}`
    ),

  getMatchStats: (matchId: string) =>
    request<MatchFullStats>(`/api/matches/${encodeURIComponent(matchId)}/stats`),

  getMatchScorecard: (matchId: string) =>
    request<MatchFullStats>(`/api/matches/${encodeURIComponent(matchId)}/scorecard`),

  getLeagues: () => request<{ leagues: League[] }>("/api/leagues"),

  getLeagueDetail: (leagueId: string) =>
    request<LeagueDetail>(`/api/leagues/${encodeURIComponent(leagueId)}`),

  createLeague: (payload: CreateLeaguePayload, token: string) =>
    request<{ league: League }>(
      "/api/admin/leagues",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  updateLeagueStatus: (leagueId: string, status: "ACTIVE" | "COMPLETED", token: string) =>
    request<{ league: League }>(
      `/api/admin/leagues/${encodeURIComponent(leagueId)}`,
      { method: "PATCH", body: JSON.stringify({ status }) },
      token
    ),

  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/leaderboard`
    ),

  getChat: (matchId: string) =>
    request<{ messages: ChatMessage[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`
    ),

  sendChat: (matchId: string, text: string, token: string) =>
    request<{ message: ChatMessage }>(
      `/api/matches/${encodeURIComponent(matchId)}/chat`,
      { method: "POST", body: JSON.stringify({ text }) },
      token
    ),

  placePrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: "0-5" | "6-10" | "11+" },
    token: string
  ) =>
    request<{ prediction: Prediction }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  getMyPredictions: (matchId: string, token: string) =>
    request<{ predictions: Prediction[] }>(
      `/api/matches/${encodeURIComponent(matchId)}/predictions/me`,
      {},
      token
    ),

  askMatch: (
    matchId: string,
    question: string,
    token: string,
    matchContext?: MatchContextPayload
  ) =>
    request<{ answer: string }>(
      `/api/matches/${encodeURIComponent(matchId)}/ask`,
      { method: "POST", body: JSON.stringify({ question, matchContext }) },
      token
    ),

  simulateBall: (matchId: string, token: string, body?: SimulateBallPayload) =>
    request<{ ball: Ball; scorecard?: Scorecard }>(
      `/api/matches/${encodeURIComponent(matchId)}/simulate`,
      { method: "POST", body: JSON.stringify(body || {}) },
      token
    ),

  createMatch: (payload: CreateMatchPayload, token: string) =>
    request<{ match: MatchData }>(
      "/api/admin/matches",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  getAdminMatches: (token: string) =>
    request<{ matches: MatchData[] }>("/api/admin/matches", {}, token),

  updateMatch: (matchId: string, payload: UpdateMatchPayload, token: string) =>
    request<{ match: MatchData }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}`,
      { method: "PATCH", body: JSON.stringify(payload) },
      token
    ),

  updateCommentary: (matchId: string, seq: number, commentary: string, token: string) =>
    request<{ seq: number; matchId: string; commentary: string }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/balls/${seq}/commentary`,
      { method: "PATCH", body: JSON.stringify({ commentary }) },
      token
    ),

  regenerateAiCommentary: (matchId: string, seq: number, token: string) =>
    request<{ seq: number; matchId: string; commentary: string }>(
      `/api/admin/matches/${encodeURIComponent(matchId)}/balls/${seq}/commentary/ai`,
      { method: "POST" },
      token
    ),

  signup: (email: string, password: string, name: string) =>
    request<AuthResponse>(
      "/api/auth/signup",
      {
        method: "POST",
        body: JSON.stringify({ email, password, name }),
      },
      null,
      30000
    ),

  login: (email: string, password: string) =>
    request<AuthResponse>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ email, password }),
      },
      null,
      30000
    ),
};
