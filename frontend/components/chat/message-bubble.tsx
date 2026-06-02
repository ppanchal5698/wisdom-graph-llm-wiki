"use client";

import { Bot, Brain, CircleDollarSign, Clock, Repeat, User } from "lucide-react";
import Image from "next/image";
import { memo } from "react";

import { Markdown } from "@/components/common/markdown";
import { StreamingCursor } from "@/components/common/streaming-cursor";
import type { ChatMessage } from "@/lib/console-store";
import { formatClock, formatCost, formatCount, formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

function ResultFooter({ result }: { result: NonNullable<ChatMessage["result"]> }) {
  const isError = result.subtype !== "success" || (result.errors?.length ?? 0) > 0;
  const latency = result.latency;
  return (
    <div className="text-muted-foreground mt-2 space-y-2 border-t pt-2 text-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 font-medium",
            isError
              ? "bg-destructive/10 text-destructive"
              : "bg-success/10 text-success",
          )}
        >
          {result.subtype}
        </span>
        {result.durationMs != null && (
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {formatDuration(result.durationMs)}
          </span>
        )}
        {result.turns != null && (
          <span className="flex items-center gap-1">
            <Repeat className="size-3" />
            {formatCount(result.turns)} turns
          </span>
        )}
        {result.costUsd != null && (
          <span className="flex items-center gap-1">
            <CircleDollarSign className="size-3" />
            {formatCost(result.costUsd)}
          </span>
        )}
        {result.errors?.map((err, i) => (
          <span key={i} className="text-destructive">
            {err}
          </span>
        ))}
      </div>
      {latency && (
        <div className="flex flex-wrap items-center gap-2">
          {latency.promptBuildMs != null && (
            <span className="bg-muted rounded px-1.5 py-0.5">
              prompt {formatDuration(latency.promptBuildMs)}
            </span>
          )}
          {latency.spawnMs != null && (
            <span className="bg-muted rounded px-1.5 py-0.5">
              spawn {formatDuration(latency.spawnMs)}
            </span>
          )}
          {latency.firstTokenMs != null && (
            <span className="bg-muted rounded px-1.5 py-0.5">
              first token {formatDuration(latency.firstTokenMs)}
            </span>
          )}
          {latency.deterministicAuditMs != null && (
            <span className="bg-muted rounded px-1.5 py-0.5">
              audit {formatDuration(latency.deterministicAuditMs)}
            </span>
          )}
          {latency.totalBridgeMs != null && (
            <span className="bg-muted rounded px-1.5 py-0.5">
              bridge {formatDuration(latency.totalBridgeMs)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function ThinkingBubble({
  thinkingText,
  streaming,
}: {
  thinkingText: string;
  streaming?: boolean;
}) {
  if (!thinkingText) {
    return null;
  }

  return (
    <div
      className="flex w-full gap-3"
    >
      <div className="bg-accent text-accent-foreground mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg">
        <Brain className="size-4" />
      </div>
      <div className="bg-muted/25 min-w-0 max-w-[min(46rem,85%)] rounded-2xl border px-4 py-3 shadow-sm">
        <div className="text-muted-foreground mb-2 flex items-center gap-1.5 text-xs font-medium">
          <Brain className="size-3" />
          Thinking
          {streaming && <StreamingCursor />}
        </div>
        <div className="max-h-48 overflow-y-auto pr-2">
          <p className="text-muted-foreground whitespace-pre-wrap font-mono text-[11px] leading-relaxed">
            {thinkingText}
          </p>
        </div>
      </div>
    </div>
  );
}

function MessageBubbleComponent({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";
  const isEmpty = !message.text && !message.images?.length;
  const showAnswerBubble =
    isUser ||
    Boolean(message.text) ||
    Boolean(message.images?.length) ||
    Boolean(message.result) ||
    !message.thinkingText;

  return (
    <>
      {!isUser && (
        <ThinkingBubble
          thinkingText={message.thinkingText ?? ""}
          streaming={message.streaming}
        />
      )}

      {showAnswerBubble && (
        <div
          className={cn(
            "flex w-full gap-3",
            isUser ? "flex-row-reverse" : "flex-row",
          )}
        >
          <div
            className={cn(
              "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg",
              isUser
                ? "bg-primary/15 text-primary"
                : "bg-accent text-accent-foreground",
            )}
          >
            {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
          </div>

          <div
            className={cn(
              "min-w-0 max-w-[min(46rem,85%)] rounded-2xl border px-4 py-3 shadow-sm",
              isUser
                ? "bg-primary/10 border-primary/20"
                : "bg-card/70 glass",
            )}
          >
            {message.images && message.images.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {message.images.map((img) => (
                  <Image
                    key={img.name}
                    src={`data:${img.mediaType};base64,${img.dataBase64}`}
                    alt={img.name}
                    width={160}
                    height={160}
                    unoptimized
                    className="h-20 w-auto rounded-lg border object-cover"
                  />
                ))}
              </div>
            )}

            {isUser ? (
              <p className="text-sm whitespace-pre-wrap [word-break:break-word]">
                {message.text}
              </p>
            ) : (
              message.streaming ? (
                <p className="text-sm whitespace-pre-wrap [word-break:break-word]">
                  {message.text}
                </p>
              ) : (
                <Markdown content={message.text || "_No response_"} />
              )
            )}

            {message.streaming && isEmpty && (
              <span className="text-muted-foreground inline-flex items-center gap-1 text-sm">
                Thinking
                <StreamingCursor />
              </span>
            )}
            {message.streaming && !isEmpty && <StreamingCursor />}

            {message.result && <ResultFooter result={message.result} />}

            <div className="text-muted-foreground/70 mt-1 text-[10px]">
              {formatClock(message.createdAt)}
            </div>
          </div>
        </div>
        )}
    </>
  );
}

export const MessageBubble = memo(MessageBubbleComponent);
