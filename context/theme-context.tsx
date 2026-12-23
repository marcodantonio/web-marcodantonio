"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { DARK_QUERY, resolveTheme, THEME_KEY, type Theme, type ThemePreference } from "@/lib/theme";

type ThemeContextType = {
  /** The theme on screen. */
  theme: Theme;
  /** What the visitor chose. "auto" follows the system. */
  preference: ThemePreference;
  setPreference: (next: ThemePreference) => void;
  /** A page with its own day and night gives its theme while the visitor chose "auto". Null gives it back. */
  lend: (theme: Theme | null) => void;
};

const ThemeContext = createContext<ThemeContextType | null>(null);
const CHANGE = "theme:change";

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);

    return stored === "light" || stored === "dark" ? stored : "auto";
  } catch {
    return "auto";
  }
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia(DARK_QUERY);

  media.addEventListener("change", onChange);
  window.addEventListener(CHANGE, onChange);
  window.addEventListener("storage", onChange);

  return () => {
    media.removeEventListener("change", onChange);
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const systemDark = () => window.matchMedia(DARK_QUERY).matches;

function setPreference(next: ThemePreference) {
  try {
    window.localStorage.setItem(THEME_KEY, next);
  } catch {
    // Without storage the choice cannot outlive this call, so "auto" stays.
  }

  window.dispatchEvent(new Event(CHANGE));
}

export default function ThemeContextProvider({ children }: { children: ReactNode }) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => "auto" as const);
  const dark = useSyncExternalStore(subscribe, systemDark, () => true);
  const [lent, lend] = useState<Theme | null>(null);
  const theme = (preference === "auto" && lent) || resolveTheme(preference, dark);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, preference, setPreference, lend }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (context === null) {
    throw new Error("useTheme must be used within a ThemeContextProvider");
  }

  return context;
}
