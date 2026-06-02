"use client";

import type { LucideIcon } from "lucide-react";
import {
    FileText,
    FolderOpen,
    ImageIcon,
    Link2,
    RefreshCw,
    TriangleAlert,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useConsole } from "@/hooks/use-console-store";
import { formatCost, formatCount } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fetchVaultStats, type VaultStats } from "@/lib/vault-client";

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="glass rounded-2xl border p-4">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "grid size-8 place-items-center rounded-lg",
            accent ?? "bg-primary/15 text-primary",
          )}
        >
          <Icon className="size-4" />
        </span>
        <span className="text-muted-foreground text-xs font-medium">{label}</span>
      </div>
      <p className="mt-2 text-2xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export function DashboardView() {
  const { state } = useConsole();
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setStats(await fetchVaultStats());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load stats");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl space-y-6 p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Dashboard</h2>
            <p className="text-muted-foreground text-sm">
              Vault health and session activity.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            onClick={() => void load()}
          >
            <RefreshCw className="size-3.5" />
            Refresh
          </Button>
        </div>

        {error && <p className="text-destructive text-sm">{error}</p>}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <StatCard
            icon={FolderOpen}
            label="Sources"
            value={formatCount(stats?.sources ?? 0)}
          />
          <StatCard
            icon={FileText}
            label="Pages"
            value={formatCount(stats?.pages ?? 0)}
            accent="bg-chart-2/15 text-chart-2"
          />
          <StatCard
            icon={ImageIcon}
            label="Attachments"
            value={formatCount(stats?.attachments ?? 0)}
            accent="bg-chart-4/15 text-chart-4"
          />
          <StatCard
            icon={Link2}
            label="Links"
            value={formatCount(stats?.links ?? 0)}
            accent="bg-success/15 text-success"
          />
          <StatCard
            icon={TriangleAlert}
            label="Orphans"
            value={formatCount(stats?.orphans ?? 0)}
            accent={cn(
              (stats?.orphans ?? 0) > 0
                ? "bg-warning/15 text-warning"
                : "bg-muted text-muted-foreground",
            )}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <section className="glass rounded-2xl border p-5">
            <h3 className="mb-3 text-sm font-medium">Recent activity</h3>
            {stats && stats.recent.length > 0 ? (
              <ul className="space-y-2.5">
                {stats.recent.map((entry, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm">
                    <span className="bg-primary mt-1.5 size-1.5 shrink-0 rounded-full" />
                    <div className="min-w-0">
                      <p className="font-medium">{entry.operation}</p>
                      {entry.subject && (
                        <p className="text-muted-foreground truncate text-xs">
                          {entry.subject}
                        </p>
                      )}
                    </div>
                    <span className="text-muted-foreground ml-auto shrink-0 text-xs">
                      {entry.date}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">No log entries yet.</p>
            )}
          </section>

          <section className="glass rounded-2xl border p-5">
            <h3 className="mb-3 text-sm font-medium">Most linked pages</h3>
            {stats && stats.topPages.length > 0 ? (
              <ul className="space-y-2">
                {stats.topPages.map((page) => (
                  <li
                    key={page.id}
                    className="flex items-center gap-3 text-sm"
                  >
                    <FileText className="text-chart-2 size-3.5 shrink-0" />
                    <span className="truncate">{page.title}</span>
                    <span className="text-muted-foreground ml-auto shrink-0 text-xs tabular-nums">
                      {page.inbound} in
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">No pages yet.</p>
            )}
          </section>
        </div>

        <section className="glass rounded-2xl border p-5">
          <h3 className="mb-3 text-sm font-medium">This session</h3>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div>
              <p className="text-muted-foreground text-xs">Runs</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatCount(state.stats.runs)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Turns</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatCount(state.stats.totalTurns)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Cost</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatCost(state.stats.totalCostUsd)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">Messages</p>
              <p className="text-lg font-semibold tabular-nums">
                {formatCount(state.messages.length)}
              </p>
            </div>
          </div>
          <p className="text-muted-foreground/70 mt-3 text-[11px]">
            Connection {state.connection}
          </p>
        </section>
      </div>
    </div>
  );
}
