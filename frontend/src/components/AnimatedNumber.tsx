"use client";

import { useEffect, useRef } from "react";
import { animate, useInView } from "framer-motion";

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = "",
  prefix = "",
  className = "",
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const prevRef = useRef<number>(0);
  const inView = useInView(ref, { once: true });

  useEffect(() => {
    const el = ref.current;
    if (!el || !inView) return;

    const from = prevRef.current;
    const controls = animate(from, value, {
      duration: 0.65,
      ease: [0.22, 1, 0.36, 1],
      onUpdate(latest: number) {
        el.textContent = `${prefix}${latest.toFixed(decimals)}${suffix}`;
      },
    });
    prevRef.current = value;

    return () => controls.stop();
  }, [value, decimals, suffix, prefix, inView]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {prefix}
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
}
