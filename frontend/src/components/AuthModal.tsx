"use client";

import { FormEvent, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { LogOut, X } from "lucide-react";
import { api, ApiClientError, API_BASE, FORCE_MOCK_MODE } from "@/lib/api";
import { AuthResponse, User } from "@/types/krikbuzz";

interface AuthModalProps {
  open: boolean;
  user: User | null;
  onClose: () => void;
  onSuccess: (auth: AuthResponse) => void;
  onLogout: () => void;
}

export function AuthModal({
  open,
  user,
  onClose,
  onSuccess,
  onLogout,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      // Only mock auth when explicitly forced or no backend URL is set;
      // otherwise always persist real users to Render + Supabase even if WS/M2+ falls back.
      const useMockAuth = FORCE_MOCK_MODE || !API_BASE;
      if (useMockAuth) {
        const displayName =
          mode === "signup" && name.trim()
            ? name.trim()
            : email.split("@")[0] || "Virat Fan";
        onSuccess({
          token: "mock-local-token",
          user: {
            id: "local-user",
            email: email.trim().toLowerCase(),
            name: displayName,
            role: email.toLowerCase().includes("admin") ? "admin" : "fan",
          },
        });
        onClose();
        return;
      }

      const auth =
        mode === "signup"
          ? await api.signup(email, password, name)
          : await api.login(email, password);
      onSuccess(auth);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", stiffness: 280, damping: 26 }}
            onClick={(e) => e.stopPropagation()}
            className="glass-shell w-full max-w-sm rounded-[28px] p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 id="auth-modal-title" className="text-lg font-bold text-white">
                {user
                  ? "Account"
                  : mode === "login"
                  ? "Sign in to krikbuzz"
                  : "Create fan account"}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="rounded-xl p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {user ? (
              <div className="space-y-4">
                <div className="glass-card flex items-center gap-3 rounded-2xl p-3.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-sm font-bold text-zinc-950">
                    {user.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-white">{user.name}</p>
                    <p className="truncate text-xs text-zinc-400">
                      {user.email} · <span className="capitalize">{user.role}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onLogout();
                    onClose();
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/15 py-2.5 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/25"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            ) : (
              <>
                {FORCE_MOCK_MODE && (
                  <p className="mb-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-300">
                    Mock Live Mode active — enter any email (use &quot;admin&quot; for Admin CTA).
                  </p>
                )}

                <div className="mb-4 grid grid-cols-2 rounded-2xl border border-white/[0.08] bg-white/[0.04] p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError(null);
                    }}
                    className={`rounded-xl py-1.5 transition ${
                      mode === "login" ? "bg-white text-zinc-950" : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError(null);
                    }}
                    className={`rounded-xl py-1.5 transition ${
                      mode === "signup"
                        ? "bg-white text-zinc-950"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-3">
                  {mode === "signup" && (
                    <div>
                      <label htmlFor="auth-name" className="mb-1 block text-xs text-zinc-400">
                        Display Name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Virat Fan"
                        className="w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-email" className="mb-1 block text-xs text-zinc-400">
                      Email
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="fan@krikbuzz.live"
                      className="w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label htmlFor="auth-password" className="mb-1 block text-xs text-zinc-400">
                      Password
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-white/[0.1] bg-white/[0.05] px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-white/30 focus:outline-none"
                    />
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-3 py-2 text-xs text-rose-300"
                    >
                      {error}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={loading}
                    className="cta-white w-full rounded-2xl py-2.5 text-sm font-semibold transition hover:brightness-95 disabled:opacity-50"
                  >
                    {loading
                      ? "Please wait..."
                      : mode === "login"
                      ? "Sign In"
                      : "Create Account"}
                  </button>
                </form>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
