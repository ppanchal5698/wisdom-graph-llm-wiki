"use client";

import { Activity, FileCog, ListTree, Workflow } from "lucide-react";

import { AgentTimeline } from "@/components/chat/agent-timeline";
import { TraceFeed } from "@/components/chat/trace-feed";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useConsole } from "@/hooks/use-console-store";
import type { InspectorTab } from "@/lib/console-store";
import { formatCost, formatCount, formatDuration } from "@/lib/format";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 py-1.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground max-w-[60%] truncate text-right font-medium">
        {value}
      </span>
    </div>
  );
}

function SessionTab() {
  const { state } = useConsole();
  const session = state.session;
  const stats = state.stats;

  return (
    <div className="space-y-4 p-3">
      <section>
        <h4 className="text-muted-foreground mb-1 text-[11px] font-semibold tracking-wider uppercase">
          Session
        </h4>
        <div className="divide-border/60 divide-y">
          <Row
            label="Session ID"
            value={
              session?.sessionId ? (
                <span className="font-mono">{session.sessionId.slice(0, 12)}</span>
              ) : (
                "—"
              )
            }
          />
          <Row label="Model" value={session?.model ?? state.options.model ?? "—"} />
          <Row
            label="Permission"
            value={
              session?.permissionMode ?? state.options.permissionMode ?? "default"
            }
          />
          <Row label="Working dir" value={session?.cwd ?? "—"} />
        </div>
      </section>

      <section>
        <h4 className="text-muted-foreground mb-1 text-[11px] font-semibold tracking-wider uppercase">
          Run stats
        </h4>
        <div className="divide-border/60 divide-y">
          <Row label="Runs" value={formatCount(stats.runs)} />
          <Row label="Total turns" value={formatCount(stats.totalTurns)} />
          <Row label="Total cost" value={formatCost(stats.totalCostUsd)} />
          <Row
            label="Last duration"
            value={
              stats.lastDurationMs != null
                ? formatDuration(stats.lastDurationMs)
                : "—"
            }
          />
        </div>
      </section>

      {session?.tools && session.tools.length > 0 && (
        <section>
          <h4 className="text-muted-foreground mb-1.5 text-[11px] font-semibold tracking-wider uppercase">
            Tools
          </h4>
          <div className="flex flex-wrap gap-1">
            {session.tools.map((tool) => (
              <Badge
                key={tool}
                variant="secondary"
                className="font-mono text-[10px]"
              >
                {tool}
              </Badge>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const TABS: { value: InspectorTab; label: string; icon: typeof Activity }[] = [
  { value: "session", label: "Session", icon: FileCog },
  { value: "events", label: "Tools", icon: Workflow },
  { value: "trace", label: "Trace", icon: ListTree },
];

export function RightInspector() {
  const { state, dispatch } = useConsole();
  const tab =
    state.ui.inspectorTab === "options" ? "session" : state.ui.inspectorTab;

  return (
    <aside className="bg-sidebar/40 flex h-full flex-col">
      <div className="flex h-10 items-center gap-2 border-b px-3">
        <Activity className="text-muted-foreground size-3.5" />
        <span className="text-xs font-medium tracking-wide">Inspector</span>
        {state.running && (
          <span className="bg-primary ml-auto size-1.5 animate-pulse rounded-full" />
        )}
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) =>
          dispatch({ type: "set_inspector_tab", tab: v as InspectorTab })
        }
        className="flex min-h-0 flex-1 flex-col"
      >
        <TabsList className="mx-3 mt-2 grid grid-cols-3">
          {TABS.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="gap-1.5 text-xs">
              <Icon className="size-3.5" />
              {label}
            </TabsTrigger>
          ))}
        </TabsList>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <TabsContent value="session" className="m-0">
            <SessionTab />
          </TabsContent>
          <TabsContent value="events" className="m-0">
            <AgentTimeline />
          </TabsContent>
          <TabsContent value="trace" className="m-0">
            <TraceFeed />
          </TabsContent>
        </div>
      </Tabs>
    </aside>
  );
}
