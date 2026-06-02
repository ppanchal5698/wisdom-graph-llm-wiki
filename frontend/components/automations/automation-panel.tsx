"use client";

import { Eye, Timer } from "lucide-react";

import { DocumentUpload } from "@/components/automations/document-upload";
import { WebClip } from "@/components/automations/web-clip";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { useConsole } from "@/hooks/use-console-store";

export function AutomationPanel() {
  const { state, bridge } = useConsole();
  const automation = state.automation;

  const watcherEnabled = automation?.watcherEnabled ?? false;
  const lintMinutes = automation?.scheduledLintMinutes ?? 0;

  const toggleWatcher = (enabled: boolean) =>
    bridge.setAutomation({ watcherEnabled: enabled });

  const setLint = (minutes: number) =>
    bridge.setAutomation({ scheduledLintMinutes: minutes });

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
      <section className="space-y-3 rounded-xl border p-4">
        <div className="flex items-center gap-2">
          <Eye className="text-primary size-4" />
          <h3 className="text-sm font-medium">Source watcher</h3>
          <Switch
            className="ml-auto"
            checked={watcherEnabled}
            onCheckedChange={toggleWatcher}
          />
        </div>
        <p className="text-muted-foreground text-xs">
          Auto-ingest new files dropped into{" "}
          <span className="font-mono">{automation?.sourcesPath ?? "vault/sources"}</span>
          .
        </p>
      </section>

      <section className="space-y-3 rounded-xl border p-4">
        <div className="flex items-center gap-2">
          <Timer className="text-primary size-4" />
          <h3 className="text-sm font-medium">Scheduled lint</h3>
          <span className="text-muted-foreground ml-auto text-xs tabular-nums">
            {lintMinutes === 0 ? "Off" : `every ${lintMinutes}m`}
          </span>
        </div>
        <p className="text-muted-foreground text-xs">
          Periodically audit the vault for contradictions, orphans and stale claims.
        </p>
        <div className="space-y-1.5">
          <Label className="text-xs">Interval (minutes, 0 = off)</Label>
          <Slider
            value={[lintMinutes]}
            min={0}
            max={120}
            step={5}
            onValueChange={([v]) => setLint(v)}
          />
        </div>
      </section>

      <WebClip />
      <DocumentUpload />
    </div>
  );
}
