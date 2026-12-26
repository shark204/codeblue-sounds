"use client";

import React, { useEffect, useRef, useState } from "react";

const HOLD_MS = 900;
const REDUCED_HOLD_MS = 140;
const EXIT_MS = 420;
const MAX_WAIT_MS = 1200;

export default function LaunchSplash() {
  const [phase, setPhase] = useState<"visible" | "exiting" | "gone">("visible");
  const startedRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);
  const goneTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const hold = prefersReduced ? REDUCED_HOLD_MS : HOLD_MS;
    const exitDur = prefersReduced ? 160 : EXIT_MS;

    const beginExit = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      setPhase("exiting");
      goneTimerRef.current = window.setTimeout(() => {
        setPhase("gone");
      }, exitDur);
    };

    exitTimerRef.current = window.setTimeout(beginExit, hold);

    // Hard safety guard so splash never blocks the app even under heavy throttling
    const safetyTimer = window.setTimeout(beginExit, MAX_WAIT_MS);

    return () => {
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      if (goneTimerRef.current !== null) window.clearTimeout(goneTimerRef.current);
      window.clearTimeout(safetyTimer);
    };
  }, []);

  if (phase === "gone") return null;

  const isExiting = phase === "exiting";

  return (
    <div
      id="cb-launch-splash"
      role="status"
      aria-label="Loading Code Blue ECG"
      aria-live="polite"
      onClick={() => {
        if (startedRef.current) return;
        startedRef.current = true;
        setPhase("exiting");
        goneTimerRef.current = window.setTimeout(() => setPhase("gone"), EXIT_MS);
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        width: "100vw",
        height: "100dvh",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        userSelect: "none",
        WebkitUserSelect: "none",
        touchAction: "none",
        background:
          "radial-gradient(ellipse 85% 75% at 50% 42%, #F7F8FB 0%, #EFF2F6 54%, #E6EBF1 100%)",
        opacity: isExiting ? 0 : 1,
        transform: isExiting ? "scale(1.035)" : "scale(1)",
        transition: `opacity ${EXIT_MS}ms cubic-bezier(0.22, 1, 0.36, 1), transform ${EXIT_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
        pointerEvents: isExiting ? "none" : "auto",
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
        paddingLeft: "env(safe-area-inset-left)",
        paddingRight: "env(safe-area-inset-right)",
      }}
    >
      {/* Subtle smoky luminous aura behind the floating emblem */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          width: "clamp(260px, 64vw, 440px)",
          height: "clamp(260px, 64vw, 440px)",
          borderRadius: "9999px",
          background:
            "radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(226,232,240,0.42) 48%, rgba(226,232,240,0) 72%)",
          pointerEvents: "none",
        }}
      />

      {/* Centered Floating Logo Stage */}
      <div
        className="cb-splash-stage"
        style={{
          position: "relative",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          className="cb-splash-float"
          style={{
            position: "relative",
            width: "clamp(132px, 34vw, 198px)",
            height: "clamp(132px, 34vw, 198px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            willChange: "transform",
          }}
        >
          <img
            src="/icon-512.png"
            alt="Code Blue Bank"
            width={512}
            height={512}
            draggable={false}
            decoding="sync"
            fetchPriority="high"
            style={{
              width: "100%",
              height: "100%",
              objectFit: "contain",
              mixBlendMode: "multiply",
              WebkitMaskImage:
                "radial-gradient(closest-side, #000 76%, rgba(0,0,0,0.92) 88%, transparent 100%)",
              maskImage:
                "radial-gradient(closest-side, #000 76%, rgba(0,0,0,0.92) 88%, transparent 100%)",
              filter: "contrast(1.03) saturate(1.04)",
              pointerEvents: "none",
            }}
          />
        </div>

        {/* Soft ambient floating shadow beneath the emblem */}
        <div
          aria-hidden="true"
          className="cb-splash-shadow"
          style={{
            marginTop: "clamp(8px, 1.8vh, 16px)",
            width: "clamp(72px, 18vw, 114px)",
            height: "12px",
            borderRadius: "9999px",
            background:
              "radial-gradient(ellipse at center, rgba(15, 23, 42, 0.16) 0%, rgba(15, 23, 42, 0.05) 55%, rgba(15, 23, 42, 0) 78%)",
            filter: "blur(3px)",
            pointerEvents: "none",
          }}
        />
      </div>

      {/* Native-app style subtle bottom brand signature */}
      <div
        style={{
          position: "absolute",
          bottom: "max(26px, calc(env(safe-area-inset-bottom) + 18px))",
          left: 0,
          right: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "2px",
          pointerEvents: "none",
        }}
      >
        <span
          style={{
            fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            fontSize: "10px",
            fontWeight: 600,
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "#94A3B8",
          }}
        >
          CODE BLUE BANK
        </span>
        <span
          style={{
            fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
            fontSize: "12px",
            fontWeight: 700,
            letterSpacing: "0.14em",
            textTransform: "uppercase",
            color: "#475569",
          }}
        >
          ECG &amp; Clinical AI
        </span>
      </div>
    </div>
  );
}
