"use client";

import {
    ChevronDown,
    CornerDownLeft,
    Cpu,
    ImagePlus,
    ShieldCheck,
    Square,
    X,
} from "lucide-react";
import {
    useCallback,
    useEffect,
    useRef,
    useState,
    type ChangeEvent,
    type KeyboardEvent,
} from "react";
import { toast } from "sonner";

import { AttachmentTray } from "@/components/chat/attachment-tray";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useConsole } from "@/hooks/use-console-store";
import { cn } from "@/lib/utils";
import type { ImageAttachment, PermissionMode } from "@/lib/ws-protocol";

const PERMISSION_MODES: { value: PermissionMode; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "acceptEdits", label: "Accept edits" },
  { value: "plan", label: "Plan only" },
  { value: "bypassPermissions", label: "Bypass" },
];

function fileToAttachment(file: File): Promise<ImageAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve({ name: file.name, mediaType: file.type, dataBase64: base64 });
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function Composer() {
  const { state, dispatch, bridge } = useConsole();
  const [text, setText] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const model = state.options.model;
  const permissionMode = state.options.permissionMode ?? "default";

  const autoGrow = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, []);

  useEffect(autoGrow, [text, autoGrow]);

  const onPickFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    for (const file of files) {
      if (!file.type.startsWith("image/")) continue;
      try {
        const attachment = await fileToAttachment(file);
        dispatch({ type: "add_attachment", attachment });
      } catch {
        toast.error(`Could not read ${file.name}`);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const canSend =
    (text.trim().length > 0 || state.attachments.length > 0) && !state.running;

  const send = () => {
    if (!canSend) return;
    const trimmed = text.trim();
    const images = state.attachments.length ? state.attachments : undefined;
    const resumeSessionId = state.pendingResumeSessionId ?? undefined;

    const id = bridge.sendMessage({
      text: trimmed,
      options: state.options,
      images,
      resumeSessionId,
    });

    dispatch({
      type: "send_user_message",
      message: {
        id,
        role: "user",
        text: trimmed,
        images,
        createdAt: Date.now(),
        resumeSessionId,
      },
    });
    setText("");
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      send();
    }
  };

  const setPermission = (value: PermissionMode) => {
    dispatch({ type: "set_options", options: { permissionMode: value } });
    bridge.setOptions({ permissionMode: value });
  };

  const setModel = (value: string | undefined) => {
    dispatch({ type: "set_options", options: { model: value } });
    bridge.setOptions({ model: value });
  };

  return (
    <div className="glass-strong rounded-2xl border p-2 shadow-lg">
      {state.pendingResumeSessionId && (
        <div className="text-muted-foreground mb-2 flex items-center gap-2 px-1 text-[11px]">
          <span className="bg-primary/10 text-primary rounded-full px-2 py-0.5 font-medium">
            Resuming {state.pendingResumeSessionId.slice(0, 8)}
          </span>
          <button
            type="button"
            className="hover:text-foreground"
            onClick={() => dispatch({ type: "set_resume", sessionId: null })}
            aria-label="Cancel resume"
          >
            <X className="size-3" />
          </button>
        </div>
      )}

      <AttachmentTray
        attachments={state.attachments}
        onRemove={(name) => dispatch({ type: "remove_attachment", name })}
      />

      <textarea
        ref={textareaRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        placeholder="Ask the wiki, ingest a source, or run a lint…"
        className="placeholder:text-muted-foreground max-h-55 min-h-11 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none"
      />

      <div className="flex items-center gap-1.5 px-1 pt-1">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={onPickFiles}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label="Attach image"
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus className="size-4" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs">
              <Cpu className="size-3.5" />
              <span className="max-w-32 truncate">{model ?? "Model"}</span>
              <ChevronDown className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
            <DropdownMenuLabel className="text-xs">Ollama models</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuCheckboxItem
              checked={!model}
              onCheckedChange={() => setModel(undefined)}
            >
              Default
            </DropdownMenuCheckboxItem>
            {state.models.map((m) => (
              <DropdownMenuCheckboxItem
                key={m.name}
                checked={model === m.name}
                onCheckedChange={() => setModel(m.name)}
              >
                {m.name}
              </DropdownMenuCheckboxItem>
            ))}
            {state.models.length === 0 && (
              <div className="text-muted-foreground px-2 py-1.5 text-xs">
                No models reported
              </div>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs">
              <ShieldCheck className="size-3.5" />
              <span className="capitalize">{permissionMode}</span>
              <ChevronDown className="size-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel className="text-xs">Permission mode</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuRadioGroup
              value={permissionMode}
              onValueChange={(v) => setPermission(v as PermissionMode)}
            >
              {PERMISSION_MODES.map((mode) => (
                <DropdownMenuRadioItem key={mode.value} value={mode.value}>
                  {mode.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-muted-foreground hidden items-center gap-1 text-[10px] sm:flex">
            <kbd className="bg-muted rounded px-1">⌘</kbd>
            <kbd className="bg-muted rounded px-1">↵</kbd>
          </span>
          {state.running ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              className="h-8 gap-1.5"
              onClick={() => bridge.stop("user")}
            >
              <Square className="size-3.5" />
              Stop
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              className={cn("h-8 gap-1.5", !canSend && "opacity-60")}
              disabled={!canSend}
              onClick={send}
            >
              Send
              <CornerDownLeft className="size-3.5" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
