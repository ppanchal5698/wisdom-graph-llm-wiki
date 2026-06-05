"use client";

import {
    ChevronRight,
    File,
    FileText,
    FolderClosed,
    FolderOpen,
    Image as ImageIcon,
    RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Markdown } from "@/components/common/markdown";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
    fetchVaultFile,
    fetchVaultTree,
    type VaultFile,
    type VaultTreeNode,
} from "@/lib/vault-client";

function FileIcon({ name }: { name: string }) {
  if (name.endsWith(".md")) return <FileText className="size-3.5 text-chart-2" />;
  if (/\.(png|jpe?g|gif|webp|svg)$/i.test(name))
    return <ImageIcon className="size-3.5 text-chart-4" />;
  return <File className="text-muted-foreground size-3.5" />;
}

function TreeItem({
  node,
  depth,
  selected,
  onSelect,
}: {
  node: VaultTreeNode;
  depth: number;
  selected: string | null;
  onSelect: (node: VaultTreeNode) => void;
}) {
  const [open, setOpen] = useState(depth < 1);

  if (node.type === "dir") {
    return (
      <li>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="hover:bg-accent/50 flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs"
          style={{ paddingLeft: depth * 12 + 8 }}
        >
          <ChevronRight
            className={cn(
              "text-muted-foreground size-3 transition-transform",
              open && "rotate-90",
            )}
          />
          {open ? (
            <FolderOpen className="text-primary size-3.5" />
          ) : (
            <FolderClosed className="text-primary size-3.5" />
          )}
          <span className="truncate font-medium">{node.name}</span>
        </button>
        {open && node.children && node.children.length > 0 && (
          <ul>
            {node.children.map((child) => (
              <TreeItem
                key={child.path}
                node={child}
                depth={depth + 1}
                selected={selected}
                onSelect={onSelect}
              />
            ))}
          </ul>
        )}
      </li>
    );
  }

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(node)}
        className={cn(
          "hover:bg-accent/50 flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs",
          selected === node.path && "bg-primary/10 text-primary",
        )}
        style={{ paddingLeft: depth * 12 + 22 }}
      >
        <FileIcon name={node.name} />
        <span className="truncate">{node.name}</span>
      </button>
    </li>
  );
}

export function VaultBrowser() {
  const [tree, setTree] = useState<VaultTreeNode[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [file, setFile] = useState<VaultFile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTree = useCallback(async () => {
    try {
      const { tree } = await fetchVaultTree();
      setTree(tree);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load vault");
    }
  }, []);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  const openFile = useCallback(async (node: VaultTreeNode) => {
    setSelected(node.path);
    setError(null);
    if (!node.name.endsWith(".md")) {
      setFile(null);
      return;
    }
    setLoading(true);
    try {
      setFile(await fetchVaultFile(node.path));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to open file");
      setFile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  return (
    <div className="flex h-full">
      <div className="bg-sidebar/30 flex w-64 shrink-0 flex-col border-r">
        <div className="flex h-10 items-center justify-between border-b px-3">
          <span className="text-xs font-medium tracking-wide">Vault</span>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label="Refresh vault tree"
                onClick={() => void loadTree()}
              >
                <RefreshCw className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom">Refresh</TooltipContent>
          </Tooltip>
        </div>
        <div className="flex-1 overflow-y-auto p-1.5">
          {tree.length === 0 ? (
            <p className="text-muted-foreground p-3 text-xs">
              Vault is empty or not yet created.
            </p>
          ) : (
            <ul>
              {tree.map((node) => (
                <TreeItem
                  key={node.path}
                  node={node}
                  depth={0}
                  selected={selected}
                  onSelect={openFile}
                />
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="min-w-0 flex-1 overflow-y-auto">
        {loading && (
          <p className="text-muted-foreground p-6 text-sm">Loading…</p>
        )}
        {error && <p className="text-destructive p-6 text-sm">{error}</p>}
        {!loading && !error && file && (
          <article className="mx-auto max-w-3xl p-8">
            <div className="text-muted-foreground mb-4 flex items-center gap-2 text-xs">
              <FileText className="size-3.5" />
              <span className="font-mono">{file.path}</span>
              <span className="ml-auto">{formatBytes(file.size)}</span>
            </div>
            <Markdown content={file.content} />
          </article>
        )}
        {!loading && !error && !file && (
          <div className="text-muted-foreground flex h-full items-center justify-center text-sm">
            Select a markdown file to preview it.
          </div>
        )}
      </div>
    </div>
  );
}
