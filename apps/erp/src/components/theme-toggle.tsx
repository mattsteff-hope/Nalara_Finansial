"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "nalara-theme";

// Track geometry — thumb travels from the left inset to (track width -
// thumb size - both insets), kept as constants so the JSX below and the
// spring animation agree on the same numbers.
const TRACK_WIDTH = 58;
const TRACK_HEIGHT = 32;
const THUMB_SIZE = 26;
const INSET = 3;
const TRAVEL = TRACK_WIDTH - THUMB_SIZE - INSET * 2;

/**
 * Dark-mode toggle for the dashboard topbar (Phase 25 redesign, user
 * request: "make the day and night transition button better"). Replaces
 * the old side-by-side emoji + plain switch with one sun/moon icon that
 * lives inside the sliding thumb itself and crossfades/rotates between
 * the two icons, a spring-driven slide instead of a linear CSS one, a
 * track that fades between a warm gold/cream "sky" and a deep spruce
 * "night" (Nalara's own Brand Book Vol. 02 colors, not arbitrary blue/amber),
 * and a couple of small stars that fade in once it's dark. Same
 * mechanism underneath: flips `.dark` on <html> and persists the choice
 * — see the anti-FOUC init script in the root layout for how that class
 * is set before first paint.
 */
export function ThemeToggle() {
  // Start `false` so server and client's first render match; the real
  // state is read from the DOM (already set by the init script) right
  // after mount, same pattern as LanguageProvider's post-mount read.
  const [isDark, setIsDark] = useState(false);
  // Stays false through that one corrective render so a returning
  // dark-mode user's first paint snaps straight to the right state
  // instead of visibly crossfading/sliding through the light one —
  // flips true a frame later so every *actual* click still animates.
  const [ready, setReady] = useState(false);

  // Reads the DOM rather than localStorage directly so it always agrees
  // with whatever the anti-FOUC init script already applied (including
  // its default-light fallback) — can't run during render since the
  // server has no `document`, hence the corrective post-mount effect
  // described above.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsDark(document.documentElement.classList.contains("dark"));
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const springTransition = ready ? { type: "spring" as const, stiffness: 480, damping: 30 } : { duration: 0 };
  const fadeTransition = ready ? { duration: 0.35, ease: "easeInOut" as const } : { duration: 0 };

  function toggle() {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Private browsing / storage disabled — the toggle still works for this page view.
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={isDark}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
      className="relative shrink-0 overflow-hidden rounded-full border border-white/15 shadow-inner outline-none transition-[border-color] duration-200 hover:border-white/30 focus-visible:ring-2 focus-visible:ring-white/60 active:scale-95"
      style={{ width: TRACK_WIDTH, height: TRACK_HEIGHT }}
    >
      {/* Sky/night backdrop — two stacked gradients crossfaded by opacity
          rather than an interpolated `background`, so the color itself
          animates smoothly instead of snapping between two gradient strings. */}
      <motion.span
        aria-hidden
        className="absolute inset-0"
        style={{ background: "linear-gradient(135deg, #ffe3a3 0%, #e0a343 45%, #f3f7f4 100%)" }}
        animate={{ opacity: isDark ? 0 : 1 }}
        transition={fadeTransition}
      />
      <motion.span
        aria-hidden
        className="absolute inset-0"
        style={{ background: "linear-gradient(135deg, #0b1411 0%, #121f1b 55%, #192b25 100%)" }}
        animate={{ opacity: isDark ? 1 : 0 }}
        transition={fadeTransition}
      />

      {/* A few stars, only ever visible once it's dark. */}
      {[
        { top: 7, left: 8, size: 2.5, delay: 0 },
        { top: 12, left: 20, size: 2, delay: 0.05 },
        { top: 6, left: 15, size: 1.5, delay: 0.1 },
      ].map((star, i) => (
        <motion.span
          key={i}
          aria-hidden
          className="absolute rounded-full bg-white"
          style={{ top: star.top, left: star.left, width: star.size, height: star.size }}
          animate={{ opacity: isDark ? 0.85 : 0 }}
          transition={ready ? { duration: 0.3, delay: 0.15 + star.delay } : { duration: 0 }}
        />
      ))}

      {/* The thumb — slides with a spring, icon inside crossfades + rotates. */}
      <motion.span
        aria-hidden
        className="absolute flex items-center justify-center rounded-full shadow-md"
        style={{ top: INSET, left: INSET, width: THUMB_SIZE, height: THUMB_SIZE, background: isDark ? "#192b25" : "#ffffff" }}
        animate={{ x: isDark ? TRAVEL : 0 }}
        transition={springTransition}
      >
        <AnimatePresence mode="wait" initial={false}>
          {isDark ? (
            <motion.span
              key="moon"
              initial={{ rotate: -80, opacity: 0, scale: 0.4 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: 80, opacity: 0, scale: 0.4 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="flex items-center justify-center"
            >
              <Moon className="size-[14px] text-[#e0a343]" fill="#e0a343" strokeWidth={0} />
            </motion.span>
          ) : (
            <motion.span
              key="sun"
              initial={{ rotate: 80, opacity: 0, scale: 0.4 }}
              animate={{ rotate: 0, opacity: 1, scale: 1 }}
              exit={{ rotate: -80, opacity: 0, scale: 0.4 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="flex items-center justify-center"
            >
              <Sun className="size-[14px] text-[#c88a2e]" strokeWidth={2.5} />
            </motion.span>
          )}
        </AnimatePresence>
      </motion.span>
    </button>
  );
}
