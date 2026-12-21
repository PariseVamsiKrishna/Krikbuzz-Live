"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { AlertTriangle, MessageSquare, Send, ShieldAlert } from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { ChatMessage, User } from "@/types/krikbuzz";

interface ChatViewProps {
  messages: ChatMessage[];
  user: User | null;
  token: string | null;
  isMockMode: boolean;
  onSendMessage: (text: string, token: string | null, user: User | null) => Promise<ChatMessage>;
  onRequireAuth: () => void;
}

export function ChatView({
  messages,
  user,
  token,
  isMockMode,
  onSendMessage,
  onRequireAuth,
}: ChatViewProps) {
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<{ kind: "rate" | "mod" | "err"; msg: string } | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!isMockMode && (!token || !user)) {
      onRequireAuth();
      return;
    }
    const trimmed = text.trim();
    if (!trimmed || cooldown > 0) return;

    setSending(true);
    setNotice(null);
    try {
      await onSendMessage(trimmed, token, user);
      setText("");
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 429) {
          setCooldown(10);
          setNotice({ kind: "rate", msg: "Rate limit hit — max 5 messages per 10 seconds." });
        } else if (err.status === 422) {
          setNotice({
            kind: "mod",
            msg: `Blocked by AI moderation: ${err.reason || "Prohibited language"}`,
          });
        } else {
          setNotice({ kind: "err", msg: err.message });
        }
      } else {
        setNotice({ kind: "err", msg: "Failed to send message" });
      }
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="glass-card flex h-[calc(100vh-230px)] min-h-[440px] max-h-[680px] flex-col overflow-hidden rounded-[24px]">
      <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <MessageSquare className="h-4 w-4 text-emerald-400" />
          Live Fan Chat
        </div>
        <span className="rounded-full border border-white/[0.08] bg-white/[0.04] px-2.5 py-0.5 text-[11px] text-zinc-400">
          AI Moderated · 5 msgs / 10s
        </span>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4 sm:p-5">
        {messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-xs text-zinc-500">
            No messages yet — start the conversation!
          </div>
        ) : (
          messages.map((m) => {
            const mine = m.userId === user?.id || m.userId === "local-user";
            return (
              <div
                key={m.id}
                className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm ${
                  mine
                    ? "ml-auto bg-white text-zinc-950 shadow-[0_4px_20px_rgba(255,255,255,0.16)]"
                    : "border border-white/[0.08] bg-white/[0.05] text-zinc-100"
                }`}
              >
                <div
                  className={`mb-0.5 flex items-center justify-between gap-3 text-[10px] font-semibold ${
                    mine ? "text-zinc-600" : "text-zinc-400"
                  }`}
                >
                  <span>{m.userName}</span>
                  <span className="tabular-nums">
                    {new Date(m.createdAt).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="break-words">{m.text}</p>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {notice && (
        <div
          role="alert"
          className={`mx-4 mb-2 flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            notice.kind === "mod"
              ? "border-rose-500/35 bg-rose-500/15 text-rose-300"
              : "border-amber-500/35 bg-amber-500/15 text-amber-300"
          }`}
        >
          {notice.kind === "mod" ? (
            <ShieldAlert className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>
            {notice.msg}
            {notice.kind === "rate" && cooldown > 0 ? ` (${cooldown}s)` : ""}
          </span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="border-t border-white/[0.08] p-3.5 sm:p-4">
        <div className="flex items-center gap-2.5">
          <label htmlFor="fan-chat-input" className="sr-only">
            Send a message to fan chat
          </label>
          <input
            id="fan-chat-input"
            type="text"
            maxLength={300}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              user || isMockMode ? "Share your reaction..." : "Sign in to join fan chat"
            }
            className="flex-1 rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
          />
          <button
            type="submit"
            disabled={sending || cooldown > 0 || ((Boolean(user) || isMockMode) && !text.trim())}
            aria-label="Send message"
            className="cta-white inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition hover:scale-[1.03] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-zinc-500">
          <span>Try sending &quot;idiot&quot; to test moderation, or 6 quick messages for 429</span>
          <span className="tabular-nums">{text.length}/300</span>
        </div>
      </form>
    </div>
  );
}
