"use client";

import {
    createContext,
    useContext,
    useMemo,
    useReducer,
    type ReactNode,
} from "react";

import { useBridge, type BridgeApi } from "@/hooks/use-bridge";
import {
    consoleReducer,
    initialConsoleState,
    type ConsoleAction,
    type ConsoleState,
} from "@/lib/console-store";

interface ConsoleContextValue {
  state: ConsoleState;
  dispatch: (action: ConsoleAction) => void;
  bridge: BridgeApi;
}

const ConsoleContext = createContext<ConsoleContextValue | null>(null);

/**
 * Top-level provider that wires the reducer-backed console store to the live
 * WebSocket bridge. Everything below can read state and issue actions/commands.
 */
export function ConsoleStoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(consoleReducer, initialConsoleState);
  const bridge = useBridge(dispatch);

  const value = useMemo<ConsoleContextValue>(
    () => ({ state, dispatch, bridge }),
    [state, bridge],
  );

  return (
    <ConsoleContext.Provider value={value}>{children}</ConsoleContext.Provider>
  );
}

export function useConsole(): ConsoleContextValue {
  const ctx = useContext(ConsoleContext);
  if (!ctx) {
    throw new Error("useConsole must be used within a ConsoleStoreProvider");
  }
  return ctx;
}

/** Convenience selector hook for components that only need state slices. */
export function useConsoleState(): ConsoleState {
  return useConsole().state;
}
