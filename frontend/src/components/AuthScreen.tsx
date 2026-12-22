"use client";

import { FormEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User as UserIcon,
} from "lucide-react";
import { api, ApiClientError, API_BASE, FORCE_MOCK_MODE } from "@/lib/api";
import { AuthResponse } from "@/types/krikbuzz";

interface AuthScreenProps {
  onSuccess: (auth: AuthResponse, rememberMe: boolean) => void;
}

type AuthMode = "login" | "signup";
type SwitchPhase = "idle" | "converge" | "pulse" | "split";

const CORNER_TILE_SIZE = 72;
const CHAMFER_SIZE = 74;
const CORNER_RADIUS = 22;
const BEVEL_RADIUS = 14;

/** Rounded chamfered rect path: 45° cut on top-left & bottom-right, rounded on top-right & bottom-left. */
function buildChamferPath(w: number, h: number, cut: number, r: number, b: number): string {
  const c = Math.max(0, Math.min(cut, w * 0.35, h * 0.35));
  const rr = Math.max(0, Math.min(r, w * 0.2, h * 0.2));
  const bb = Math.max(0, Math.min(b, c * 0.45));
  const d = bb * Math.SQRT1_2;

  return [
    `M ${c + bb} 0`,
    `L ${w - rr} 0`,
    `Q ${w} 0 ${w} ${rr}`,
    `L ${w} ${h - c - bb}`,
    `Q ${w} ${h - c} ${w - d} ${h - c + d}`,
    `L ${w - c + d} ${h - d}`,
    `Q ${w - c} ${h} ${w - c - bb} ${h}`,
    `L ${rr} ${h}`,
    `Q 0 ${h} 0 ${h - rr}`,
    `L 0 ${c + bb}`,
    `Q 0 ${c} ${d} ${c - d}`,
    `L ${c - d} ${d}`,
    `Q ${c} 0 ${c + bb} 0`,
    "Z",
  ].join(" ");
}

/** Rounded right-triangle path for the corner/center split-emblem tiles. */
const TL_TRIANGLE_PATH = "M 12 2 H 60 Q 70 2 63 9 L 9 63 Q 2 70 2 60 V 12 Q 2 2 12 2 Z";
const BR_TRIANGLE_PATH = "M 60 70 H 12 Q 2 70 9 63 L 63 9 Q 70 2 70 12 V 60 Q 70 70 60 70 Z";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.24 1.26-1.45 3.7-5.5 3.7-3.3 0-6-2.74-6-6.1s2.7-6.1 6-6.1c1.88 0 3.14.8 3.86 1.49l2.63-2.54C16.82 3 14.62 2 12 2 6.48 2 2 6.48 2 12s4.48 10 10 10c5.77 0 9.6-4.05 9.6-9.76 0-.66-.07-1.16-.16-1.66H12Z"
      />
      <path
        fill="#34A853"
        d="M3.15 7.35 6.36 9.7C7.23 7.56 9.42 6 12 6c1.88 0 3.14.8 3.86 1.49l2.63-2.54C16.82 3 14.62 2 12 2 8.16 2 4.84 4.17 3.15 7.35Z"
      />
      <path
        fill="#FBBC05"
        d="M12 22c2.57 0 4.72-.85 6.3-2.31l-2.91-2.39c-.78.55-1.83.93-3.39.93-2.61 0-4.82-1.76-5.61-4.13L3.1 16.64C4.78 19.86 8.13 22 12 22Z"
      />
      <path
        fill="#4285F4"
        d="M21.44 10.58H12v3.9h5.5c-.3 1.56-1.2 2.66-2.11 3.31l2.91 2.39C20 18.61 21.6 15.85 21.6 12.24c0-.66-.07-1.16-.16-1.66Z"
      />
    </svg>
  );
}

