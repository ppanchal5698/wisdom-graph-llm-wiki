"use client";

import { Composer } from "@/components/chat/composer";
import { Conversation } from "@/components/chat/conversation";

export function ChatView() {
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <Conversation />
      </div>
      <div className="border-t p-3">
        <div className="mx-auto max-w-4xl">
          <Composer />
        </div>
      </div>
    </div>
  );
}
