"use client";

import type {
    VaultFile,
    VaultGraph,
    VaultStats,
    VaultTreeNode,
} from "@/lib/vault-api";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export function fetchVaultTree(): Promise<{ tree: VaultTreeNode[] }> {
  return getJson("/api/vault/tree");
}

export function fetchVaultFile(path: string): Promise<VaultFile> {
  return getJson(`/api/vault/file?path=${encodeURIComponent(path)}`);
}

export function fetchVaultGraph(): Promise<VaultGraph> {
  return getJson("/api/vault/graph");
}

export function fetchVaultStats(): Promise<VaultStats> {
  return getJson("/api/vault/stats");
}

export type {
    GraphLink,
    GraphNode,
    LogEntry, VaultFile,
    VaultGraph,
    VaultStats,
    VaultTreeNode
} from "@/lib/vault-api";
