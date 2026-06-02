"use client";

import { AppShell } from "@/components/console/app-shell";
import { ConsoleStoreProvider } from "@/hooks/use-console-store";

/**
 * Root client surface. Provides the console store + live bridge and renders the
 * multi-panel mission-control shell.
 */
export function Console() {
  return (
    <ConsoleStoreProvider>
      <AppShell />
    </ConsoleStoreProvider>
  );
}