function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 fill-white" aria-hidden="true">
      <path d="M16.37 12.66c-.02-2.06 1.68-3.05 1.76-3.1-.96-1.4-2.45-1.59-2.98-1.61-1.27-.13-2.48.75-3.12.75-.65 0-1.64-.73-2.7-.71-1.39.02-2.67.81-3.39 2.05-1.44 2.5-.37 6.2 1.04 8.23.69.99 1.5 2.11 2.58 2.07 1.04-.04 1.43-.67 2.68-.67 1.25 0 1.61.67 2.7.65 1.12-.02 1.82-1.01 2.5-2.01.79-1.15 1.12-2.27 1.14-2.33-.02-.01-2.19-.84-2.21-3.32ZM14.32 6.62c.57-.69.96-1.65.85-2.62-.82.03-1.82.55-2.41 1.24-.53.61-.99 1.59-.86 2.53.92.07 1.85-.46 2.42-1.15Z" />
    </svg>
  );
}

/** Monochrome obsidian, charcoal & silver liquid-glass ribbon backdrop matching the dashboard UI. */
function LiquidRibbonBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden bg-[#09090b]" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 55% at 50% -10%, rgba(255, 255, 255, 0.14), transparent 65%), radial-gradient(ellipse 40% 60% at 88% 20%, rgba(255, 255, 255, 0.09), transparent 60%), radial-gradient(ellipse 45% 55% at 12% 85%, rgba(255, 255, 255, 0.07), transparent 65%)",
        }}
      />
      <svg
        viewBox="0 0 1440 960"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full"
      >
        <defs>
          <linearGradient id="rib-dark" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#18181b" />
            <stop offset="45%" stopColor="#09090b" />
            <stop offset="100%" stopColor="#27272a" />
          </linearGradient>
          <linearGradient id="rib-sheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(255, 255, 255, 0.03)" />
            <stop offset="35%" stopColor="rgba(212, 212, 216, 0.34)" />
            <stop offset="55%" stopColor="rgba(255, 255, 255, 0.56)" />
            <stop offset="80%" stopColor="rgba(161, 161, 170, 0.22)" />
            <stop offset="100%" stopColor="rgba(113, 113, 122, 0)" />
          </linearGradient>
          <linearGradient id="rib-silver" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="rgba(255, 255, 255, 0.04)" />
            <stop offset="42%" stopColor="rgba(228, 228, 231, 0.28)" />
            <stop offset="68%" stopColor="rgba(255, 255, 255, 0.1)" />
            <stop offset="100%" stopColor="rgba(161, 161, 170, 0)" />
          </linearGradient>
          <filter id="rib-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="8" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Sweeping top-left to bottom-right sculpted ribbons */}
        <path
          d="M -120 110 C 120 340, 380 560, 740 730 C 1020 860, 1280 940, 1560 980 L 1560 1080 L -120 1080 Z"
          fill="url(#rib-dark)"
          opacity="0.9"
        />
        <path
          d="M -80 80 C 180 320, 470 590, 880 790 C 1140 910, 1340 960, 1540 990"
          fill="none"
          stroke="url(#rib-sheen)"
          strokeWidth="12"
          opacity="0.42"
          filter="url(#rib-glow)"
        />
        <path
          d="M -80 80 C 180 320, 470 590, 880 790 C 1140 910, 1340 960, 1540 990"
          fill="none"
          stroke="url(#rib-silver)"
          strokeWidth="2.5"
          opacity="0.58"
        />

        {/* Upper-right liquid metallic loops */}
        <path
          d="M 520 -80 C 560 170, 760 350, 1140 420 C 1320 455, 1460 470, 1560 490"
          fill="none"
          stroke="#1f1f23"
          strokeWidth="84"
          opacity="0.72"
        />
        <path
          d="M 520 -80 C 560 170, 760 350, 1140 420 C 1320 455, 1460 470, 1560 490"
          fill="none"
          stroke="url(#rib-sheen)"
          strokeWidth="11"
          opacity="0.65"
          filter="url(#rib-glow)"
        />
        <path
          d="M 740 -100 C 860 130, 1090 250, 1520 310"
          fill="none"
          stroke="#141417"
          strokeWidth="56"
          opacity="0.88"
        />
        <path
          d="M 740 -100 C 860 130, 1090 250, 1520 310"
          fill="none"
          stroke="url(#rib-silver)"
          strokeWidth="4"
          opacity="0.52"
        />
        <path
          d="M 280 -90 C 480 260, 890 480, 1540 490"
          fill="none"
          stroke="url(#rib-sheen)"
          strokeWidth="4"
          opacity="0.35"
        />

        {/* Lower-left metallic ribbon arcs */}
        <path
          d="M -110 470 C 140 620, 290 790, 460 1050"
          fill="none"
          stroke="#18181b"
          strokeWidth="72"
          opacity="0.78"
        />
        <path
          d="M -110 470 C 140 620, 290 790, 460 1050"
          fill="none"
          stroke="url(#rib-silver)"
          strokeWidth="6"
          opacity="0.46"
        />
        <path
          d="M -80 570 C 110 730, 210 860, 320 1060"
          fill="none"
          stroke="url(#rib-silver)"
          strokeWidth="2.5"
          opacity="0.4"
        />
        <path
          d="M 60 890 C 260 660, 740 690, 1280 990"
          fill="none"
          stroke="url(#rib-sheen)"
          strokeWidth="16"
          opacity="0.22"
          filter="url(#rib-glow)"
        />
      </svg>
    </div>
  );
}

