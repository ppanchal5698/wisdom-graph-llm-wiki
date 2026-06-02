"use client";

import { SessionList } from "@/components/sessions/session-list";

export function SessionsView() {
  return (
    <div className="mx-auto h-full w-full max-w-3xl p-6">
      <div className="mb-4">
        <h2 className="text-lg font-semibold">Sessions</h2>
        <p className="text-muted-foreground text-sm">
          Resume a previous Claude Code conversation. Selecting a session attaches
          it to your next message in chat.
        </p>
      </div>
      <SessionList />
    </div>
  );
}
