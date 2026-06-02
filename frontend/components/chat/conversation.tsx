"use client";

import { motion } from "framer-motion";
import { AlertTriangle, Sparkles, X } from "lucide-react";
import { useEffect, useRef } from "react";

import { MessageBubble } from "@/components/chat/message-bubble";
import { useConsole } from "@/hooks/use-console-store";

const SUGGESTIONS = [
  "Summarize the PRD into the vault",
  "What are the success metrics for the RAG app?",
  "Lint the vault and list contradictions",
  "Ingest the latest sprint documents",
];

function EmptyState() {
  const { dispatch, bridge, state } = useConsole();

  const quickSend = (text: string) => {
    const id = bridge.sendMessage({ text, options: state.options });
    dispatch({
      type: "send_user_message",
      message: { id, role: "user", text, createdAt: Date.now() },
    });
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-6 p-8 text-center">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-primary/10 text-primary animate-float grid size-16 place-items-center rounded-3xl"
      >
        <Sparkles className="size-8" />
      </motion.div>
      <div className="space-y-1.5">
        <h2 className="text-gradient text-xl font-semibold">LLM Wiki Console</h2>
        <p className="text-muted-foreground max-w-md text-sm">
          Source-grounded Claude Code over a local bridge. Ask a question, ingest a
          source, or run a vault lint to get started.
        </p>
      </div>
      <div className="grid w-full max-w-lg gap-2 sm:grid-cols-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => quickSend(s)}
            className="hover:border-primary/40 hover:bg-accent/40 group rounded-xl border px-3 py-2.5 text-left text-sm transition-colors"
          >
            <span className="text-muted-foreground group-hover:text-foreground">
              {s}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Conversation() {
  const { state, dispatch } = useConsole();
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastMessage = state.messages[state.messages.length - 1];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [state.messages.length, lastMessage?.text, lastMessage?.thinkingText]);

  if (state.messages.length === 0) {
    return <EmptyState />;
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6">
        {state.error && (
          <div className="bg-destructive/10 border-destructive/30 text-destructive flex items-start gap-2 rounded-xl border px-3 py-2 text-sm">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span className="flex-1">{state.error}</span>
            <button
              type="button"
              onClick={() => dispatch({ type: "clear_error" })}
              aria-label="Dismiss error"
            >
              <X className="size-4" />
            </button>
          </div>
        )}
        {state.messages.map((message) => (
          <MessageBubble key={message.id + message.role} message={message} />
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
