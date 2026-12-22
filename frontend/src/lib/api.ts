import {
  AuthResponse,
  Ball,
  ChatMessage,
  CreateMatchPayload,
  LeaderboardEntry,
  MatchData,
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

export const DEFAULT_MATCH_ID = process.env.NEXT_PUBLIC_MATCH_ID || "demo";

export const FORCE_MOCK_MODE =
  process.env.NEXT_PUBLIC_USE_MOCK === "true" || !API_BASE;

export class ApiClientError extends Error {
  status: number;
  reason?: string;
  constructor(status: number, message: string, reason?: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  timeoutMs = 8000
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
      try {
        const data = await res.json();
        message = data.error || data.message || message;
        reason = data.reason;
      } catch {
        // ignore JSON parse failure
      }
      throw new ApiClientError(res.status, message, reason);
    }
    return res.json();
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getMatches: () => request<{ matches: MatchData[] }>("/api/matches", {}, null, 4500),

  getLeaderboard: (matchId: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(
      `/api/matches/${matchId}/leaderboard`,
      {},
      null,
      4500
    ),

  getChat: (matchId: string) =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat`, {}, null, 4500),

  postChat: (matchId: string, text: string, token: string) =>
    request<{ message: ChatMessage }>(
      `/api/matches/${matchId}/chat`,
      { method: "POST", body: JSON.stringify({ text }) },
      token
    ),

  placePrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: "0-5" | "6-10" | "11+" },
    token: string
  ) =>
    request<{ prediction: Prediction }>(
      `/api/matches/${matchId}/predictions`,
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

  getMyPredictions: (matchId: string, token: string) =>
    request<{ predictions: Prediction[] }>(
      `/api/matches/${matchId}/predictions/me`,
      {},
      token
    ),

  askMatch: (matchId: string, question: string, token: string) =>
    request<{ answer: string }>(
      `/api/matches/${matchId}/ask`,
      { method: "POST", body: JSON.stringify({ question }) },
      token
    ),

  simulateBall: (matchId: string, token: string, body?: SimulateBallPayload) =>
    request<{ ball: Ball; scorecard?: Scorecard }>(
      `/api/matches/${matchId}/simulate`,
      { method: "POST", body: JSON.stringify(body || {}) },
      token
    ),

  createMatch: (payload: CreateMatchPayload, token: string) =>
    request<{ match: MatchData }>(
      "/api/admin/matches",
      { method: "POST", body: JSON.stringify(payload) },
      token
    ),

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
    request<AuthResponse>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify({ email, password, name }),
    }),

  login: (email: string, password: string) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
};
