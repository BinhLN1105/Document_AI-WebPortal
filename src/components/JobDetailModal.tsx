import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Download,
  Eye,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  Layers,
  Loader2,
  Maximize2,
  Minimize2,
  Network,
  Printer,
  Search,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { decodeDocEntities, downloadJobAsZip, exportRenderedDocToPdf } from "../lib/exportDocs";
import { useLanguage } from "../lib/i18n";
import type { CodeMapNode, DocItem, JobProgress, PortalJobItem } from "../types";
import { CallGraphExplorer } from "./CallGraphExplorer";
import { LiveLogViewer } from "./LiveLogViewer";
import { MermaidDiagram } from "./MermaidDiagram";
import { ThemeToggle } from "./ThemeToggle";

interface JobDetailModalProps {
  token: string;
  job: PortalJobItem | null;
  progress: JobProgress | null;
  loading: boolean;
  onClose: () => void;
}

interface TreeFileItem {
  doc: DocItem;
  index: number;
  name: string;
}

interface TreeFolderNode {
  key: string;
  name: string;
  folders: TreeFolderNode[];
  files: TreeFileItem[];
  totalCount: number;
}

interface DocTreeModel {
  rootFiles: TreeFileItem[];
  folders: TreeFolderNode[];
  allFolderKeys: string[];
  ancestorsByDocIdx: Map<number, string[]>;
}

/**
 * Formats dense single-paragraph specification fields into clean Markdown bullet lists.
 */
function formatSpecValueToMarkdown(rawValue: string): string {
  const text = decodeDocEntities(rawValue).trim();
  if (!text) return "";
  if (/\n\s*[-*•\d]/.test(text) || text.includes("\n\n")) {
    return text;
  }
  if (text.length < 200) {
    return text;
  }

  const backtickFnMatches = text.match(/(?:^|\.\s+)`[A-Za-z_][A-Za-z0-9_.()<>[\],\s]*`\s*:/g);
  if (backtickFnMatches && backtickFnMatches.length >= 2) {
    return text
      .replace(/^(`[^`]+`\s*:)/, "- $1")
      .replace(/\.\s+(`[^`]+`\s*:)/g, ".\n- $1");
  }

  const plainFnMatches = text.match(/(?:^|\.\s+)[A-Z][A-Za-z0-9_]{1,40}\s*:/g);
  if (plainFnMatches && plainFnMatches.length >= 2) {
    return text
      .replace(/^([A-Z][A-Za-z0-9_]{1,40})(\s*:)/, "- **`$1`**$2")
      .replace(/\.\s+([A-Z][A-Za-z0-9_]{1,40})(\s*:)/g, ".\n- **`$1`**$2");
  }

  const httpRouteMatches = text.match(/;\s*(?:GET|POST|PUT|DELETE|PATCH)\s+/g);
  if (httpRouteMatches && httpRouteMatches.length >= 2) {
    return text
      .replace(/:\s*(GET|POST|PUT|DELETE|PATCH)\s+/, ":\n- **$1** ")
      .replace(/;\s*(GET|POST|PUT|DELETE|PATCH)\s+/g, "\n- **$1** ");
  }

  const boldFnMatches = text.match(/\*\*[A-Za-z_][A-Za-z0-9_.()<>,\s-]+\*\*/g);
  if (boldFnMatches && boldFnMatches.length >= 3 && text.includes("**")) {
    return text.replace(/\.\s+(\*\*[A-Za-z_])/g, ".\n- $1");
  }

  return text;
}

interface MutableFolder {
  key: string;
  name: string;
  folders: Map<string, MutableFolder>;
  files: TreeFileItem[];
}

