"use client";

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

export const SKINS = ["cockpit", "aurora", "nebula", "ember", "mono"] as const;
export type Skin = (typeof SKINS)[number];

export const SKIN_LABELS: Record<Skin, string> = {
  cockpit: "Cockpit",
  aurora: "Aurora",
  nebula: "Nebula",
  ember: "Ember",
  mono: "Mono",
};

const STORAGE_KEY = "llm-wiki:skin";
const DEFAULT_SKIN: Skin = "cockpit";

interface SkinContextValue {
  skin: Skin;
  setSkin: (skin: Skin) => void;
  skins: readonly Skin[];
}

const SkinContext = createContext<SkinContextValue | null>(null);

function applySkin(skin: Skin) {
  const root = document.documentElement;
  if (skin === "cockpit") {
    root.removeAttribute("data-skin");
  } else {
    root.setAttribute("data-skin", skin);
  }
}

/**
 * Colour-skin provider. Skins recolour the accent/glow hue on top of the
 * next-themes light/dark base by toggling a `data-skin` attribute on <html>.
 * Persists the choice to localStorage and re-applies it on mount.
 */
export function SkinProvider({ children }: { children: React.ReactNode }) {
  const [skin, setSkinState] = useState<Skin>(DEFAULT_SKIN);

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) as Skin | null;
    if (stored && SKINS.includes(stored)) {
      setSkinState(stored);
      applySkin(stored);
    }
  }, []);

  const setSkin = useCallback((next: Skin) => {
    setSkinState(next);
    applySkin(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage may be unavailable; skin still applies for the session */
    }
  }, []);

  const value = useMemo<SkinContextValue>(
    () => ({ skin, setSkin, skins: SKINS }),
    [skin, setSkin],
  );

  return <SkinContext.Provider value={value}>{children}</SkinContext.Provider>;
}

export function useSkin(): SkinContextValue {
  const ctx = useContext(SkinContext);
  if (!ctx) {
    throw new Error("useSkin must be used within a SkinProvider");
  }
  return ctx;
}
