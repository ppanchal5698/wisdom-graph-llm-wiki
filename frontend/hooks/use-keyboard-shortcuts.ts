"use client";

import { useEffect } from "react";

import { useConsole } from "@/hooks/use-console-store";
import type { ConsoleView } from "@/lib/console-store";

const VIEW_ORDER: ConsoleView[] = [
  "chat",
  "dashboard",
  "vault",
  "graph",
  "sessions",
  "automations",
  "settings",
];

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  return (
    tag === "input" ||
    tag === "textarea" ||
    tag === "select" ||
    target.isContentEditable
  );
}

/**
 * Global keyboard shortcuts for the console:
 *  - Cmd/Ctrl+K  toggle command bar
 *  - Cmd/Ctrl+B  toggle left rail
 *  - Cmd/Ctrl+I  toggle inspector
 *  - Cmd/Ctrl+1..7  jump to view
 */
export function useKeyboardShortcuts(): void {
  const { state, dispatch } = useConsole();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;

      const key = event.key.toLowerCase();

      if (key === "k") {
        event.preventDefault();
        dispatch({ type: "set_command_bar", open: !state.ui.commandBarOpen });
        return;
      }

      // Don't steal single-letter combos while typing.
      if (isEditableTarget(event.target)) return;

      if (key === "b") {
        event.preventDefault();
        dispatch({ type: "set_left_rail", open: !state.ui.leftRailOpen });
        return;
      }

      if (key === "i") {
        event.preventDefault();
        dispatch({ type: "set_right_rail", open: !state.ui.rightRailOpen });
        return;
      }

      const numeric = Number.parseInt(event.key, 10);
      if (!Number.isNaN(numeric) && numeric >= 1 && numeric <= VIEW_ORDER.length) {
        event.preventDefault();
        dispatch({ type: "set_view", view: VIEW_ORDER[numeric - 1] });
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dispatch, state.ui.commandBarOpen, state.ui.leftRailOpen, state.ui.rightRailOpen]);
}
