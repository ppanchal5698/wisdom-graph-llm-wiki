"use client";

import { Link2, Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useConsole } from "@/hooks/use-console-store";
import { cn } from "@/lib/utils";

const PHASE_COLOR: Record<string, string> = {
  start: "text-warning",
  progress: "text-chart-2",
  done: "text-success",
  error: "text-destructive",
};

export function WebClip() {
  const { state, bridge } = useConsole();
  const [url, setUrl] = useState("");
  const [autoIngest, setAutoIngest] = useState(true);

  const clips = Object.values(state.clips).sort((a, b) => b.updatedAt - a.updatedAt);

  const submit = () => {
    const trimmed = url.trim();
    if (!trimmed) return;
    try {
      // Validate scheme; throws on invalid input.
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new Error("unsupported scheme");
      }
    } catch {
      toast.error("Enter a valid http(s) URL");
      return;
    }
    bridge.webClip(trimmed, autoIngest);
    toast.message("Web-clip queued", { description: trimmed });
    setUrl("");
  };

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="flex items-center gap-2">
        <Link2 className="text-primary size-4" />
        <h3 className="text-sm font-medium">Web clip</h3>
      </div>
      <p className="text-muted-foreground text-xs">
        Fetch a web page into the vault as a source, then optionally ingest it.
      </p>

      <div className="flex gap-2">
        <Input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="https://example.com/article"
          className="h-9"
        />
        <Button className="h-9" onClick={submit} disabled={!url.trim()}>
          Clip
        </Button>
      </div>

      <div className="flex items-center gap-2">
        <Switch
          id="auto-ingest"
          checked={autoIngest}
          onCheckedChange={setAutoIngest}
        />
        <Label htmlFor="auto-ingest" className="text-xs">
          Auto-ingest after clipping
        </Label>
      </div>

      {clips.length > 0 && (
        <ul className="space-y-1.5 border-t pt-2">
          {clips.slice(0, 5).map((clip) => (
            <li key={clip.id} className="flex items-center gap-2 text-xs">
              {clip.phase !== "done" && clip.phase !== "error" ? (
                <Loader2 className="text-primary size-3 animate-spin" />
              ) : (
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    clip.phase === "done" ? "bg-success" : "bg-destructive",
                  )}
                />
              )}
              <span className={cn("shrink-0 font-medium", PHASE_COLOR[clip.phase])}>
                {clip.phase}
              </span>
              <span className="text-muted-foreground truncate">{clip.message}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