function buildDocTree(docs: DocItem[]): DocTreeModel {
  const root: MutableFolder = {
    key: "",
    name: "",
    folders: new Map(),
    files: [],
  };

  docs.forEach((doc, index) => {
    const normalized = doc.path.replace(/\\/g, "/").replace(/^\/+/, "");
    let parts = normalized.split("/").filter(Boolean);
    if (parts.length === 0) {
      parts = [`${doc.doc_id}.md`];
    }

    // Strip redundant top-level "functions/" wrapper when deep file paths exist
    if (parts[0] === "functions" && parts.length > 2) {
      parts = parts.slice(1);
    }

    const fileName = (parts[parts.length - 1] ?? normalized).replace(/\.md$/i, "");
    const dirParts = parts.slice(0, -1);

    if (dirParts.length === 0) {
      root.files.push({ doc, index, name: fileName });
      return;
    }

    let cursor = root;
    let runningKey = "";
    for (const segment of dirParts) {
      runningKey = runningKey ? `${runningKey}/${segment}` : segment;
      let next = cursor.folders.get(segment);
      if (!next) {
        next = {
          key: runningKey,
          name: segment,
          folders: new Map(),
          files: [],
        };
        cursor.folders.set(segment, next);
      }
      cursor = next;
    }
    cursor.files.push({ doc, index, name: fileName });
  });

  // Convert to immutable nodes and apply VS Code-style compactFolders for single-child folder chains
  function finalize(node: MutableFolder): TreeFolderNode {
    const childFolders = Array.from(node.folders.values())
      .map(finalize)
      .sort((a, b) => {
        if (a.name.startsWith("features") && !b.name.startsWith("features")) return -1;
        if (!a.name.startsWith("features") && b.name.startsWith("features")) return 1;
        return a.name.localeCompare(b.name);
      });

    const sortedFiles = [...node.files].sort((a, b) => a.name.localeCompare(b.name));

    // Compact single-child directory chains (no files, exactly one subfolder)
    if (sortedFiles.length === 0 && childFolders.length === 1) {
      const onlyChild = childFolders[0]!;
      return {
        key: onlyChild.key,
        name: `${node.name}/${onlyChild.name}`,
        folders: onlyChild.folders,
        files: onlyChild.files,
        totalCount: onlyChild.totalCount,
      };
    }

    const totalCount =
      sortedFiles.length + childFolders.reduce((sum, child) => sum + child.totalCount, 0);

    return {
      key: node.key,
      name: node.name,
      folders: childFolders,
      files: sortedFiles,
      totalCount,
    };
  }

  const rootFiles = [...root.files].sort((a, b) => {
    if (a.doc.path === "overview.md") return -1;
    if (b.doc.path === "overview.md") return 1;
    return a.name.localeCompare(b.name);
  });

  const folders = Array.from(root.folders.values())
    .map(finalize)
    .sort((a, b) => {
      if (a.name.startsWith("features") && !b.name.startsWith("features")) return -1;
      if (!a.name.startsWith("features") && b.name.startsWith("features")) return 1;
      return a.name.localeCompare(b.name);
    });

  const allFolderKeys: string[] = [];
  const ancestorsByDocIdx = new Map<number, string[]>();

  function indexTree(folder: TreeFolderNode, ancestors: string[]) {
    allFolderKeys.push(folder.key);
    const nextAncestors = [...ancestors, folder.key];
    for (const file of folder.files) {
      ancestorsByDocIdx.set(file.index, nextAncestors);
    }
    for (const child of folder.folders) {
      indexTree(child, nextAncestors);
    }
  }

  for (const folder of folders) {
    indexTree(folder, []);
  }

  return { rootFiles, folders, allFolderKeys, ancestorsByDocIdx };
}

function filterTreeFolder(folder: TreeFolderNode, query: string): TreeFolderNode | null {
  const folderMatches = folder.name.toLowerCase().includes(query) || folder.key.toLowerCase().includes(query);
  if (folderMatches) {
    return folder;
  }

  const matchedFiles = folder.files.filter(
    (item) =>
      item.name.toLowerCase().includes(query) ||
      item.doc.path.toLowerCase().includes(query) ||
      item.doc.title.toLowerCase().includes(query)
  );
  const matchedSubfolders = folder.folders
    .map((child) => filterTreeFolder(child, query))
    .filter((child): child is TreeFolderNode => child !== null);

  if (matchedFiles.length === 0 && matchedSubfolders.length === 0) {
    return null;
  }

  const totalCount =
    matchedFiles.length + matchedSubfolders.reduce((sum, child) => sum + child.totalCount, 0);

  return {
    ...folder,
    files: matchedFiles,
    folders: matchedSubfolders,
    totalCount,
  };
}

