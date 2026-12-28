import {
  ArrowUpRight,
  Focus,
  GitBranch,
  Layers,
  Maximize2,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { useLanguage } from "../lib/i18n";
import { useTheme } from "../lib/theme";
import type { CodeMapNode, DocItem } from "../types";

interface CallGraphExplorerProps {
  codeMap: CodeMapNode[];
  documents: DocItem[];
  activeDoc: DocItem | null;
  onSelectDocIndex: (index: number) => void;
}

type GraphMode = "modules" | "neighborhood";

interface GraphNodeVisual {
  id: string;
  label: string;
  sublabel: string;
  x: number;
  y: number;
  count?: number;
  kind: "module" | "center" | "caller" | "callee";
  docIndex?: number;
  nodeIds: string[];
}

interface GraphEdgeVisual {
  id: string;
  from: string;
  to: string;
  weight: number;
}

function getModuleKey(filePath: string): string {
  const clean = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = clean.split("/");
  if (parts.length <= 1) return "root";
  const dirs = parts.slice(0, -1);
  return dirs.slice(0, 3).join("/");
}

function shortModuleLabel(moduleKey: string): string {
  const parts = moduleKey.split("/");
  if (parts.length <= 1) return moduleKey;
  return parts[parts.length - 1] ?? moduleKey;
}

export function CallGraphExplorer({
  codeMap,
  documents,
  activeDoc,
  onSelectDocIndex,
}: CallGraphExplorerProps) {
  const { pick } = useLanguage();
  const { isDark } = useTheme();

  // Map each node_id -> best matching document index (prefer exact 1-node doc, fallback to module doc)
  const docIndexByNodeId = useMemo(() => {
    const map = new Map<string, number>();
    documents.forEach((doc, idx) => {
      if (doc.path === "overview.md") return;
      if (doc.source_node_ids.length === 1) {
        map.set(doc.source_node_ids[0]!, idx);
      }
    });
    documents.forEach((doc, idx) => {
      if (doc.path === "overview.md") return;
      for (const nid of doc.source_node_ids) {
        if (!map.has(nid)) map.set(nid, idx);
      }
    });
    return map;
  }, [documents]);

  const nodeById = useMemo(() => new Map(codeMap.map((n) => [n.node_id, n])), [codeMap]);

  const activeSingleNodeId =
    activeDoc && activeDoc.path !== "overview.md" && activeDoc.source_node_ids.length === 1
      ? activeDoc.source_node_ids[0]!
      : null;

  const [mode, setMode] = useState<GraphMode>(activeSingleNodeId ? "neighborhood" : "modules");
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(
    activeSingleNodeId ?? codeMap[0]?.node_id ?? null
  );
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [searchText, setSearchText] = useState("");

  // Interactive pan/zoom & custom node drag positions
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [nodeOffsets, setNodeOffsets] = useState<Record<string, { x: number; y: number }>>({});

  const dragStateRef = useRef<
    | { kind: "pan"; startX: number; startY: number; origPanX: number; origPanY: number }
    | { kind: "node"; id: string; startX: number; startY: number; origX: number; origY: number }
    | null
  >(null);

  useEffect(() => {
    if (activeSingleNodeId) {
      setFocusedNodeId(activeSingleNodeId);
    }
  }, [activeSingleNodeId]);

  // Reset pan/zoom/offsets when mode or focus changes
  useEffect(() => {
    setNodeOffsets({});
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setSelectedVisualId(null);
  }, [mode, focusedNodeId]);

  // Build callers adjacency map once
  const callersMap = useMemo(() => {
    const rev = new Map<string, string[]>();
    for (const n of codeMap) {
      for (const target of n.calls ?? []) {
        if (!nodeById.has(target) || target === n.node_id) continue;
        const list = rev.get(target);
        if (list) list.push(n.node_id);
        else rev.set(target, [n.node_id]);
      }
    }
    return rev;
  }, [codeMap, nodeById]);

  // Build graph geometry for current mode
  const { nodes: baseNodes, edges } = useMemo<{
    nodes: GraphNodeVisual[];
    edges: GraphEdgeVisual[];
  }>(() => {
    if (codeMap.length === 0) return { nodes: [], edges: [] };

    if (mode === "modules") {
      const modNodes = new Map<string, CodeMapNode[]>();
      for (const n of codeMap) {
        const key = getModuleKey(n.file_path);
        const list = modNodes.get(key);
        if (list) list.push(n);
        else modNodes.set(key, [n]);
      }

      const modKeys = Array.from(modNodes.entries())
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 18)
        .map(([k]) => k);
      const allowedSet = new Set(modKeys);

      const edgeCounts = new Map<string, number>();
      for (const n of codeMap) {
        const fromMod = getModuleKey(n.file_path);
        if (!allowedSet.has(fromMod)) continue;
        for (const targetId of n.calls ?? []) {
          const target = nodeById.get(targetId);
          if (!target) continue;
          const toMod = getModuleKey(target.file_path);
          if (!allowedSet.has(toMod) || toMod === fromMod) continue;
          const key = `${fromMod}=>${toMod}`;
          edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
        }
      }

      const cx = 440;
      const cy = 260;
      const rx = modKeys.length > 10 ? 310 : 250;
      const ry = modKeys.length > 10 ? 195 : 165;

      const visualNodes: GraphNodeVisual[] = modKeys.map((key, idx) => {
        const angle = (idx / Math.max(1, modKeys.length)) * Math.PI * 2 - Math.PI / 2;
        const members = modNodes.get(key) ?? [];
        const firstDocIdx = members
          .map((m) => docIndexByNodeId.get(m.node_id))
          .find((i) => i !== undefined);
        return {
          id: key,
          label: shortModuleLabel(key),
          sublabel: key,
          x: Math.round(cx + rx * Math.cos(angle)),
          y: Math.round(cy + ry * Math.sin(angle)),
          count: members.length,
          kind: "module",
          docIndex: firstDocIdx,
          nodeIds: members.map((m) => m.node_id),
        };
      });

      const visualEdges: GraphEdgeVisual[] = Array.from(edgeCounts.entries()).map(([pair, weight]) => {
        const [from, to] = pair.split("=>") as [string, string];
        return { id: pair, from, to, weight };
      });

      return { nodes: visualNodes, edges: visualEdges };
    }

    // 1-hop Function Neighborhood mode
    const center = (focusedNodeId ? nodeById.get(focusedNodeId) : null) ?? codeMap[0]!;
    const callers = (callersMap.get(center.node_id) ?? [])
      .map((id) => nodeById.get(id))
      .filter((n): n is CodeMapNode => Boolean(n))
      .slice(0, 10);
    const callees = Array.from(new Set(center.calls ?? []))
      .filter((id) => id !== center.node_id)
      .map((id) => nodeById.get(id))
      .filter((n): n is CodeMapNode => Boolean(n))
      .slice(0, 10);

    const visualNodes: GraphNodeVisual[] = [
      {
        id: center.node_id,
        label: center.name,
        sublabel: `${center.file_path}:${center.start_line ?? 1}`,
        x: 440,
        y: 260,
        kind: "center",
        docIndex: docIndexByNodeId.get(center.node_id),
        nodeIds: [center.node_id],
      },
    ];
    const visualEdges: GraphEdgeVisual[] = [];

    const callerGap = Math.min(54, 420 / Math.max(1, callers.length));
    const callerStartY = 260 - ((callers.length - 1) * callerGap) / 2;
    callers.forEach((c, idx) => {
      visualNodes.push({
        id: `caller:${c.node_id}`,
        label: c.name,
        sublabel: `${c.file_path}:${c.start_line ?? 1}`,
        x: 155,
        y: Math.round(callerStartY + idx * callerGap),
        kind: "caller",
        docIndex: docIndexByNodeId.get(c.node_id),
        nodeIds: [c.node_id],
      });
      visualEdges.push({
        id: `e_in_${c.node_id}`,
        from: `caller:${c.node_id}`,
        to: center.node_id,
        weight: 1,
      });
    });

    const calleeGap = Math.min(54, 420 / Math.max(1, callees.length));
    const calleeStartY = 260 - ((callees.length - 1) * calleeGap) / 2;
    callees.forEach((c, idx) => {
      visualNodes.push({
        id: `callee:${c.node_id}`,
        label: c.name,
        sublabel: `${c.file_path}:${c.start_line ?? 1}`,
        x: 725,
        y: Math.round(calleeStartY + idx * calleeGap),
        kind: "callee",
        docIndex: docIndexByNodeId.get(c.node_id),
        nodeIds: [c.node_id],
      });
      visualEdges.push({
        id: `e_out_${c.node_id}`,
        from: center.node_id,
        to: `callee:${c.node_id}`,
        weight: 1,
      });
    });

    return { nodes: visualNodes, edges: visualEdges };
  }, [codeMap, mode, focusedNodeId, nodeById, callersMap, docIndexByNodeId]);

  const positionedNodes = useMemo(
    () =>
      baseNodes.map((n) => {
        const off = nodeOffsets[n.id];
        return off ? { ...n, x: n.x + off.x, y: n.y + off.y } : n;
      }),
    [baseNodes, nodeOffsets]
  );

  const nodePosById = useMemo(
    () => new Map(positionedNodes.map((n) => [n.id, n])),
    [positionedNodes]
  );

  const activeHighlightId = hoveredId ?? selectedVisualId;
  const connectedIds = useMemo(() => {
    if (!activeHighlightId) return null;
    const set = new Set<string>([activeHighlightId]);
    for (const e of edges) {
      if (e.from === activeHighlightId) set.add(e.to);
      if (e.to === activeHighlightId) set.add(e.from);
    }
    return set;
  }, [activeHighlightId, edges]);

  const selectedVisual =
    (selectedVisualId ? nodePosById.get(selectedVisualId) : null) ??
    (mode === "neighborhood" ? positionedNodes[0] ?? null : null);

  const searchMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return [];
    return codeMap
      .filter(
        (n) => n.name.toLowerCase().includes(q) || n.file_path.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [codeMap, searchText]);

  function handleCanvasPointerDown(e: PointerEvent<SVGSVGElement>) {
    if ((e.target as HTMLElement).closest("[data-graph-node='true']")) return;
    dragStateRef.current = {
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  }

  function handleNodePointerDown(e: PointerEvent<SVGGElement>, node: GraphNodeVisual) {
    e.stopPropagation();
    const off = nodeOffsets[node.id] ?? { x: 0, y: 0 };
    dragStateRef.current = {
      kind: "node",
      id: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: off.x,
      origY: off.y,
    };
  }

  function handlePointerMove(e: PointerEvent<SVGSVGElement>) {
    const drag = dragStateRef.current;
    if (!drag) return;
    if (drag.kind === "pan") {
      setPan({
        x: drag.origPanX + (e.clientX - drag.startX),
        y: drag.origPanY + (e.clientY - drag.startY),
      });
    } else {
      const dx = (e.clientX - drag.startX) / zoom;
      const dy = (e.clientY - drag.startY) / zoom;
      setNodeOffsets((prev) => ({
        ...prev,
        [drag.id]: { x: drag.origX + dx, y: drag.origY + dy },
      }));
    }
  }

  function handlePointerUp() {
    dragStateRef.current = null;
  }

  function handleWheel(e: WheelEvent<SVGSVGElement>) {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    setZoom((z) => Math.min(2.2, Math.max(0.45, Number((z * factor).toFixed(2)))));
  }

  function focusFunctionNode(nodeId: string) {
    setFocusedNodeId(nodeId);
    setMode("neighborhood");
    setSearchText("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0E14] dark:text-slate-100">
      {/* Top Graph Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-white px-4 py-2.5 dark:border-white/[0.09] dark:bg-[#161B26]">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium dark:border-white/[0.1] dark:bg-[#0B0E14]">
            <button
              type="button"
              onClick={() => setMode("modules")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors ${
                mode === "modules"
                  ? "bg-emerald-600 font-semibold text-white dark:bg-[#3ECF8E] dark:text-[#07150E]"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              {pick("Module graph", "Đồ thị Module")}
            </button>
            <button
              type="button"
              onClick={() => setMode("neighborhood")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors ${
                mode === "neighborhood"
                  ? "bg-emerald-600 font-semibold text-white dark:bg-[#3ECF8E] dark:text-[#07150E]"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              <Focus className="h-3.5 w-3.5" />
              {pick("1-hop callers / callees", "Lân cận 1-hop hàm")}
            </button>
          </div>

          {/* Search Function Jump */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={pick("Jump to function...", "Tìm hàm để xoay đồ thị...")}
              className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-8 pr-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none dark:border-white/[0.12] dark:bg-[#0B0E14] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-[#3ECF8E]/60"
            />
            {searchMatches.length > 0 && (
              <div className="absolute left-0 top-full z-30 mt-1 max-h-60 w-72 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl dark:border-white/[0.14] dark:bg-[#161B26]">
                {searchMatches.map((m) => (
                  <button
                    key={m.node_id}
                    type="button"
                    onClick={() => focusFunctionNode(m.node_id)}
                    className="flex w-full cursor-pointer flex-col rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-white/[0.08]"
                  >
                    <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-white">
                      {m.name}
                    </span>
                    <span className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {m.file_path}:{m.start_line ?? 1}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 text-xs">
          <span className="mr-2 hidden text-slate-500 xl:inline dark:text-slate-400">
            {pick("Drag nodes or pan canvas", "Kéo node hoặc di chuyển khung")}
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.15).toFixed(2))))}
            title={pick("Zoom out", "Thu nhỏ")}
            className="cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#0B0E14] dark:text-slate-300 dark:hover:text-white"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="w-11 text-center font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            title={pick("Zoom in", "Phóng to")}
            className="cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#0B0E14] dark:text-slate-300 dark:hover:text-white"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
              setNodeOffsets({});
            }}
            title={pick("Reset view", "Đặt lại góc nhìn")}
            className="cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 transition-colors hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#0B0E14] dark:text-slate-300 dark:hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Split: Interactive SVG Canvas + Side Node Inspector */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-[340px] flex-1 overflow-hidden">
          {positionedNodes.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-400">
              {pick("No AST call graph nodes available.", "Không có dữ liệu đồ thị AST.")}
            </div>
          ) : (
            <svg
              className="h-full w-full cursor-grab select-none active:cursor-grabbing"
              viewBox="0 0 880 520"
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onWheel={handleWheel}
            >
              <defs>
                <marker
                  id="arrow-default"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path
                    d="M 0 1 L 10 5 L 0 9 z"
                    fill={isDark ? "rgba(148,163,184,0.55)" : "rgba(100,116,139,0.55)"}
                  />
                </marker>
                <marker
                  id="arrow-out"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={isDark ? "#3ECF8E" : "#059669"} />
                </marker>
                <marker
                  id="arrow-in"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" fill={isDark ? "#60A5FA" : "#2563EB"} />
                </marker>
              </defs>

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Edges */}
                {edges.map((e) => {
                  const fromNode = nodePosById.get(e.from);
                  const toNode = nodePosById.get(e.to);
                  if (!fromNode || !toNode) return null;

                  const isOut = activeHighlightId === e.from;
                  const isIn = activeHighlightId === e.to;
                  const dimmed = Boolean(activeHighlightId && !isOut && !isIn);

                  const mx = (fromNode.x + toNode.x) / 2;
                  const my = (fromNode.y + toNode.y) / 2;
                  const dx = toNode.x - fromNode.x;
                  const dy = toNode.y - fromNode.y;
                  const curveOffset = mode === "modules" ? 28 : 0;
                  const cx = mx - dy * 0.08 + curveOffset * 0.2;
                  const cy = my + dx * 0.08;
                  const pathD = `M ${fromNode.x} ${fromNode.y} Q ${cx} ${cy} ${toNode.x} ${toNode.y}`;

                  return (
                    <g key={e.id} opacity={dimmed ? 0.14 : 0.92}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={
                          isOut
                            ? isDark
                              ? "#3ECF8E"
                              : "#059669"
                            : isIn
                              ? isDark
                                ? "#60A5FA"
                                : "#2563EB"
                              : isDark
                                ? "rgba(148, 163, 184, 0.36)"
                                : "rgba(100, 116, 139, 0.36)"
                        }
                        strokeWidth={isOut || isIn ? Math.min(3.5, 1.8 + e.weight * 0.15) : 1.3}
                        markerEnd={
                          isOut
                            ? "url(#arrow-out)"
                            : isIn
                              ? "url(#arrow-in)"
                              : "url(#arrow-default)"
                        }
                      />
                      {mode === "modules" && (isOut || isIn || e.weight >= 3) && (
                        <text
                          x={cx}
                          y={cy - 4}
                          textAnchor="middle"
                          fill={
                            isOut
                              ? isDark
                                ? "#3ECF8E"
                                : "#059669"
                              : isIn
                                ? isDark
                                  ? "#93C5FD"
                                  : "#2563EB"
                                : isDark
                                  ? "#94A3B8"
                                  : "#64748B"
                          }
                          fontSize="10"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {e.weight}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {positionedNodes.map((n) => {
                  const isSelected = selectedVisual?.id === n.id;
                  const isHovered = hoveredId === n.id;
                  const dimmed = Boolean(connectedIds && !connectedIds.has(n.id));

                  const boxWidth = mode === "modules" ? 148 : 178;
                  const boxHeight = mode === "modules" ? 44 : 42;
                  const strokeColor =
                    n.kind === "center" || isSelected
                      ? isDark
                        ? "#3ECF8E"
                        : "#059669"
                      : n.kind === "caller"
                        ? isDark
                          ? "#60A5FA"
                          : "#2563EB"
                        : n.kind === "callee"
                          ? isDark
                            ? "#34D399"
                            : "#10B981"
                          : isHovered
                            ? isDark
                              ? "#3ECF8E"
                              : "#059669"
                            : isDark
                              ? "rgba(255,255,255,0.18)"
                              : "#CBD5E1";

                  const fillColor = isDark
                    ? n.kind === "center"
                      ? "#132920"
                      : isSelected
                        ? "#1C2434"
                        : "#161B26"
                    : n.kind === "center"
                      ? "#ECFDF5"
                      : isSelected
                        ? "#EFF6FF"
                        : "#FFFFFF";

                  return (
                    <g
                      key={n.id}
                      data-graph-node="true"
                      transform={`translate(${n.x - boxWidth / 2}, ${n.y - boxHeight / 2})`}
                      opacity={dimmed ? 0.22 : 1}
                      className="cursor-pointer"
                      onPointerDown={(ev) => handleNodePointerDown(ev, n)}
                      onPointerEnter={() => setHoveredId(n.id)}
                      onPointerLeave={() => setHoveredId((prev) => (prev === n.id ? null : prev))}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedVisualId(n.id);
                        if (mode === "neighborhood" && n.kind !== "center" && n.nodeIds[0]) {
                          setFocusedNodeId(n.nodeIds[0]);
                        }
                      }}
                    >
                      <rect
                        width={boxWidth}
                        height={boxHeight}
                        rx="9"
                        fill={fillColor}
                        stroke={strokeColor}
                        strokeWidth={n.kind === "center" || isSelected ? 1.8 : 1.15}
                      />
                      <text
                        x={boxWidth / 2}
                        y={18}
                        textAnchor="middle"
                        fill={isDark ? "#FFFFFF" : "#0F172A"}
                        fontSize="11"
                        fontWeight="600"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {n.label.length > 20 ? `${n.label.slice(0, 19)}…` : n.label}
                      </text>
                      <text
                        x={boxWidth / 2}
                        y={33}
                        textAnchor="middle"
                        fill={
                          n.kind === "center"
                            ? isDark
                              ? "#3ECF8E"
                              : "#059669"
                            : isDark
                              ? "#94A3B8"
                              : "#64748B"
                        }
                        fontSize="9.5"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {n.count !== undefined
                          ? `${n.count} nodes`
                          : n.kind === "caller"
                            ? "caller"
                            : n.kind === "callee"
                              ? "callee"
                              : "focused"}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Legend */}
          <div className="pointer-events-none absolute bottom-3 left-3 flex items-center gap-3 rounded-lg border border-slate-200 bg-white/90 px-3 py-1.5 text-[11px] text-slate-600 backdrop-blur-sm dark:border-white/[0.1] dark:bg-[#161B26]/90 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-blue-600 dark:bg-[#60A5FA]" />
              {pick("Incoming callers", "Hàm gọi vào")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-[#3ECF8E]" />
              {pick("Outgoing calls", "Hàm gọi ra")}
            </span>
          </div>
        </div>

        {/* Right Node Inspector */}
        <aside className="flex w-full shrink-0 flex-col border-t border-slate-200 bg-white lg:w-72 lg:border-l lg:border-t-0 dark:border-white/[0.09] dark:bg-[#11151E]">
          {selectedVisual ? (
            <div className="flex h-full flex-col overflow-hidden">
              <div className="border-b border-slate-200 p-4 dark:border-white/[0.08]">
                <div className="break-all font-mono text-sm font-bold text-slate-900 dark:text-white">
                  {selectedVisual.label}
                </div>
                <div className="mt-1 break-all font-mono text-xs text-slate-500 dark:text-slate-400">
                  {selectedVisual.sublabel}
                </div>
                {selectedVisual.docIndex !== undefined && (
                  <button
                    type="button"
                    onClick={() => onSelectDocIndex(selectedVisual.docIndex!)}
                    className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-500 dark:bg-[#3ECF8E] dark:text-[#07150E] dark:hover:bg-[#4ae29d]"
                  >
                    {pick("Open documentation", "Mở tài liệu Markdown")}
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-4">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {selectedVisual.kind === "module"
                    ? pick(
                        `Functions in module (${selectedVisual.nodeIds.length})`,
                        `Các hàm trong module (${selectedVisual.nodeIds.length})`
                      )
                    : pick("Connected neighbors", "Hàm lân cận trực tiếp")}
                </div>
                <div className="space-y-1">
                  {(selectedVisual.kind === "module"
                    ? selectedVisual.nodeIds.slice(0, 40)
                    : Array.from(
                        new Set([
                          ...(callersMap.get(selectedVisual.nodeIds[0] ?? "") ?? []),
                          ...(nodeById.get(selectedVisual.nodeIds[0] ?? "")?.calls ?? []),
                        ])
                      )
                        .filter((id) => nodeById.has(id) && id !== selectedVisual.nodeIds[0])
                        .slice(0, 30)
                  ).map((nid) => {
                    const node = nodeById.get(nid);
                    if (!node) return null;
                    const docIdx = docIndexByNodeId.get(nid);
                    return (
                      <div
                        key={nid}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-1.5 text-xs dark:border-white/[0.06] dark:bg-white/[0.02]"
                      >
                        <button
                          type="button"
                          onClick={() => focusFunctionNode(nid)}
                          className="min-w-0 flex-1 cursor-pointer truncate text-left font-mono text-slate-700 transition-colors hover:text-emerald-700 dark:text-slate-200 dark:hover:text-[#3ECF8E]"
                          title={`${node.file_path}:${node.start_line ?? 1}`}
                        >
                          {node.name}
                        </button>
                        {docIdx !== undefined && (
                          <button
                            type="button"
                            onClick={() => onSelectDocIndex(docIdx)}
                            title={pick("Open doc", "Đọc tài liệu")}
                            className="shrink-0 cursor-pointer rounded p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:hover:bg-white/[0.08] dark:hover:text-white"
                          >
                            <ArrowUpRight className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              <GitBranch className="mb-2 h-6 w-6 text-slate-400 dark:text-slate-500" />
              {pick(
                "Click any module or function node to inspect its dependencies and jump straight to its documentation.",
                "Bấm vào bất kỳ module hoặc hàm nào trên đồ thị để xem quan hệ gọi hàm và nhảy thẳng tới tài liệu."
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
