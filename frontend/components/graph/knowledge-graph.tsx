"use client";

import { Maximize2, RefreshCw, RotateCcw, Scan } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { fetchVaultGraph, type GraphLink, type GraphNode } from "@/lib/vault-client";

interface SimNode extends GraphNode {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fx?: number;
  fy?: number;
  pinned?: boolean;
}

interface Viewport {
  x: number;
  y: number;
  k: number;
}

interface Dimensions {
  width: number;
  height: number;
  dpr: number;
}

interface PointerState {
  mode: "idle" | "node" | "pan";
  pointerId: number | null;
  node: SimNode | null;
  lastX: number;
  lastY: number;
  moved: boolean;
}

const GROUP_COLORS: Record<string, string> = {
  source: "#60a5fa",
  concept: "#34d399",
  entity: "#fbbf24",
  synthesis: "#f472b6",
  tag: "#22d3ee",
  index: "#a78bfa",
  page: "#94a3b8",
};

const GROUP_LABELS = [
  "source",
  "concept",
  "entity",
  "synthesis",
  "tag",
  "index",
  "page",
];

const MAX_SIMULATED_NODES = 300;
const MIN_ALPHA = 0.006;
const ALPHA_DECAY = 0.965;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 3.5;
const GOLDEN_ANGLE = 2.399963229728653;

function colorFor(group: string): string {
  return GROUP_COLORS[group] ?? GROUP_COLORS.page;
}

function weightFor(node: GraphNode): number {
  return node.inbound + node.outbound;
}

function radiusFor(node: GraphNode): number {
  return 5 + Math.min(12, Math.sqrt(Math.max(1, weightFor(node))) * 2.4);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function layoutNodes(nodes: SimNode[]) {
  const spread = Math.max(180, Math.sqrt(nodes.length) * 38);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const ratio = Math.sqrt((i + 1) / Math.max(1, nodes.length));
    const angle = i * GOLDEN_ANGLE;
    node.x = Math.cos(angle) * spread * ratio + (Math.random() - 0.5) * 20;
    node.y = Math.sin(angle) * spread * ratio + (Math.random() - 0.5) * 20;
    node.vx = 0;
    node.vy = 0;
    node.fx = undefined;
    node.fy = undefined;
    node.pinned = false;
  }
}

