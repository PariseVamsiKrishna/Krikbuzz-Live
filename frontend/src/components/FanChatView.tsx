"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AlertTriangle, Clock, MessageSquare, Send, ShieldAlert } from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { ChatMessage, User } from "@/types/krikbuzz";

const MAX_MESSAGES = 5;
const WINDOW_MS = 10_000;
const MAX_LENGTH = 300;

interface FanChatViewProps {
  matchId: string | null;
  messages: ChatMessage[];
  user: User | null;
  token: string | null;
  isMockMode: boolean;
  isCompleted?: boolean;
  onSendMessage: (text: string, token: string | null) => Promise<ChatMessage>;
  onRequireAuth: () => void;
}

function initials(name: string): string {
  const parts = (name || "F").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function FanChatView({
  matchId,
  messages,
  user,
  token,
  isMockMode,
  isCompleted = false,
  onSendMessage,
  onRequireAuth,
}: FanChatViewProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<{ kind: "rate" | "mod" | "err"; title: string; detail?: string } | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [remainingInWindow, setRemainingInWindow] = useState(MAX_MESSAGES);

  const sentTimestampsRef = useRef<number[]>([]);
  const blockedUntilRef = useRef<number>(0);
  const endRef = useRef<HTMLDivElement | null>(null);

  // Reset local rate-limit state and draft when switching matches
  useEffect(() => {
    sentTimestampsRef.current = [];
    blockedUntilRef.current = 0;
    setText("");
    setCooldownSec(0);
    setRemainingInWindow(MAX_MESSAGES);
    setNotice(null);
  }, [matchId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length]);

  const syncWindow = () => {
    const now = Date.now();
    const pruned = sentTimestampsRef.current.filter((t) => now - t < WINDOW_MS);
    sentTimestampsRef.current = pruned;
    setRemainingInWindow(Math.max(0, MAX_MESSAGES - pruned.length));

    let waitMs = Math.max(0, blockedUntilRef.current - now);
    if (pruned.length >= MAX_MESSAGES) {
      waitMs = Math.max(waitMs, pruned[0] + WINDOW_MS - now);
    }
    setCooldownSec(waitMs > 0 ? Math.ceil(waitMs / 1000) : 0);
    return waitMs;
  };

  useEffect(() => {
    if (cooldownSec <= 0 && remainingInWindow >= MAX_MESSAGES) return;
    const id = setInterval(() => {
      syncWindow();
    }, 250);
    return () => clearInterval(id);
  }, [cooldownSec, remainingInWindow]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isMockMode && (!token || !user)) {
      onRequireAuth();
      return;
    }

    const trimmed = text.trim();
    if (!trimmed) return;
    if (trimmed.length > MAX_LENGTH) {
      setNotice({ kind: "err", title: `Max ${MAX_LENGTH} characters per message.` });
      return;
    }

    // Frontend sliding-window check (5 msgs / 10s) to spare backend calls
    const waitMs = syncWindow();
    if (waitMs > 0) {
      const secs = Math.max(1, Math.ceil(waitMs / 1000));
      setNotice({
        kind: "rate",
        title: `Slow down — try again in ${secs}s`,
        detail: "Max 5 messages per 10 seconds.",
      });
      return;
    }

    setSending(true);
    setNotice(null);
    sentTimestampsRef.current = [...sentTimestampsRef.current, Date.now()];
    syncWindow();

    try {
      await onSendMessage(trimmed, token);
      setText("");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 429) {
        const secs = Math.max(1, err.retryAfterSeconds || 2);
        blockedUntilRef.current = Date.now() + secs * 1000;
        syncWindow();
        setNotice({
          kind: "rate",
          title: `Slow down — try again in ${secs}s`,
          detail: "Max 5 messages per 10 seconds.",
        });
      } else if (err instanceof ApiClientError && err.status === 422) {
        setNotice({
          kind: "mod",
          title: "Message blocked by moderation",
          detail: err.reason || "Please keep chat respectful.",
        });
      } else {
        // Refund slot only on network/server failure
        sentTimestampsRef.current = sentTimestampsRef.current.slice(0, -1);
        syncWindow();
        setNotice({
          kind: "err",
          title: err instanceof ApiClientError ? err.message : "Could not send message",
        });
      }
    } finally {
      setSending(false);
    }
  }

  const trimmedLen = text.trim().length;
  const canSend = Boolean(matchId) && trimmedLen > 0 && text.length <= MAX_LENGTH && !sending && cooldownSec === 0;

  if (isCompleted) {
    return (
      <div className="glass-card flex min-h-[280px] flex-col items-center justify-center rounded-[24px] p-8 text-center">
        <MessageSquare className="mb-3 h-7 w-7 text-zinc-500" />
        <h2 className="text-sm font-semibold text-white">Fan chat closed</h2>
        <p className="mt-1 max-w-xs text-xs text-zinc-400">
          This match is completed. Fan chat is only available for live and upcoming matches.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-card flex h-[calc(100vh-190px)] min-h-[460px] flex-col overflow-hidden rounded-[24px]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-white" />
          <h2 className="text-sm font-semibold text-white">Live Fan Chat</h2>
        </div>
        <span className="tabular-nums rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-400">
          {cooldownSec > 0
            ? `Cooldown · ${cooldownSec}s`
            : `${remainingInWindow}/${MAX_MESSAGES} msgs left (10s)`}
        </span>
      </div>

      {/* Messages Stream */}
      <div
        role="log"
        aria-live="polite"
        aria-label="Fan chat messages"
        className="flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
            <MessageSquare className="mb-2 h-6 w-6 text-zinc-600" />
            <p>No messages yet. Start the match conversation!</p>
          </div>
        ) : (
          messages.map((m) => {
            const isMe = Boolean(user && (m.userId === user.id || m.userId === "local-user"));
            return (
              <div
                key={m.id}
                className={`flex items-start gap-2.5 ${isMe ? "flex-row-reverse" : ""}`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.08] text-[10px] font-bold text-white">
                  {initials(m.userName)}
                </span>
                <div
                  className={`max-w-[78%] rounded-2xl border px-3.5 py-2.5 ${
                    isMe
                      ? "border-white/20 bg-white/[0.12] text-white"
                      : "border-white/[0.08] bg-white/[0.04] text-zinc-100"
                  }`}
                >
                  <div className={`mb-1 flex items-center gap-2 text-[10px] ${isMe ? "justify-end" : ""}`}>
                    <span className="font-semibold text-zinc-200">{isMe ? "You" : m.userName}</span>
                    <span className="tabular-nums text-zinc-500">
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="break-words text-sm leading-relaxed">{m.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Inline Rate-Limit / Moderation Notices */}
      {notice && (
        <div
          role="alert"
          className={`mx-4 mb-2 flex items-start gap-2 rounded-xl border px-3.5 py-2 text-xs sm:mx-5 ${
            notice.kind === "rate"
              ? "border-amber-500/35 bg-amber-500/15 text-amber-200"
              : notice.kind === "mod"
              ? "border-rose-500/35 bg-rose-500/15 text-rose-200"
              : "border-white/15 bg-white/[0.06] text-zinc-200"
          }`}
        >
          {notice.kind === "rate" ? (
            <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : notice.kind === "mod" ? (
            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <div>
            <p className="font-semibold">{notice.title}</p>
            {notice.detail && <p className="opacity-85">{notice.detail}</p>}
          </div>
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="border-t border-white/[0.08] bg-black/20 px-4 py-3 sm:px-5"
      >
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={text}
            maxLength={MAX_LENGTH}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              cooldownSec > 0
                ? `Cooldown — wait ${cooldownSec}s...`
                : "React to the match (max 300 chars)..."
            }
            disabled={!matchId || sending}
            aria-label="Chat message"
            className="flex-1 rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Send message"
            className="cta-white inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-semibold transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {cooldownSec > 0 ? (
              <span className="tabular-nums">{cooldownSec}s</span>
            ) : (
              <>
                <Send className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{sending ? "Sending" : "Send"}</span>
              </>
            )}
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between px-1 text-[10px] text-zinc-500">
          <span>AI-moderated · 5 msgs per 10s</span>
          <span className={`tabular-nums ${text.length >= MAX_LENGTH ? "text-amber-300" : ""}`}>
            {text.length}/{MAX_LENGTH}
          </span>
        </div>
      </form>
    </div>
  );
}