export function AuthScreen({ onSuccess }: AuthScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<AuthMode>("login");
  const [phase, setPhase] = useState<SwitchPhase>("idle");

  // Form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [agreeTerms, setAgreeTerms] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [cardSize, setCardSize] = useState<{ w: number; h: number }>({ w: 488, h: 520 });

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const update = () => {
      // offsetWidth/offsetHeight ignore framer-motion's transition scale()
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) {
        setCardSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      timersRef.current.forEach(clearTimeout);
    };
  }, []);

  const isTransitioning = phase !== "idle";
  const chamferPath = useMemo(
    () => buildChamferPath(cardSize.w, cardSize.h, CHAMFER_SIZE, CORNER_RADIUS, BEVEL_RADIUS),
    [cardSize.w, cardSize.h]
  );

  // Corner vs center coordinates for the two 72×72 glass triangles
  const cx = cardSize.w / 2;
  const cy = cardSize.h / 2;
  const half = CORNER_TILE_SIZE / 2;

  const tlPose =
    phase === "converge"
      ? { x: cx - half - 3, y: cy - half - 3, scale: 1.12 }
      : phase === "pulse"
      ? { x: cx - half - 10, y: cy - half - 10, scale: 1.16 }
      : { x: -6, y: -6, scale: 1 };

  const brPose =
    phase === "converge"
      ? { x: cx - half + 3, y: cy - half + 3, scale: 1.12 }
      : phase === "pulse"
      ? { x: cx - half + 10, y: cy - half + 10, scale: 1.16 }
      : { x: cardSize.w - CORNER_TILE_SIZE + 6, y: cardSize.h - CORNER_TILE_SIZE + 6, scale: 1 };

  const tilesGlowing = phase === "converge" || phase === "pulse";

  function switchMode(target: AuthMode) {
    if (target === mode || isTransitioning) return;
    setError(null);
    setNotice(null);
    setShowPassword(false);
    setShowConfirmPassword(false);

    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];

    if (prefersReducedMotion) {
      setMode(target);
      return;
    }

    // Beat 1: Fade out form & glide corner triangles into the center split emblem
    setPhase("converge");
    timersRef.current.push(
      setTimeout(() => {
        // Beat 2: Expand energy ring & gently breathe the two glowing halves apart
        setPhase("pulse");
      }, 360),
      setTimeout(() => {
        // Beat 3: Swap form content underneath, glide triangles back to chamfer corners
        setMode(target);
        setPhase("split");
      }, 690),
      setTimeout(() => {
        // Beat 4: Settle back to crisp idle state
        setPhase("idle");
      }, 1120)
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (mode === "signup") {
      const cleanName = fullName.trim();
      if (!cleanName || cleanName.length > 100) {
        setError("Please enter your full name (1-100 characters).");
        return;
      }
      if (password.length < 6 || password.length > 100) {
        setError("Password must be between 6 and 100 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
      if (!agreeTerms) {
        setError("Please agree to the Terms & Privacy Policy to continue.");
        return;
      }
    } else if (!password) {
      setError("Please enter your password.");
      return;
    }

    setLoading(true);
    try {
      const useMockAuth = FORCE_MOCK_MODE || !API_BASE;
      if (useMockAuth) {
        const displayName =
          mode === "signup" && fullName.trim()
            ? fullName.trim()
            : cleanEmail.split("@")[0] || "Virat Fan";
        onSuccess(
          {
            token: "mock-local-token",
            user: {
              id: "local-user",
              email: cleanEmail.toLowerCase(),
              name: displayName,
              role: cleanEmail.toLowerCase().includes("admin") ? "admin" : "fan",
            },
          },
          mode === "signup" ? true : rememberMe
        );
        return;
      }

      const auth =
        mode === "signup"
          ? await api.signup(cleanEmail, password, fullName.trim())
          : await api.login(cleanEmail, password);
      onSuccess(auth, mode === "signup" ? true : rememberMe);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden px-4 py-10">
      <LiquidRibbonBackdrop />

      <div className="relative z-10 w-full max-w-[492px]">
        {/* Soft ambient halo behind card */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -inset-6 rounded-[48px] opacity-80 blur-3xl transition-opacity duration-500"
          style={{
            background: isTransitioning
              ? "radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.22), rgba(161, 161, 170, 0.06) 60%, transparent 80%)"
              : "radial-gradient(ellipse 75% 60% at 62% 20%, rgba(255, 255, 255, 0.12), transparent 65%), radial-gradient(ellipse 65% 55% at 35% 88%, rgba(212, 212, 216, 0.09), transparent 65%)",
          }}
        />

        {/* Main Chamfered Card Wrapper */}
        <motion.div
          ref={cardRef}
          animate={{
            scale: phase === "converge" ? 0.96 : phase === "pulse" ? 0.975 : 1,
          }}
          transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full"
          style={{ minHeight: 500 }}
        >
          {/* Frosted backdrop-blur layer clipped to the exact rounded chamfer SVG path */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 backdrop-blur-2xl"
            style={{
              clipPath: `path("${chamferPath}")`,
            }}
          />

          {/* Glass Fill Layer (under content) */}
          <svg
            aria-hidden="true"
            width={cardSize.w}
            height={cardSize.h}
            viewBox={`0 0 ${cardSize.w} ${cardSize.h}`}
            className="pointer-events-none absolute inset-0 z-0 h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id="auth-glass-fill" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="rgba(39, 39, 42, 0.62)" />
                <stop offset="45%" stopColor="rgba(16, 16, 19, 0.86)" />
                <stop offset="100%" stopColor="rgba(10, 10, 13, 0.88)" />
              </linearGradient>
              <radialGradient id="auth-glow-top" cx="62%" cy="10%" r="55%">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.11)" />
                <stop offset="100%" stopColor="rgba(255, 255, 255, 0)" />
              </radialGradient>
              <radialGradient id="auth-glow-bottom" cx="46%" cy="94%" r="48%">
                <stop offset="0%" stopColor="rgba(212, 212, 216, 0.08)" />
                <stop offset="100%" stopColor="rgba(161, 161, 170, 0)" />
              </radialGradient>
            </defs>
            <path d={chamferPath} fill="url(#auth-glass-fill)" />
            <path d={chamferPath} fill="url(#auth-glow-top)" />
            <path d={chamferPath} fill="url(#auth-glow-bottom)" />
          </svg>

          {/* Crisp Luminous Chamfered Border Overlay (above blur so diagonal bevels stay sharp) */}
          <svg
            aria-hidden="true"
            width={cardSize.w}
            height={cardSize.h}
            viewBox={`0 0 ${cardSize.w} ${cardSize.h}`}
            className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible"
          >
            <defs>
              <linearGradient id="auth-border-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="rgba(255, 255, 255, 0.56)" />
                <stop offset="28%" stopColor="rgba(161, 161, 170, 0.24)" />
                <stop offset="68%" stopColor="rgba(212, 212, 216, 0.34)" />
                <stop offset="100%" stopColor="rgba(255, 255, 255, 0.6)" />
              </linearGradient>
              <filter id="auth-border-glow" x="-10%" y="-10%" width="120%" height="120%">
                <feGaussianBlur stdDeviation="3.5" result="b" />
                <feMerge>
                  <feMergeNode in="b" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>
            <path
              d={chamferPath}
              fill="none"
              stroke="rgba(255, 255, 255, 0.22)"
              strokeWidth="2.5"
              filter="url(#auth-border-glow)"
              opacity={isTransitioning ? 0.85 : 0.4}
            />
            <path
              d={chamferPath}
              fill="none"
              stroke="url(#auth-border-grad)"
              strokeWidth="1.25"
            />
            {isTransitioning && (
              <motion.path
                d={chamferPath}
                pathLength={100}
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeDasharray="16 84"
                initial={{ strokeDashoffset: 0, opacity: 0.95 }}
                animate={{ strokeDashoffset: -100, opacity: [0.95, 1, 0] }}
                transition={{ duration: 1.05, ease: "easeInOut" }}
                filter="url(#auth-border-glow)"
              />
            )}
          </svg>

          {/* Expanding concentric silver/white energy ripple rings during transition */}
          <AnimatePresence>
            {(phase === "pulse" || phase === "split") && (
              <motion.div
                key="ripple-1"
                aria-hidden="true"
                initial={{ scale: 0.25, opacity: 0.8 }}
                animate={{ scale: 2.2, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70"
                style={{
                  boxShadow:
                    "0 0 38px rgba(255, 255, 255, 0.45), inset 0 0 28px rgba(255, 255, 255, 0.28)",
                }}
              />
            )}
            {phase === "split" && (
              <motion.div
                key="ripple-2"
                aria-hidden="true"
                initial={{ scale: 0.5, opacity: 0.55 }}
                animate={{ scale: 2.5, opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
                className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-44 w-44 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  background:
                    "radial-gradient(circle, transparent 52%, rgba(255, 255, 255, 0.22) 68%, transparent 80%)",
                }}
              />
            )}
          </AnimatePresence>

          {/* Signature Top-Left Floating Glass Triangle -> Converges to Center Emblem TL Half */}
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={tlPose}
            transition={{
              duration: phase === "converge" ? 0.36 : phase === "pulse" ? 0.3 : 0.4,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="pointer-events-none absolute left-0 top-0 z-30"
            style={{
              width: CORNER_TILE_SIZE,
              height: CORNER_TILE_SIZE,
              filter: tilesGlowing
                ? "drop-shadow(0 0 18px rgba(255, 255, 255, 0.55))"
                : "drop-shadow(0 8px 18px rgba(0, 0, 0, 0.65))",
            }}
          >
            <svg viewBox="0 0 72 72" className="h-full w-full">
              <defs>
                <linearGradient id="tri-dark-tl" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="rgba(63, 63, 70, 0.78)" />
                  <stop offset="100%" stopColor="rgba(16, 16, 19, 0.94)" />
                </linearGradient>
                <linearGradient id="tri-glow-tl" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="48%" stopColor="#d4d4d8" />
                  <stop offset="100%" stopColor="#52525b" />
                </linearGradient>
              </defs>
              <path
                d={TL_TRIANGLE_PATH}
                fill={tilesGlowing ? "url(#tri-glow-tl)" : "url(#tri-dark-tl)"}
                stroke={tilesGlowing ? "rgba(255, 255, 255, 0.95)" : "rgba(255, 255, 255, 0.36)"}
                strokeWidth={tilesGlowing ? 1.8 : 1.25}
              />
            </svg>
          </motion.div>

          {/* Signature Bottom-Right Floating Glass Triangle -> Converges to Center Emblem BR Half */}
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={brPose}
            transition={{
              duration: phase === "converge" ? 0.36 : phase === "pulse" ? 0.3 : 0.4,
              ease: [0.22, 1, 0.36, 1],
            }}
            className="pointer-events-none absolute left-0 top-0 z-30"
            style={{
              width: CORNER_TILE_SIZE,
              height: CORNER_TILE_SIZE,
              filter: tilesGlowing
                ? "drop-shadow(0 0 18px rgba(255, 255, 255, 0.55))"
                : "drop-shadow(0 8px 18px rgba(0, 0, 0, 0.65))",
            }}
          >
            <svg viewBox="0 0 72 72" className="h-full w-full">
              <defs>
                <linearGradient id="tri-dark-br" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="rgba(24, 24, 27, 0.92)" />
                  <stop offset="100%" stopColor="rgba(82, 82, 91, 0.72)" />
                </linearGradient>
                <linearGradient id="tri-glow-br" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#3f3f46" />
                  <stop offset="55%" stopColor="#d4d4d8" />
                  <stop offset="100%" stopColor="#ffffff" />
                </linearGradient>
              </defs>
              <path
                d={BR_TRIANGLE_PATH}
                fill={tilesGlowing ? "url(#tri-glow-br)" : "url(#tri-dark-br)"}
                stroke={tilesGlowing ? "rgba(255, 255, 255, 0.95)" : "rgba(255, 255, 255, 0.36)"}
                strokeWidth={tilesGlowing ? 1.8 : 1.25}
              />
            </svg>
          </motion.div>

          {/* Form Content Area */}
          <motion.div
            animate={{
              opacity: phase === "converge" || phase === "pulse" ? 0 : 1,
              scale: phase === "converge" || phase === "pulse" ? 0.95 : 1,
            }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className={`relative z-10 px-8 py-9 sm:px-10 sm:py-10 ${
              phase === "converge" || phase === "pulse" ? "pointer-events-none select-none" : ""
            }`}
          >
            {/* Header */}
            <div className="mb-6 pl-6 sm:pl-7">
              <h1 className="text-[28px] font-bold leading-tight tracking-tight text-white sm:text-[32px]">
                {mode === "login" ? (
                  <>
                    Welcome <span className="text-zinc-400">Back</span>
                  </>
                ) : (
                  <>
                    Create <span className="text-zinc-400">Account</span>
                  </>
                )}
              </h1>
              <p className="mt-1.5 text-[13px] text-zinc-400">
                {mode === "login"
                  ? "Enter your credentials to access your secure account"
                  : "Join us today to access your secure workspace"}
              </p>
            </div>

            {FORCE_MOCK_MODE && (
              <p className="mb-3.5 rounded-lg border border-white/15 bg-white/[0.06] px-3 py-1.5 text-[11px] text-zinc-300">
                Demo mode — any email works (include &quot;admin&quot; for Admin).
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "signup" && (
                <div>
                  <label
                    htmlFor="auth-fullname"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      id="auth-fullname"
                      type="text"
                      required
                      maxLength={100}
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Alex Johnson"
                      className="auth-input w-full rounded-xl border border-white/[0.11] bg-white/[0.045] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-zinc-500 transition focus:border-white/35 focus:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-white/15"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@domain.com"
                    className="auth-input w-full rounded-xl border border-white/[0.11] bg-white/[0.045] py-2.5 pl-10 pr-3.5 text-sm text-white placeholder:text-zinc-500 transition focus:border-white/35 focus:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-white/15"
                  />
                </div>
              </div>

              {mode === "login" ? (
                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="auth-input w-full rounded-xl border border-white/[0.11] bg-white/[0.045] py-2.5 pl-10 pr-10 text-sm text-white placeholder:text-zinc-500 transition focus:border-white/35 focus:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-white/15"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-zinc-400 transition hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="auth-signup-password"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        id="auth-signup-password"
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={6}
                        maxLength={100}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="auth-input w-full rounded-xl border border-white/[0.11] bg-white/[0.045] py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-zinc-500 transition focus:border-white/35 focus:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-white/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-zinc-400 transition hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? "text" : "password"}
                        required
                        minLength={6}
                        maxLength={100}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="auth-input w-full rounded-xl border border-white/[0.11] bg-white/[0.045] py-2.5 pl-9 pr-9 text-sm text-white placeholder:text-zinc-500 transition focus:border-white/35 focus:bg-white/[0.07] focus:outline-none focus:ring-2 focus:ring-white/15"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={
                          showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                        }
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-zinc-400 transition hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Remember me / Forgot password  OR  Terms checkbox */}
              {mode === "login" ? (
                <div className="flex items-center justify-between pt-0.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 select-none text-zinc-300">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 items-center justify-center rounded-[5px] border transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/70 ${
                        rememberMe
                          ? "border-white bg-white text-zinc-950 shadow-[0_0_10px_rgba(255,255,255,0.35)]"
                          : "border-white/25 bg-white/[0.05]"
                      }`}
                    >
                      {rememberMe && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNotice(
                        "Password reset is not enabled on this server yet. Contact an admin for help."
                      );
                    }}
                    className="text-zinc-400 transition hover:text-white focus-visible:outline-2 focus-visible:outline-white/70"
                  >
                    Forgot password?
                  </button>
                </div>
              ) : (
                <div className="pt-0.5 text-xs">
                  <label className="flex cursor-pointer items-center gap-2 select-none text-zinc-300">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => setAgreeTerms(e.target.checked)}
                      className="peer sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white/70 ${
                        agreeTerms
                          ? "border-white bg-white text-zinc-950 shadow-[0_0_10px_rgba(255,255,255,0.35)]"
                          : "border-white/25 bg-white/[0.05]"
                      }`}
                    >
                      {agreeTerms && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span>
                      I agree to the{" "}
                      <span className="font-medium text-white">Terms &amp; Privacy Policy</span>
                    </span>
                  </label>
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200"
                >
                  {error}
                </p>
              )}

              {notice && (
                <p
                  role="status"
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs text-zinc-200"
                >
                  {notice}
                </p>
              )}

              {/* Primary Luminous White CTA (matches dashboard .cta-white) */}
              <button
                type="submit"
                disabled={loading || isTransitioning}
                className="cta-white flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold transition hover:brightness-95 active:scale-[0.99] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {loading
                  ? "Please wait..."
                  : mode === "login"
                  ? "Sign In"
                  : "Create Account"}
                {!loading && <ArrowRight className="h-4 w-4" strokeWidth={2.2} />}
              </button>
            </form>

            {/* Divider */}
            <div className="my-5 flex items-center gap-3">
              <span className="h-px flex-1 bg-white/10" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
                {mode === "login" ? "Or continue with" : "Or sign up with"}
              </span>
              <span className="h-px flex-1 bg-white/10" />
            </div>

            {/* Social Buttons (matches reference visual; honest inline notice since backend has no OAuth yet) */}
            <div className="mx-auto grid max-w-[300px] grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(
                    "Google sign-in is not configured on this server yet. Use email and password."
                  );
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <GoogleMark />
                <span>Google</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNotice(
                    "Apple sign-in is not configured on this server yet. Use email and password."
                  );
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-medium text-zinc-100 transition hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-white/70"
              >
                <AppleMark />
                <span>Apple</span>
              </button>
            </div>

            {/* Mode Switch Footer */}
            <p className="mt-5 text-center text-xs text-zinc-400">
              {mode === "login" ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => switchMode(mode === "login" ? "signup" : "login")}
                disabled={isTransitioning}
                className="font-semibold text-white transition hover:text-zinc-300 focus-visible:outline-2 focus-visible:outline-white/70"
              >
                {mode === "login" ? "Sign Up" : "Sign In"}
              </button>
            </p>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}
