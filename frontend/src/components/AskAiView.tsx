"use client";

import { FormEvent, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Mic, MicOff, Send, Sparkles } from "lucide-react";
import { ApiClientError } from "@/lib/api";
import { User } from "@/types/krikbuzz";

interface AskAiViewProps {
  user: User | null;
  token: string | null;
  isMockMode: boolean;
  onAsk: (question: string, token: string | null) => Promise<string>;
  onRequireAuth: () => void;
}

interface QaItem {
  id: number;
  question: string;
  answer: string;
}

const QUICK_PROMPTS = [
  "Who is the top scorer?",
  "Who has the best bowling figures?",
  "How many sixes in this innings?",
  "What's the weather at the stadium?",
];

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function AskAiView({
  user,
  token,
  isMockMode,
  onAsk,
  onRequireAuth,
}: AskAiViewProps) {
  const [question, setQuestion] = useState("");
  const [items, setItems] = useState<QaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    const win = window as unknown as Record<string, unknown>;
    setSpeechSupported(Boolean(win.SpeechRecognition || win.webkitSpeechRecognition));
  }, []);

  async function submitQuestion(q: string) {
    if (!isMockMode && (!token || !user)) {
      onRequireAuth();
      return;
    }
    const trimmed = q.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const answer = await onAsk(trimmed, token);
      setItems((prev) => [{ id: Date.now(), question: trimmed, answer }, ...prev]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Could not get an answer");
    } finally {
      setLoading(false);
    }
  }

  function handleForm(e: FormEvent) {
    e.preventDefault();
    submitQuestion(question);
  }

  function handleVoice() {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results[0]?.[0]?.transcript;
      if (transcript) setQuestion(transcript);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  return (
    <div className="space-y-4">
      <div className="glass-card rounded-[24px] p-5">
        <div className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
          <Sparkles className="h-3.5 w-3.5 text-white" />
          Grounded AI Analyst
        </div>
        <h2 className="text-xl font-bold tracking-tight text-white">Ask the Match</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Answers are strictly grounded in live recorded ball data — out-of-scope questions are
          clearly refused instead of hallucinated.
        </p>

        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK_PROMPTS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => submitQuestion(chip)}
              className="rounded-full border border-white/[0.1] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/25 hover:bg-white/[0.09] hover:text-white disabled:opacity-45"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleForm} className="mt-4 flex items-center gap-2.5">
          <label htmlFor="ask-ai-input" className="sr-only">
            Ask a grounded question about the match
          </label>
          <input
            id="ask-ai-input"
            type="text"
            maxLength={300}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={
              user || isMockMode ? "Ask about top scorer, wickets, sixes..." : "Sign in to ask AI"
            }
            className="flex-1 rounded-2xl border border-white/[0.1] bg-white/[0.05] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={handleVoice}
              aria-label="Voice input"
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border transition ${
                listening
                  ? "animate-pulse border-rose-500/50 bg-rose-500/20 text-rose-400"
                  : "border-white/[0.12] bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}
          <button
            type="submit"
            disabled={loading || ((Boolean(user) || isMockMode) && !question.trim())}
            aria-label="Submit question"
            className="cta-white inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl transition hover:scale-[1.03] disabled:opacity-45"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-2.5 text-xs text-rose-400">
            {error}
          </p>
        )}
      </div>

      <div className="space-y-3">
        {loading && (
          <div className="glass-card rounded-2xl p-4">
            <div className="mb-2 h-3 w-1/3 rounded shimmer-line" />
            <div className="h-4 w-3/4 rounded shimmer-line" />
          </div>
        )}
        {items.length === 0 && !loading ? (
          <div className="glass-card rounded-2xl p-8 text-center text-xs text-zinc-500">
            Select any quick prompt above — or try the stadium weather prompt to verify grounded
            refusal.
          </div>
        ) : (
          items.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-card rounded-2xl p-4"
            >
              <p className="text-xs font-medium text-zinc-400">Q: {item.question}</p>
              <div className="mt-2 flex items-start gap-2.5 text-sm leading-relaxed text-white">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-300" />
                <p>{item.answer}</p>
              </div>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );
}