export function KnowledgeGraph() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<SimNode[]>([]);
  const linksRef = useRef<GraphLink[]>([]);
  const nodeMapRef = useRef<Map<string, SimNode>>(new Map());
  const adjRef = useRef<Map<string, Set<string>>>(new Map());
  const frameRef = useRef<number | null>(null);
  const alphaRef = useRef(0);
  const hoverRef = useRef<SimNode | null>(null);
  const selectedRef = useRef<SimNode | null>(null);
  const dimensionsRef = useRef<Dimensions>({ width: 0, height: 0, dpr: 1 });
  const viewportRef = useRef<Viewport>({ x: 0, y: 0, k: 1 });
  const needsFitRef = useRef(false);
  const pointerRef = useRef<PointerState>({
    mode: "idle",
    pointerId: null,
    node: null,
    lastX: 0,
    lastY: 0,
    moved: false,
  });

  const [error, setError] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const [linkCount, setLinkCount] = useState(0);
  const [hovered, setHovered] = useState<SimNode | null>(null);
  const [selected, setSelected] = useState<SimNode | null>(null);

  const setHoverNode = useCallback((node: SimNode | null) => {
    hoverRef.current = node;
    setHovered((current) => (current?.id === node?.id ? current : node));
  }, []);

  const setSelectedNode = useCallback((node: SimNode | null) => {
    selectedRef.current = node;
    setSelected((current) => (current?.id === node?.id ? current : node));
  }, []);

  const reheat = useCallback((amount = 0.55) => {
    alphaRef.current = Math.max(alphaRef.current, amount);
  }, []);

  const screenToWorld = useCallback((screenX: number, screenY: number) => {
    const viewport = viewportRef.current;
    return {
      x: (screenX - viewport.x) / viewport.k,
      y: (screenY - viewport.y) / viewport.k,
    };
  }, []);

  const fitToView = useCallback(() => {
    const nodes = nodesRef.current;
    const { width, height } = dimensionsRef.current;
    if (nodes.length === 0 || width === 0 || height === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const node of nodes) {
      minX = Math.min(minX, node.x - node.radius);
      maxX = Math.max(maxX, node.x + node.radius);
      minY = Math.min(minY, node.y - node.radius);
      maxY = Math.max(maxY, node.y + node.radius);
    }

    const boundsWidth = Math.max(1, maxX - minX);
    const boundsHeight = Math.max(1, maxY - minY);
    const padding = 96;
    const scale = clamp(
      Math.min((width - padding) / boundsWidth, (height - padding) / boundsHeight),
      MIN_ZOOM,
      MAX_ZOOM,
    );
    const centerX = minX + boundsWidth / 2;
    const centerY = minY + boundsHeight / 2;
    viewportRef.current = {
      x: width / 2 - centerX * scale,
      y: height / 2 - centerY * scale,
      k: scale,
    };
  }, []);

  const resetLayout = useCallback(() => {
    layoutNodes(nodesRef.current);
    setHoverNode(null);
    setSelectedNode(null);
    fitToView();
    reheat(0.9);
  }, [fitToView, reheat, setHoverNode, setSelectedNode]);

  const load = useCallback(async () => {
    try {
      const graph = await fetchVaultGraph();
      const nodes = graph.nodes.map<SimNode>((node) => ({
        ...node,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        radius: radiusFor(node),
      }));
      layoutNodes(nodes);
      nodesRef.current = nodes;
      linksRef.current = graph.links;
      nodeMapRef.current = new Map(nodes.map((node) => [node.id, node]));

      const adj = new Map<string, Set<string>>();
      for (const link of graph.links) {
        if (!adj.has(link.source)) adj.set(link.source, new Set());
        if (!adj.has(link.target)) adj.set(link.target, new Set());
        adj.get(link.source)!.add(link.target);
        adj.get(link.target)!.add(link.source);
      }
      adjRef.current = adj;

      needsFitRef.current = true;
      setHoverNode(null);
      setSelectedNode(null);
      reheat(graph.nodes.length <= MAX_SIMULATED_NODES ? 0.9 : 0);
      setCount(graph.nodes.length);
      setLinkCount(graph.links.length);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load graph");
    }
  }, [reheat, setHoverNode, setSelectedNode]);

  useEffect(() => {
    const loadId = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(loadId);
  }, [load]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      dimensionsRef.current = { width, height, dpr };
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      if (needsFitRef.current) {
        fitToView();
        needsFitRef.current = false;
      }
    };

    const nodeAt = (screenX: number, screenY: number): SimNode | null => {
      const point = screenToWorld(screenX, screenY);
      const viewport = viewportRef.current;
      const hitPadding = 7 / viewport.k;
      const nodes = nodesRef.current;
      for (let i = nodes.length - 1; i >= 0; i--) {
        const node = nodes[i];
        const radius = node.radius + hitPadding;
        if ((node.x - point.x) ** 2 + (node.y - point.y) ** 2 <= radius * radius) {
          return node;
        }
      }
      return null;
    };

    const connectedTo = (node: SimNode | null) => {
      if (!node) return new Set<string>();
      const neighbors = adjRef.current.get(node.id);
      if (!neighbors) return new Set<string>([node.id]);
      const result = new Set<string>(neighbors);
      result.add(node.id);
      return result;
    };

    const step = () => {
      const nodes = nodesRef.current;
      if (
        nodes.length === 0 ||
        nodes.length > MAX_SIMULATED_NODES ||
        alphaRef.current < MIN_ALPHA
      ) {
        alphaRef.current = Math.max(0, alphaRef.current * ALPHA_DECAY);
        return;
      }

      const links = linksRef.current;
      const map = nodeMapRef.current;
      const alpha = alphaRef.current;

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          let dx = a.x - b.x;
          let dy = a.y - b.y;
          let dist2 = dx * dx + dy * dy;
          if (dist2 < 0.01) {
            dx = (Math.random() - 0.5) * 0.2;
            dy = (Math.random() - 0.5) * 0.2;
            dist2 = dx * dx + dy * dy || 0.01;
          }
          const dist = Math.sqrt(dist2);
          const force = (1800 * alpha) / Math.max(80, dist2);
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;
          if (!a.pinned) {
            a.vx += fx;
            a.vy += fy;
          }
          if (!b.pinned) {
            b.vx -= fx;
            b.vy -= fy;
          }
        }
      }

      for (const link of links) {
        const a = map.get(link.source);
        const b = map.get(link.target);
        if (!a || !b) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        const desired = 68 + a.radius + b.radius;
        const force = (dist - desired) * 0.012 * alpha;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (!a.pinned) {
          a.vx += fx;
          a.vy += fy;
        }
        if (!b.pinned) {
          b.vx -= fx;
          b.vy -= fy;
        }
      }

      for (const node of nodes) {
        if (node.fx !== undefined && node.fy !== undefined) {
          node.x = node.fx;
          node.y = node.fy;
          node.vx = 0;
          node.vy = 0;
          continue;
        }

        node.vx += -node.x * 0.0015 * alpha;
        node.vy += -node.y * 0.0015 * alpha;
        node.vx *= 0.86;
        node.vy *= 0.86;
        node.x += node.vx;
        node.y += node.vy;
      }

      alphaRef.current *= ALPHA_DECAY;
    };

    const draw = () => {
      const { width, height, dpr } = dimensionsRef.current;
      const viewport = viewportRef.current;
      const nodes = nodesRef.current;
      const links = linksRef.current;
      const map = nodeMapRef.current;
      const focus = selectedRef.current ?? hoverRef.current;
      const connected = connectedTo(focus);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(viewport.x, viewport.y);
      ctx.scale(viewport.k, viewport.k);

      for (const link of links) {
        const a = map.get(link.source);
        const b = map.get(link.target);
        if (!a || !b) continue;
        const active =
          focus && (link.source === focus.id || link.target === focus.id);
        const dim = focus && !active;
        ctx.globalAlpha = dim ? 0.08 : active ? 0.9 : 0.24;
        ctx.strokeStyle = active ? "rgba(96,165,250,0.82)" : "rgba(148,163,184,0.42)";
        ctx.lineWidth = (active ? 1.7 : 0.8) / viewport.k;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (const node of nodes) {
        const dim = focus && !connected.has(node.id);
        const isFocused = focus?.id === node.id;
        const isHovered = hoverRef.current?.id === node.id;
        const isSelected = selectedRef.current?.id === node.id;
        ctx.globalAlpha = dim ? 0.22 : 1;
        ctx.fillStyle = colorFor(node.group);
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.radius, 0, Math.PI * 2);
        ctx.fill();

        if (isFocused || isHovered || isSelected) {
          ctx.strokeStyle = "rgba(226,232,240,0.95)";
          ctx.lineWidth = 1.6 / viewport.k;
          ctx.beginPath();
          ctx.arc(node.x, node.y, node.radius + 4 / viewport.k, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (
          isFocused ||
          isHovered ||
          isSelected ||
          (focus && connected.has(node.id)) ||
          weightFor(node) >= 4
        ) {
          ctx.globalAlpha = dim ? 0.42 : 1;
          ctx.fillStyle = "rgba(226,232,240,0.96)";
          ctx.font = `${11 / viewport.k}px ui-sans-serif, system-ui`;
          ctx.textBaseline = "middle";
          ctx.fillText(node.title, node.x + node.radius + 7 / viewport.k, node.y);
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    };

    const tick = () => {
      if (needsFitRef.current) {
        fitToView();
        needsFitRef.current = false;
      }
      step();
      draw();
      frameRef.current = requestAnimationFrame(tick);
    };

    const cursorFor = (node: SimNode | null) => {
      if (pointerRef.current.mode !== "idle") return "grabbing";
      return node ? "grab" : "move";
    };

    const localPoint = (event: PointerEvent | WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
    };

    const onPointerMove = (event: PointerEvent) => {
      const pointer = pointerRef.current;
      const point = localPoint(event);

      if (pointer.mode === "node" && pointer.node) {
        const world = screenToWorld(point.x, point.y);
        pointer.node.fx = world.x;
        pointer.node.fy = world.y;
        pointer.node.x = world.x;
        pointer.node.y = world.y;
        pointer.moved = pointer.moved || Math.hypot(point.x - pointer.lastX, point.y - pointer.lastY) > 2;
        pointer.lastX = point.x;
        pointer.lastY = point.y;
        reheat(0.35);
        return;
      }

      if (pointer.mode === "pan") {
        viewportRef.current.x += point.x - pointer.lastX;
        viewportRef.current.y += point.y - pointer.lastY;
        pointer.moved = pointer.moved || Math.hypot(point.x - pointer.lastX, point.y - pointer.lastY) > 2;
        pointer.lastX = point.x;
        pointer.lastY = point.y;
        return;
      }

      const node = nodeAt(point.x, point.y);
      setHoverNode(node);
      canvas.style.cursor = cursorFor(node);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const point = localPoint(event);
      const node = nodeAt(point.x, point.y);
      canvas.setPointerCapture(event.pointerId);
      pointerRef.current = {
        mode: node ? "node" : "pan",
        pointerId: event.pointerId,
        node,
        lastX: point.x,
        lastY: point.y,
        moved: false,
      };
      canvas.style.cursor = "grabbing";

      if (node) {
        node.fx = node.x;
        node.fy = node.y;
        node.pinned = true;
        setHoverNode(node);
        setSelectedNode(node);
        reheat(0.45);
      }
    };

    const finishPointer = (event: PointerEvent) => {
      const pointer = pointerRef.current;
      if (pointer.pointerId !== event.pointerId) return;
      if (pointer.node) {
        pointer.node.fx = undefined;
        pointer.node.fy = undefined;
        pointer.node.pinned = false;
        reheat(pointer.moved ? 0.35 : 0.18);
      } else if (!pointer.moved) {
        setSelectedNode(null);
      }
      pointerRef.current = {
        mode: "idle",
        pointerId: null,
        node: null,
        lastX: 0,
        lastY: 0,
        moved: false,
      };
      const point = localPoint(event);
      const node = nodeAt(point.x, point.y);
      setHoverNode(node);
      canvas.style.cursor = cursorFor(node);
      if (canvas.hasPointerCapture(event.pointerId)) {
        canvas.releasePointerCapture(event.pointerId);
      }
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const point = localPoint(event);
      const before = screenToWorld(point.x, point.y);
      const viewport = viewportRef.current;
      const factor = Math.exp(-event.deltaY * 0.0012);
      const nextScale = clamp(viewport.k * factor, MIN_ZOOM, MAX_ZOOM);
      viewportRef.current = {
        x: point.x - before.x * nextScale,
        y: point.y - before.y * nextScale,
        k: nextScale,
      };
    };

    resize();
    const observer = new ResizeObserver(resize);
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", finishPointer);
    canvas.addEventListener("pointercancel", finishPointer);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    frameRef.current = requestAnimationFrame(tick);

    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", finishPointer);
      canvas.removeEventListener("pointercancel", finishPointer);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [fitToView, reheat, screenToWorld, setHoverNode, setSelectedNode]);

  return (
    <div className="relative h-full">
      <div className="absolute top-4 left-4 z-10 flex max-w-[min(42rem,calc(100%-2rem))] flex-wrap items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          className="glass gap-1.5"
          onClick={() => void load()}
        >
          <RefreshCw className="size-3.5" />
          Reload
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="glass gap-1.5"
          onClick={resetLayout}
        >
          <RotateCcw className="size-3.5" />
          Reset
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="glass gap-1.5"
          onClick={fitToView}
        >
          <Scan className="size-3.5" />
          Fit
        </Button>
        <span className="glass text-muted-foreground rounded-md border px-2 py-1 text-xs">
          {count} nodes / {linkCount} links
        </span>
        {hovered && (
          <span className="glass text-foreground rounded-md border px-2 py-1 text-xs font-medium">
            {hovered.title}
          </span>
        )}
      </div>

      <div className="glass absolute right-4 top-4 z-10 hidden max-w-56 rounded-xl border p-3 text-xs lg:block">
        <p className="text-foreground mb-2 font-medium">Graph controls</p>
        <p className="text-muted-foreground leading-relaxed">
          Drag nodes to tangle the graph. Drag empty space to pan. Use the mouse
          wheel to zoom.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {GROUP_LABELS.map((group) => (
            <div key={group} className="text-muted-foreground flex items-center gap-1.5">
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: colorFor(group) }}
              />
              <span className="truncate capitalize">{group}</span>
            </div>
          ))}
        </div>
      </div>

      {selected && (
        <div className="glass absolute bottom-4 left-4 z-10 max-w-xs rounded-2xl border p-4">
          <div className="flex items-start gap-3">
            <span
              className="mt-1 size-3 shrink-0 rounded-full"
              style={{ backgroundColor: colorFor(selected.group) }}
            />
            <div className="min-w-0">
              <h3 className="truncate text-sm font-semibold">{selected.title}</h3>
              <p className="text-muted-foreground mt-1 text-xs capitalize">
                {selected.type} / {selected.inbound} in / {selected.outbound} out
              </p>
              {selected.tags.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {selected.tags.slice(0, 8).map((tag) => (
                    <span
                      key={tag}
                      className="bg-muted text-muted-foreground rounded-md px-1.5 py-0.5 text-[10px]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="text-destructive absolute inset-0 z-20 grid place-items-center text-sm">
          {error}
        </div>
      )}
      {!error && count === 0 && (
        <div className="text-muted-foreground absolute inset-0 z-20 grid place-items-center text-sm">
          <div className="flex flex-col items-center gap-2">
            <Maximize2 className="size-6 opacity-50" />
            No linked pages found in the vault yet.
          </div>
        </div>
      )}

      <div className="grid-bg h-full">
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />
      </div>
    </div>
  );
}
