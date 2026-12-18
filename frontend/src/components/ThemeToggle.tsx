"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

const STORAGE_KEY = "nonegaran-theme";

const subscribeNoop = () => () => {};

function readInitialTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "dark" || stored === "light") return stored;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export default function ThemeToggle() {
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );
  const [theme, setTheme] = useState<"light" | "dark">(readInitialTheme);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    window.localStorage.setItem(STORAGE_KEY, next);
  }

  if (!mounted) {
    return (
      <div
        className="w-16 h-8 rounded-full border border-[var(--hairline)]"
        aria-hidden
      />
    );
  }

  const isDark = theme === "dark";

  return (
    <button
      onClick={toggle}
      aria-pressed={isDark}
      aria-label={isDark ? "تغییر به حالت روز" : "تغییر به حالت شب"}
      className={[
        "relative flex w-16 h-8 p-1 rounded-full cursor-pointer",
        "transition-all duration-300 border",
        isDark
          ? "bg-[var(--color-ink)] border-[var(--hairline)]"
          : "bg-[var(--surface-raised)] border-[var(--hairline)]",
      ].join(" ")}
      style={{ direction: "ltr" }}
    >
      <span className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center w-5 h-5 pointer-events-none">
        <Moon
          className={[
            "w-3.5 h-3.5 transition-colors duration-300",
            isDark ? "text-[var(--accent)]" : "text-[var(--text-muted)]",
          ].join(" ")}
          strokeWidth={1.5}
        />
      </span>

      <span className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center justify-center w-5 h-5 pointer-events-none">
        <Sun
          className={[
            "w-3.5 h-3.5 transition-colors duration-300",
            isDark ? "text-[var(--text-muted)]" : "text-[var(--accent)]",
          ].join(" ")}
          strokeWidth={1.5}
        />
      </span>

      <span
        className={[
          "absolute top-1 w-6 h-6 rounded-full transition-all duration-300",
          "shadow-sm flex items-center justify-center",
          "bg-[var(--accent)]",
          isDark ? "right-1" : "left-1",
        ].join(" ")}
      >
        {isDark ? (
          <Moon
            className="w-3.5 h-3.5 text-[var(--color-ink)]"
            strokeWidth={2}
          />
        ) : (
          <Sun className="w-3.5 h-3.5 text-white" strokeWidth={2} />
        )}
      </span>
    </button>
  );
}