export function JobDetailModal({ token, job, progress, loading, onClose }: JobDetailModalProps) {
  const { pick } = useLanguage();
  const [activeDocIdx, setActiveDocIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"preview" | "raw" | "graph" | "logs">("preview");
  const [fullscreen, setFullscreen] = useState(false);
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [specsCollapsed, setSpecsCollapsed] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [zipDownloaded, setZipDownloaded] = useState(false);

  const readerScrollRef = useRef<HTMLDivElement | null>(null);
  const printableContentRef = useRef<HTMLDivElement | null>(null);
  const specsSectionRef = useRef<HTMLDivElement | null>(null);
  const markdownSectionRef = useRef<HTMLElement | null>(null);
  const mermaidSectionRef = useRef<HTMLDivElement | null>(null);

  const docs = job?.documents ?? [];
  const codeMap = job?.code_map ?? [];

  const docTree = useMemo(() => buildDocTree(docs), [docs]);

  // Reset active doc and auto-expand top-level folders when switching jobs
  useEffect(() => {
    setActiveDocIdx(0);
    setSearchQuery("");
    setViewMode("preview");

    const initialExpanded: Record<string, boolean> = {};
    if (docTree.allFolderKeys.length <= 12) {
      for (const key of docTree.allFolderKeys) initialExpanded[key] = true;
    } else {
      for (const topFolder of docTree.folders) {
        initialExpanded[topFolder.key] = true;
        for (const sub of topFolder.folders) {
          initialExpanded[sub.key] = true;
        }
      }
    }
    setExpandedFolders(initialExpanded);
  }, [job?.job_id, docTree]);

  // Auto-expand ancestor folders in the tree when activeDocIdx changes (e.g. from Call Graph jump)
  useEffect(() => {
    const ancestors = docTree.ancestorsByDocIdx.get(activeDocIdx);
    if (!ancestors || ancestors.length === 0) return;
    setExpandedFolders((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const key of ancestors) {
        if (!next[key]) {
          next[key] = true;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [activeDocIdx, docTree]);

  // Scroll reading pane to top when selecting another file
  useEffect(() => {
    readerScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }, [activeDocIdx]);

  // Close on Escape key
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const filteredTree = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return { rootFiles: docTree.rootFiles, folders: docTree.folders };
    }
    const rootFiles = docTree.rootFiles.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.doc.path.toLowerCase().includes(q) ||
        item.doc.title.toLowerCase().includes(q)
    );
    const folders = docTree.folders
      .map((folder) => filterTreeFolder(folder, q))
      .filter((folder): folder is TreeFolderNode => folder !== null);
    return { rootFiles, folders };
  }, [docTree, searchQuery]);

  // Precompute AST 1-hop dependency lookups for inline caller/callee chips
  const { nodeById, callersMap, docIndexByNodeId } = useMemo(() => {
    const byId = new Map<string, CodeMapNode>(codeMap.map((n) => [n.node_id, n]));
    const rev = new Map<string, string[]>();
    for (const n of codeMap) {
      for (const target of n.calls ?? []) {
        if (!byId.has(target) || target === n.node_id) continue;
        const list = rev.get(target);
        if (list) list.push(n.node_id);
        else rev.set(target, [n.node_id]);
      }
    }

    const docMap = new Map<string, number>();
    docs.forEach((doc, idx) => {
      if (doc.path === "overview.md") return;
      if (doc.source_node_ids.length === 1) {
        docMap.set(doc.source_node_ids[0]!, idx);
      }
    });
    docs.forEach((doc, idx) => {
      if (doc.path === "overview.md") return;
      for (const nid of doc.source_node_ids) {
        if (!docMap.has(nid)) docMap.set(nid, idx);
      }
    });

    return { nodeById: byId, callersMap: rev, docIndexByNodeId: docMap };
  }, [codeMap, docs]);

  const activeDoc = docs[activeDocIdx] ?? docs[0] ?? null;

  const activeNodeNeighbors = useMemo(() => {
    if (!activeDoc || activeDoc.path === "overview.md" || activeDoc.source_node_ids.length !== 1) {
      return null;
    }
    const nodeId = activeDoc.source_node_ids[0]!;
    const node = nodeById.get(nodeId);
    if (!node) return null;

    const callers = (callersMap.get(nodeId) ?? [])
      .map((id) => nodeById.get(id))
      .filter((n): n is CodeMapNode => Boolean(n));
    const callees = Array.from(new Set(node.calls ?? []))
      .filter((id) => id !== nodeId)
      .map((id) => nodeById.get(id))
      .filter((n): n is CodeMapNode => Boolean(n));

    if (callers.length === 0 && callees.length === 0) return null;
    return { callers, callees };
  }, [activeDoc, nodeById, callersMap]);

  function toggleFolder(key: string) {
    setExpandedFolders((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function handleExpandAll() {
    const next: Record<string, boolean> = {};
    for (const key of docTree.allFolderKeys) next[key] = true;
    setExpandedFolders(next);
  }

  function handleCollapseAll() {
    setExpandedFolders({});
  }

  function handleCopyMarkdown() {
    if (!activeDoc) return;
    const fullMd = activeDoc.mermaid_diagram
      ? `${decodeDocEntities(activeDoc.markdown)}\n\n\`\`\`mermaid\n${decodeDocEntities(activeDoc.mermaid_diagram)}\n\`\`\`\n`
      : decodeDocEntities(activeDoc.markdown);
    void navigator.clipboard.writeText(fullMd);
    setCopiedMd(true);
    setTimeout(() => setCopiedMd(false), 1800);
  }

  function handleDownloadZip() {
    if (!job || docs.length === 0) return;
    downloadJobAsZip(job);
    setZipDownloaded(true);
    setTimeout(() => setZipDownloaded(false), 2000);
  }

  function handleExportPdf() {
    if (!job || !activeDoc || viewMode !== "preview" || !printableContentRef.current) return;
    exportRenderedDocToPdf({
      title: activeDoc.title,
      docPath: activeDoc.path,
      repoShort,
      branch: job.branch,
      commitSha: job.commit_sha,
      contentHtml: printableContentRef.current.innerHTML,
    });
  }

  function renderFileButton(item: TreeFileItem, depth: number) {
    const isActive = activeDoc?.doc_id === item.doc.doc_id;
    const isOverview = item.doc.path === "overview.md";
    return (
      <button
        key={item.doc.doc_id}
        type="button"
        onClick={() => {
          setActiveDocIdx(item.index);
          if (viewMode === "graph" || viewMode === "logs") setViewMode("preview");
        }}
        title={item.doc.path}
        style={{ paddingLeft: `${depth * 12 + 10}px` }}
        className={`flex w-full cursor-pointer items-center gap-2 rounded-md py-1.5 pr-2.5 text-left text-xs transition-colors ${
          isActive
            ? "bg-blue-600 font-medium text-white shadow-2xs dark:bg-blue-500/25 dark:text-blue-200 dark:ring-1 dark:ring-inset dark:ring-blue-400/30"
            : "text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/[0.06]"
        }`}
      >
        {isOverview ? (
          <BookOpen
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? "text-blue-100 dark:text-blue-300" : "text-emerald-600 dark:text-[#3ECF8E]"
            }`}
          />
        ) : (
          <FileText
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? "text-blue-100 dark:text-blue-300" : "text-slate-400 dark:text-slate-500"
            }`}
          />
        )}
        <span className="truncate font-mono text-[11px]">{item.name}</span>
      </button>
    );
  }

  function renderFolderNode(folder: TreeFolderNode, depth: number) {
    const isExpanded = Boolean(searchQuery.trim()) || Boolean(expandedFolders[folder.key]);
    return (
      <div key={folder.key} className="space-y-0.5">
        <button
          type="button"
          onClick={() => toggleFolder(folder.key)}
          title={folder.key}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          className="flex w-full cursor-pointer items-center justify-between gap-1.5 rounded-md py-1.5 pr-2 text-left text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/[0.06]"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-blue-600 dark:text-blue-400" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-blue-500 dark:text-blue-400/80" />
            )}
            <span className="truncate font-mono">{folder.name}</span>
          </span>
          <span className="shrink-0 rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] text-slate-600 tabular-nums dark:bg-white/[0.08] dark:text-slate-400">
            {folder.totalCount}
          </span>
        </button>

        {isExpanded && (
          <div className="space-y-0.5">
            {folder.folders.map((sub) => renderFolderNode(sub, depth + 1))}
            {folder.files.map((file) => renderFileButton(file, depth + 1))}
          </div>
        )}
      </div>
    );
  }

  const repoShort = job ? job.repo_url.replace(/^https?:\/\/github\.com\//i, "") : "";
  const isTreeEmpty = filteredTree.rootFiles.length === 0 && filteredTree.folders.length === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2 backdrop-blur-xs sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl transition-[width,height] duration-200 dark:border-white/[0.1] dark:bg-[#0B0E14] ${
          fullscreen
            ? "h-[98vh] w-[98vw] rounded-xl"
            : "h-[92vh] w-full max-w-6xl rounded-2xl"
        }`}
      >
        {/* Top Modal Header (Light in Light Mode, Slate-Charcoal in Dark Mode) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5 text-slate-900 dark:border-white/[0.08] dark:bg-[#11151E] dark:text-white">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                {job ? job.job_id : pick("Loading job details...", "Đang tải chi tiết job...")}
              </span>
              {job && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                    job.status === "done"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : job.status === "processing"
                        ? "bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300"
                        : "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300"
                  }`}
                >
                  {job.status === "done" && <CheckCircle2 className="h-3 w-3" />}
                  {job.status === "failed" && <XCircle className="h-3 w-3" />}
                  {job.status === "processing" && <Loader2 className="h-3 w-3 animate-spin" />}
                  {job.status}
                </span>
              )}
            </div>

            {job && (
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                  {repoShort}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-xs">
                  <GitBranch className="h-3 w-3" />
                  {job.branch}
                </span>
                {job.commit_sha && (
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-xs text-slate-700 dark:bg-white/[0.08] dark:text-slate-300">
                    {job.commit_sha.slice(0, 8)}
                  </span>
                )}
                <span>{codeMap.length} nodes</span>
                <span>
                  {docs.length} {pick("documents", "tài liệu")}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {job && docs.length > 0 && (
              <button
                type="button"
                onClick={handleDownloadZip}
                title={pick(
                  "Download all Markdown docs, code_map.json, and metadata as .zip",
                  "Tải toàn bộ tài liệu Markdown, code_map.json và metadata dạng .zip"
                )}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700 dark:border-white/[0.14] dark:bg-white/[0.06] dark:text-slate-100 dark:hover:border-[#3ECF8E]/60 dark:hover:bg-[#3ECF8E]/15 dark:hover:text-[#3ECF8E]"
              >
                {zipDownloaded ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#3ECF8E]" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {zipDownloaded
                    ? pick("Downloaded .zip", "Đã tải .zip")
                    : pick("Download .zip", "Tải .zip")}
                </span>
              </button>
            )}
            <ThemeToggle compact />
            <button
              type="button"
              onClick={() => setFullscreen((v) => !v)}
              title={
                fullscreen
                  ? pick("Exit fullscreen", "Thu gọn cửa sổ")
                  : pick("Expand fullscreen", "Phóng to toàn màn hình")
              }
              className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              {fullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              title={pick("Close (Esc)", "Đóng (Esc)")}
              className="cursor-pointer rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading && !job ? (
          <div className="flex flex-1 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600 dark:text-[#3ECF8E]" />
            {pick("Loading generated Markdown...", "Đang tải dữ liệu và tài liệu Markdown...")}
          </div>
        ) : !job ? null : job.status === "processing" ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-500/30 dark:bg-blue-500/10">
              <div className="flex items-center justify-between text-sm font-semibold text-blue-950 tabular-nums dark:text-blue-200">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
                  {progress?.message ?? pick("Analyzing source code...", "Đang phân tích mã nguồn...")}
                </span>
                <span>{progress?.percent ?? 0}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-blue-200 dark:bg-blue-950">
                <div
                  className="h-full rounded-full bg-blue-600 transition-[width] duration-300 dark:bg-blue-400"
                  style={{ width: `${progress?.percent ?? 5}%` }}
                />
              </div>
              {progress && (
                <div className="flex justify-between text-xs text-blue-700 tabular-nums dark:text-blue-300">
                  <span>
                    {pick("Stage", "Giai đoạn")}: {progress.stage}
                  </span>
                  <span>
                    {progress.completed_steps}/{progress.total_steps} {pick("steps", "bước")} /{" "}
                    {progress.elapsed_seconds}s
                  </span>
                </div>
              )}
            </div>

            <LiveLogViewer token={token} jobId={job.job_id} jobStatus={job.status} />
          </div>
        ) : job.error && docs.length === 0 ? (
          <div className="flex min-h-0 flex-1 flex-col gap-4 p-5">
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
              <div className="font-mono font-bold text-rose-900 dark:text-rose-300">
                {job.error.code}
              </div>
              <p className="mt-1.5 leading-relaxed">{job.error.message}</p>
            </div>

            <LiveLogViewer token={token} jobId={job.job_id} jobStatus={job.status} />
          </div>
        ) : docs.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-sm text-slate-400 dark:text-slate-500">
            <BookOpen className="mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
            {pick("This job has no output documents.", "Job chưa có tài liệu đầu ra.")}
          </div>
        ) : (
          /* Split-Pane Documentation Explorer */
          <div className="flex min-h-0 flex-1 flex-col md:flex-row">
            {/* Left Sidebar: Search + VS Code-style Nested Directory Tree */}
            <aside className="flex max-h-56 w-full shrink-0 flex-col border-b border-slate-200 bg-slate-50 md:max-h-none md:w-76 md:border-b-0 md:border-r lg:w-84 dark:border-white/[0.08] dark:bg-[#11151E]">
              <div className="flex items-center gap-1.5 border-b border-slate-200 p-2.5 dark:border-white/[0.08]">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={pick(
                      `Search ${docs.length} documents...`,
                      `Tìm trong ${docs.length} tài liệu...`
                    )}
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 text-xs text-slate-800 placeholder-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-100 dark:placeholder-slate-500 dark:focus:border-[#3ECF8E] dark:focus:ring-[#3ECF8E]/20"
                  />
                </div>
                {docTree.allFolderKeys.length > 0 && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      onClick={handleExpandAll}
                      title={pick("Expand all folders", "Mở rộng tất cả thư mục")}
                      className="cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-400 dark:hover:border-white/[0.2] dark:hover:text-white"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={handleCollapseAll}
                      title={pick("Collapse all folders", "Thu gọn tất cả thư mục")}
                      className="cursor-pointer rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-400 dark:hover:border-white/[0.2] dark:hover:text-white"
                    >
                      <Folder className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
                {isTreeEmpty ? (
                  <div className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                    {pick("No matching files.", "Không tìm thấy file phù hợp.")}
                  </div>
                ) : (
                  <>
                    {filteredTree.rootFiles.length > 0 && (
                      <div className="mb-1 space-y-0.5 border-b border-slate-200/80 pb-1.5 dark:border-white/[0.08]">
                        {filteredTree.rootFiles.map((file) => renderFileButton(file, 0))}
                      </div>
                    )}
                    {filteredTree.folders.map((folder) => renderFolderNode(folder, 0))}
                  </>
                )}
              </div>
            </aside>

            {/* Right Pane: Crisp Rendered Markdown + Specs + Mermaid SVG OR Interactive Call Graph */}
            <section className="flex min-w-0 flex-1 flex-col bg-white dark:bg-[#0B0E14]">
              {activeDoc && (
                <>
                  {/* Sticky Document Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3 dark:border-white/[0.08] dark:bg-[#11151E]">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {activeDoc.title}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="truncate rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-700 dark:bg-white/[0.08] dark:text-slate-300">
                          {activeDoc.path}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                          <Layers className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                          {activeDoc.source_node_ids.length} source nodes
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs font-medium dark:border-white/[0.1] dark:bg-[#0B0E14]">
                        <button
                          type="button"
                          onClick={() => setViewMode("preview")}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                            viewMode === "preview"
                              ? "bg-white text-slate-900 shadow-2xs dark:bg-[#1E2534] dark:text-white"
                              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                          }`}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {pick("Rendered", "Đọc đẹp")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode("raw")}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                            viewMode === "raw"
                              ? "bg-white text-slate-900 shadow-2xs dark:bg-[#1E2534] dark:text-white"
                              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                          }`}
                        >
                          <Code2 className="h-3.5 w-3.5" />
                          Raw .md
                        </button>
                        {codeMap.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setViewMode("graph")}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                              viewMode === "graph"
                                ? "bg-emerald-600 text-white shadow-2xs dark:bg-[#3ECF8E] dark:text-[#07150E]"
                                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                            }`}
                          >
                            <Network className="h-3.5 w-3.5" />
                            {pick("Call Graph", "Đồ thị gọi hàm")}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setViewMode("logs")}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 transition-colors ${
                            viewMode === "logs"
                              ? "bg-slate-900 text-white shadow-2xs dark:bg-[#1E2534] dark:text-[#3ECF8E]"
                              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                          }`}
                        >
                          <Terminal className="h-3.5 w-3.5" />
                          Logs
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={handleCopyMarkdown}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-[#1E2534]"
                      >
                        {copiedMd ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-[#3ECF8E]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedMd ? pick("Copied", "Đã chép") : "Copy .md"}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={viewMode !== "preview"}
                        title={
                          viewMode !== "preview"
                            ? pick(
                                "Switch to Rendered view to export PDF",
                                "Chuyển sang chế độ Đọc đẹp để xuất PDF"
                              )
                            : pick("Export current document to A4 PDF", "Xuất tài liệu đang xem ra PDF A4")
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          viewMode === "preview"
                            ? "cursor-pointer border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-[#1E2534]"
                            : "cursor-not-allowed border-slate-100 bg-slate-50 text-slate-300 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-slate-600"
                        }`}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        PDF
                      </button>
                    </div>
                  </div>

                  {/* Quick-Jump Section Bar (only in Rendered view) */}
                  {viewMode === "preview" && (
                    <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-6 py-2 text-xs font-medium text-slate-600 dark:border-white/[0.07] dark:bg-[#11151E]/60 dark:text-slate-400">
                      <span className="mr-1 text-slate-400 dark:text-slate-500">
                        {pick("Jump to:", "Chuyển nhanh:")}
                      </span>
                      {activeDoc.specs && activeDoc.specs.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            specsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                          }
                          className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-0.5 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-300 dark:hover:border-white/[0.2] dark:hover:text-white"
                        >
                          {pick("Specs", "Đặc tả")} ({activeDoc.specs.length})
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          markdownSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                        }
                        className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-0.5 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-300 dark:hover:border-white/[0.2] dark:hover:text-white"
                      >
                        {pick("Markdown body", "Nội dung Markdown")}
                      </button>
                      {activeDoc.mermaid_diagram && (
                        <button
                          type="button"
                          onClick={() =>
                            mermaidSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                          }
                          className="cursor-pointer rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-emerald-700 transition-colors hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-[#3ECF8E] dark:hover:bg-emerald-500/25"
                        >
                          {pick("Mermaid diagram", "Sơ đồ Mermaid")}
                        </button>
                      )}
                    </div>
                  )}

                  {/* Body Switch: Call Graph vs Logs vs Raw vs Rendered */}
                  {viewMode === "graph" ? (
                    <CallGraphExplorer
                      codeMap={codeMap}
                      documents={docs}
                      activeDoc={activeDoc}
                      onSelectDocIndex={(idx) => {
                        setActiveDocIdx(idx);
                        setViewMode("preview");
                      }}
                    />
                  ) : viewMode === "logs" ? (
                    <div className="flex min-h-0 flex-1 flex-col p-4">
                      <LiveLogViewer token={token} jobId={job.job_id} jobStatus={job.status} />
                    </div>
                  ) : (
                    <div ref={readerScrollRef} className="flex-1 overflow-y-auto px-6 py-6 sm:px-8">
                      <div className="mx-auto max-w-4xl space-y-6">
                        {viewMode === "raw" ? (
                          <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-slate-800 bg-slate-950 p-5 font-mono text-xs leading-relaxed text-slate-200 dark:border-white/[0.1]">
                            {decodeDocEntities(activeDoc.markdown)}
                            {activeDoc.mermaid_diagram
                              ? `\n\n\`\`\`mermaid\n${decodeDocEntities(activeDoc.mermaid_diagram)}\n\`\`\``
                              : ""}
                          </pre>
                        ) : (
                          <>
                            {/* Interactive 1-hop Callers / Callees Strip (excluded from PDF export) */}
                            {activeNodeNeighbors && (
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-white/[0.08] dark:bg-[#161B26]">
                                <div className="mb-2.5 flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                    <Network className="h-3.5 w-3.5 text-emerald-600 dark:text-[#3ECF8E]" />
                                    {pick("Direct call dependencies (1-hop)", "Quan hệ gọi hàm trực tiếp (1-hop)")}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => setViewMode("graph")}
                                    className="cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-white/[0.12] dark:bg-[#11151E] dark:text-slate-200 dark:hover:border-white/[0.25] dark:hover:text-white"
                                  >
                                    {pick("Explore in Call Graph", "Mở trên Đồ thị")}
                                  </button>
                                </div>

                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                  <div>
                                    <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-blue-700 tabular-nums dark:text-blue-400">
                                      <ArrowLeft className="h-3 w-3" />
                                      {pick("Called by", "Được gọi bởi")} ({activeNodeNeighbors.callers.length})
                                    </div>
                                    {activeNodeNeighbors.callers.length === 0 ? (
                                      <span className="text-xs text-slate-400 dark:text-slate-500">
                                        {pick("No direct callers in AST", "Không có hàm gọi trực tiếp")}
                                      </span>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {activeNodeNeighbors.callers.slice(0, 8).map((c) => {
                                          const targetIdx = docIndexByNodeId.get(c.node_id);
                                          return (
                                            <button
                                              key={c.node_id}
                                              type="button"
                                              disabled={targetIdx === undefined}
                                              onClick={() => {
                                                if (targetIdx !== undefined) setActiveDocIdx(targetIdx);
                                              }}
                                              title={`${c.file_path}:${c.start_line ?? 1}`}
                                              className={`max-w-full truncate rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                                                targetIdx !== undefined
                                                  ? "cursor-pointer border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-200 dark:hover:bg-blue-500/25"
                                                  : "cursor-default border-slate-200 bg-white text-slate-500 dark:border-white/[0.08] dark:bg-[#11151E] dark:text-slate-400"
                                              }`}
                                            >
                                              {c.name}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>

                                  <div>
                                    <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-700 tabular-nums dark:text-[#3ECF8E]">
                                      <ArrowRight className="h-3 w-3" />
                                      {pick("Calls", "Gọi tới")} ({activeNodeNeighbors.callees.length})
                                    </div>
                                    {activeNodeNeighbors.callees.length === 0 ? (
                                      <span className="text-xs text-slate-400 dark:text-slate-500">
                                        {pick("Leaf function (no internal calls)", "Hàm lá (không gọi hàm nội bộ)")}
                                      </span>
                                    ) : (
                                      <div className="flex flex-wrap gap-1.5">
                                        {activeNodeNeighbors.callees.slice(0, 8).map((c) => {
                                          const targetIdx = docIndexByNodeId.get(c.node_id);
                                          return (
                                            <button
                                              key={c.node_id}
                                              type="button"
                                              disabled={targetIdx === undefined}
                                              onClick={() => {
                                                if (targetIdx !== undefined) setActiveDocIdx(targetIdx);
                                              }}
                                              title={`${c.file_path}:${c.start_line ?? 1}`}
                                              className={`max-w-full truncate rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                                                targetIdx !== undefined
                                                  ? "cursor-pointer border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
                                                  : "cursor-default border-slate-200 bg-white text-slate-500 dark:border-white/[0.08] dark:bg-[#11151E] dark:text-slate-400"
                                              }`}
                                            >
                                              {c.name}
                                            </button>
                                          );
                                        })}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Printable Document Region (Specs + Markdown + Mermaid SVGs) */}
                            <div ref={printableContentRef} className="space-y-6">
                              {/* Structured Specs Panel */}
                              {activeDoc.specs && activeDoc.specs.length > 0 && (
                                <div
                                  ref={specsSectionRef}
                                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/60 dark:border-white/[0.08] dark:bg-[#161B26]"
                                >
                                  <button
                                    type="button"
                                    onClick={() => setSpecsCollapsed((v) => !v)}
                                    className="flex w-full cursor-pointer items-center justify-between border-b border-slate-200 bg-slate-100/80 px-4 py-2.5 text-left text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.08] dark:bg-[#11151E] dark:text-slate-200 dark:hover:bg-[#1A202E]"
                                  >
                                    <span>
                                      {pick("Key specifications", "Thông số và đặc tả chính")} (
                                      {activeDoc.specs.length})
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                                      {specsCollapsed
                                        ? pick("Expand", "Mở rộng")
                                        : pick("Collapse", "Thu gọn")}
                                      {specsCollapsed ? (
                                        <ChevronRight className="h-3.5 w-3.5" />
                                      ) : (
                                        <ChevronDown className="h-3.5 w-3.5" />
                                      )}
                                    </span>
                                  </button>

                                  {!specsCollapsed && (
                                    <div className="divide-y divide-slate-200/80 dark:divide-white/[0.07]">
                                      {activeDoc.specs.map((spec, i) => {
                                        const formattedMd = formatSpecValueToMarkdown(spec.value);
                                        const isLong =
                                          formattedMd.length > 180 || formattedMd.includes("\n");
                                        return isLong ? (
                                          <div
                                            key={`${spec.key}_${i}`}
                                            className="bg-white px-5 py-4 dark:bg-[#161B26]"
                                          >
                                            <div className="mb-2 inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700 dark:bg-white/[0.08] dark:text-slate-200">
                                              {spec.key}
                                            </div>
                                            <div className="doc-markdown-compact border-l-2 border-blue-200 pl-3.5 dark:border-[#3ECF8E]/40">
                                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                {formattedMd}
                                              </ReactMarkdown>
                                            </div>
                                          </div>
                                        ) : (
                                          <div
                                            key={`${spec.key}_${i}`}
                                            className="grid grid-cols-1 gap-1.5 bg-white px-5 py-3 sm:grid-cols-4 sm:gap-4 dark:bg-[#161B26]"
                                          >
                                            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                              {spec.key}
                                            </div>
                                            <div className="doc-markdown-compact sm:col-span-3">
                                              <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                {formattedMd}
                                              </ReactMarkdown>
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}

                              {/* Rendered Markdown */}
                              <article ref={markdownSectionRef} className="doc-markdown">
                                <ReactMarkdown
                                  remarkPlugins={[remarkGfm]}
                                  components={{
                                    code({ className, children, ...props }) {
                                      const match = /language-(\w+)/.exec(className || "");
                                      const text = String(children).replace(/\n$/, "");
                                      if (match?.[1]?.toLowerCase() === "mermaid") {
                                        return <MermaidDiagram chart={text} />;
                                      }
                                      return (
                                        <code className={className} {...props}>
                                          {children}
                                        </code>
                                      );
                                    },
                                  }}
                                >
                                  {decodeDocEntities(activeDoc.markdown)}
                                </ReactMarkdown>
                              </article>

                              {/* Dedicated Mermaid Diagram Field */}
                              {activeDoc.mermaid_diagram && (
                                <div ref={mermaidSectionRef}>
                                  <MermaidDiagram
                                    chart={decodeDocEntities(activeDoc.mermaid_diagram)}
                                    title={pick(
                                      "Architecture and flow diagram (Mermaid)",
                                      "Sơ đồ luồng và kiến trúc (Mermaid)"
                                    )}
                                  />
                                </div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
