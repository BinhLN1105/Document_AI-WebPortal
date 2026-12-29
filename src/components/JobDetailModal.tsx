import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Folder,
  FolderOpen,
  GitBranch,
  Layers,
  Maximize2,
  Minimize2,
  Network,
  Printer,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { decodeDocEntities, downloadJobAsZip, exportRenderedDocToPdf } from "@/lib/exportDocs";
import { describeJobError } from "@/lib/errors";
import { useLanguage } from "@/lib/i18n";
import type { CodeMapNode, DocItem, JobProgress, PortalJobItem } from "@/types";
import { CallGraphExplorer } from "@/components/CallGraphExplorer";
import { LiveLogViewer } from "@/components/LiveLogViewer";
import { MermaidDiagram } from "@/components/MermaidDiagram";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, Dialog, IconButton, JobStatusBadge, Loading, Notice, ProgressBar, Segmented } from "@/components/portal-kit";

interface JobDetailModalProps {
  token: string;
  job: PortalJobItem | null;
  progress: JobProgress | null;
  /** While there is no job yet: true once it is known to have documents. */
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

// Shared empties: a new [] on every render would re-run the effects below forever.
const NO_DOCS: DocItem[] = [];
const NO_CODE_MAP: CodeMapNode[] = [];

export function JobDetailModal({ token, job, progress, onClose }: JobDetailModalProps) {
  const { pick } = useLanguage();
  const [activeDocIdx, setActiveDocIdx] = useState(0);
  const [searchQuery, setSearchQuery] = useState("");
  const [viewMode, setViewMode] = useState<"preview" | "raw" | "graph" | "logs">("preview");
  const [listOpen, setListOpen] = useState(false);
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

  const docs = job?.documents ?? NO_DOCS;
  const codeMap = job?.code_map ?? NO_CODE_MAP;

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
          setListOpen(false);
          if (viewMode === "graph" || viewMode === "logs") setViewMode("preview");
        }}
        title={item.doc.path}
        aria-current={isActive ? "true" : undefined}
        style={{ paddingLeft: `${depth * 12 + 10}px` }}
        className={`flex w-full items-center min-h-9 gap-2 rounded-md pr-2.5 text-left text-xs transition-colors ${
          isActive
            ? "bg-accent-soft font-medium text-accent"
            : "text-soft hover:bg-line"
        }`}
      >
        {isOverview ? (
          <BookOpen
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? "text-accent" : "text-faint"
            }`}
          />
        ) : (
          <FileText
            className={`h-3.5 w-3.5 shrink-0 ${
              isActive ? "text-accent" : "text-faint"
            }`}
          />
        )}
        <span className="truncate font-mono text-xs">{item.name}</span>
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
          aria-expanded={isExpanded}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          className="flex w-full items-center justify-between min-h-9 gap-1.5 rounded-md pr-2 text-left text-xs font-semibold text-soft transition-colors hover:bg-line"
        >
          <span className="flex min-w-0 items-center gap-1.5">
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-faint" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-faint" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 shrink-0 text-faint" />
            ) : (
              <Folder className="h-3.5 w-3.5 shrink-0 text-faint" />
            )}
            <span className="truncate font-mono">{folder.name}</span>
          </span>
          <span className="shrink-0 rounded-full bg-line px-1.5 py-0.5 text-xs text-soft tabular-nums">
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
    <Dialog
      hideHeader
      title={job ? pick(`Job for ${repoShort}`, `Job của ${repoShort}`) : pick("Job details", "Chi tiết job")}
      onClose={onClose}
      className={`max-w-none overflow-hidden max-md:!h-dvh max-md:!max-h-none max-md:!w-screen max-md:border-0 ${
        fullscreen
          ? "h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)]"
          : "h-[calc(100dvh-1.5rem)] w-[min(76rem,calc(100vw-1.5rem))] sm:h-[90dvh]"
      }`}
    >
      {!job ? (
        <div className="relative flex h-full">
          <Loading className="flex-1">{pick("Loading job...", "Đang tải job...")}</Loading>
          <IconButton
            label={pick("Close", "Đóng")}
            icon={X}
            onClick={onClose}
            className="absolute top-3 right-4 sm:right-5"
          />
        </div>
      ) : (
        <div className="flex h-full flex-col">
          {/* Top Modal Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4 py-2 text-ink md:px-5 md:py-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 sm:flex-wrap">
                <h2 className="min-w-0 truncate text-base font-semibold sm:text-lg">
                  {repoShort}
                </h2>
                <JobStatusBadge status={job.status} />
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint tabular-nums">
                <span className="hidden font-mono md:inline">{job.job_id}</span>
                <span className="inline-flex items-center gap-1 font-mono text-xs">
                  <GitBranch className="h-3 w-3" />
                  {job.branch}
                </span>
                {job.commit_sha && (
                  <span className="rounded bg-line px-1.5 py-0.5 font-mono text-xs text-soft">
                    {job.commit_sha.slice(0, 8)}
                  </span>
                )}
                <span className="max-md:hidden">
                  {codeMap.length} {pick("code elements", "thành phần code")}
                </span>
                <span className="max-md:hidden">
                  {docs.length} {pick("documents", "tài liệu")}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5">
              {docs.length > 0 && (
                <Button
                  icon={zipDownloaded ? Check : Download}
                  onClick={handleDownloadZip}
                  aria-label={pick("Download all documents as .zip", "Tải toàn bộ tài liệu dạng .zip")}
                >
                  <span className="hidden sm:inline">
                    {zipDownloaded ? pick("Downloaded", "Đã tải") : pick("Download .zip", "Tải .zip")}
                  </span>
                </Button>
              )}
              <span className="max-md:hidden">
                <ThemeToggle />
              </span>
              <IconButton
                label={
                  fullscreen
                    ? pick("Exit full screen", "Thu gọn cửa sổ")
                    : pick("Full screen", "Toàn màn hình")
                }
                icon={fullscreen ? Minimize2 : Maximize2}
                onClick={() => setFullscreen((v) => !v)}
                className="max-md:!hidden"
              />
              <IconButton label={pick("Close", "Đóng")} icon={X} onClick={onClose} />
            </div>
          </div>

          {/* Body */}
          {job.status === "processing" ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-5">
              <div>
                <div className="mb-2 flex items-center justify-between gap-3 text-sm font-medium tabular-nums">
                  <span>{progress?.message ?? pick("Waiting to start", "Đang chờ chạy")}</span>
                  <span>{progress?.percent ?? 0}%</span>
                </div>
                <ProgressBar
                  percent={progress?.percent ?? 0}
                  label={pick("Job progress", "Tiến độ job")}
                />
                {progress && (
                  <p className="mt-2 text-[13px] text-soft tabular-nums">
                    {pick(
                      `Step ${progress.completed_steps} of ${progress.total_steps}, ${progress.elapsed_seconds}s elapsed`,
                      `Bước ${progress.completed_steps}/${progress.total_steps}, đã chạy ${progress.elapsed_seconds} giây`
                    )}
                  </p>
                )}
              </div>

              <LiveLogViewer token={token} jobId={job.job_id} jobStatus={job.status} />
            </div>
          ) : job.error && docs.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col gap-4 p-4 sm:p-5">
              <Notice tone="bad" title={job.error.code}>
                {describeJobError(job.error, pick)}
              </Notice>

              <LiveLogViewer token={token} jobId={job.job_id} jobStatus={job.status} />
            </div>
          ) : docs.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-sm text-faint">
              <BookOpen className="mb-2 h-8 w-8 text-faint" />
              {pick("This job has no output documents.", "Job chưa có tài liệu đầu ra.")}
            </div>
          ) : (
            /* Split-Pane Documentation Explorer */
            <div className="flex min-h-0 flex-1 flex-col md:flex-row">
              {/* Left Sidebar: Search + VS Code-style Nested Directory Tree */}
              {/* On small screens the document list opens on demand */}
              <button
                type="button"
                aria-expanded={listOpen}
                onClick={() => setListOpen((v) => !v)}
                className="flex min-h-10 shrink-0 items-center justify-between gap-3 border-b border-line bg-sunken px-4 text-sm font-medium md:hidden"
              >
                <span className="min-w-0 truncate">
                  {activeDoc?.title ?? pick("All documents", "Danh sách tài liệu")}
                </span>
                <span className="ml-auto shrink-0 text-xs font-normal text-soft tabular-nums">
                  {docs.length} {pick("documents", "tài liệu")}
                </span>
                {listOpen ? (
                  <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
              </button>
              <aside
                className={`${listOpen ? "flex" : "hidden"} max-h-[45dvh] w-full shrink-0 flex-col md:flex border-b border-line bg-sunken md:max-h-none md:w-76 md:border-b-0 md:border-r lg:w-84`}
              >
                <div className="flex items-center gap-1.5 border-b border-line p-2.5">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
                    <input
                      type="search"
                      aria-label={pick("Search documents", "Tìm tài liệu")}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={pick(
                        `Search ${docs.length} documents...`,
                        `Tìm trong ${docs.length} tài liệu...`
                      )}
                      className="field !pl-8"
                    />
                  </div>
                  {docTree.allFolderKeys.length > 0 && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <IconButton
                        label={pick("Expand all folders", "Mở rộng tất cả thư mục")}
                        icon={FolderOpen}
                        onClick={handleExpandAll}
                      />
                      <IconButton
                        label={pick("Collapse all folders", "Thu gọn tất cả thư mục")}
                        icon={Folder}
                        onClick={handleCollapseAll}
                      />
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
                  {isTreeEmpty ? (
                    <div className="py-8 text-center text-xs text-faint">
                      {pick("No matching files.", "Không tìm thấy file phù hợp.")}
                    </div>
                  ) : (
                    <>
                      {filteredTree.rootFiles.length > 0 && (
                        <div className="mb-1 space-y-0.5 border-b border-line pb-1.5">
                          {filteredTree.rootFiles.map((file) => renderFileButton(file, 0))}
                        </div>
                      )}
                      {filteredTree.folders.map((folder) => renderFolderNode(folder, 0))}
                    </>
                  )}
                </div>
              </aside>

              {/* Right Pane: Crisp Rendered Markdown + Specs + Mermaid SVG OR Interactive Call Graph */}
              <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
                {activeDoc && (
                  <>
                    {/* Sticky Document Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2 md:px-5 md:py-3">
                      <div className="min-w-0 flex-1 basis-56 max-md:hidden">
                        <h3 className="truncate text-base font-semibold">
                          {activeDoc.title}
                        </h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-faint">
                          <span className="truncate rounded bg-sunken px-1.5 py-0.5 font-mono text-soft">
                            {activeDoc.path}
                          </span>
                          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums">
                            <Layers className="h-3 w-3 text-faint" />
                            {activeDoc.source_node_ids.length} {pick("source elements", "thành phần nguồn")}
                          </span>
                        </div>
                      </div>

                      <div className="flex min-w-0 items-center gap-1.5 max-md:w-full max-md:justify-between md:flex-wrap md:gap-2">
                        <Segmented
                          label={pick("View", "Chế độ xem")}
                          value={viewMode}
                          onChange={setViewMode}
                          options={[
                            { id: "preview", label: pick("Document", "Tài liệu") },
                            { id: "raw", label: "Markdown" },
                            ...(codeMap.length > 0
                              ? [{
                                  id: "graph" as const,
                                  label: (
                                    <>
                                      <span className="md:hidden">{pick("Graph", "Đồ thị")}</span>
                                      <span className="max-md:hidden">
                                        {pick("Call graph", "Đồ thị gọi hàm")}
                                      </span>
                                    </>
                                  ),
                                }]
                              : []),
                            { id: "logs", label: "Log" },
                          ]}
                        />

                        <Button
                          icon={copiedMd ? Check : Copy}
                          onClick={handleCopyMarkdown}
                          aria-label={pick("Copy Markdown", "Chép Markdown")}
                          className="max-md:ml-auto max-md:px-2"
                        >
                          <span className="max-md:hidden">
                            {copiedMd ? pick("Copied", "Đã chép") : pick("Copy", "Chép")}
                          </span>
                        </Button>

                        <Button
                          aria-label={pick("Export PDF", "Xuất PDF")}
                          className="max-md:px-2"
                          icon={Printer}
                          onClick={handleExportPdf}
                          disabled={viewMode !== "preview"}
                          title={
                            viewMode !== "preview"
                              ? pick(
                                  "Switch to Document view to export PDF",
                                  "Chuyển sang chế độ Tài liệu để xuất PDF"
                                )
                              : pick("Export current document to A4 PDF", "Xuất tài liệu đang xem ra PDF A4")
                          }
                        >
                          <span className="max-md:hidden">PDF</span>
                        </Button>
                      </div>
                    </div>

                    {/* Quick-Jump Section Bar (only in Rendered view) */}
                    {viewMode === "preview" && (
                      <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-sunken px-6 py-2 max-md:hidden text-xs font-medium text-soft">
                        <span className="mr-1 text-faint">
                          {pick("Jump to:", "Chuyển nhanh:")}
                        </span>
                        {activeDoc.specs && activeDoc.specs.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              specsSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                            }
                            className="min-h-9 rounded-md border border-line bg-surface px-3 transition-colors hover:border-line-strong hover:text-ink"
                          >
                            {pick("Specs", "Đặc tả")} ({activeDoc.specs.length})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            markdownSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                          }
                          className="min-h-9 rounded-md border border-line bg-surface px-3 transition-colors hover:border-line-strong hover:text-ink"
                        >
                          {pick("Markdown body", "Nội dung Markdown")}
                        </button>
                        {activeDoc.mermaid_diagram && (
                          <button
                            type="button"
                            onClick={() =>
                              mermaidSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                            }
                            className="min-h-9 rounded-md border border-line bg-surface px-3 text-soft transition-colors hover:border-line-strong hover:text-ink"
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
                      <div className="flex min-h-0 flex-1 flex-col md:p-4">
                        <LiveLogViewer token={token} jobId={job.job_id} jobStatus={job.status} />
                      </div>
                    ) : (
                      <div ref={readerScrollRef} className="flex-1 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6">
                        <div className="mx-auto max-w-4xl space-y-6">
                          {viewMode === "raw" ? (
                            <pre className="overflow-x-auto whitespace-pre-wrap border border-line-strong bg-code p-5 font-mono text-xs leading-relaxed text-code-ink">
                              {decodeDocEntities(activeDoc.markdown)}
                              {activeDoc.mermaid_diagram
                                ? `\n\n\`\`\`mermaid\n${decodeDocEntities(activeDoc.mermaid_diagram)}\n\`\`\``
                                : ""}
                            </pre>
                          ) : (
                            <>
                              {/* Interactive 1-hop Callers / Callees Strip (excluded from PDF export) */}
                              {activeNodeNeighbors && (
                                <div className="border border-line bg-sunken p-3.5">
                                  <div className="mb-2.5 flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-soft">
                                      <Network className="h-3.5 w-3.5 text-accent" />
                                      {pick("Direct call dependencies", "Quan hệ gọi hàm trực tiếp")}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setViewMode("graph")}
                                      className="min-h-9 rounded-md border border-line bg-surface px-3 text-[13px] font-medium text-soft transition-colors hover:border-line-strong hover:text-ink"
                                    >
                                      {pick("Explore in Call Graph", "Mở trên Đồ thị")}
                                    </button>
                                  </div>

                                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div>
                                      <div className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-accent tabular-nums">
                                        <ArrowLeft className="h-3 w-3" />
                                        {pick("Called by", "Được gọi bởi")} ({activeNodeNeighbors.callers.length})
                                      </div>
                                      {activeNodeNeighbors.callers.length === 0 ? (
                                        <span className="text-xs text-faint">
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
                                                className={`max-w-full min-h-8 truncate rounded-md border px-2.5 font-mono text-xs transition-colors ${
                                                  targetIdx !== undefined
                                                    ? "border-accent/40 bg-accent-soft text-accent hover:border-accent"
                                                    : "cursor-default border-line bg-surface text-faint"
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
                                      <div className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-flow tabular-nums">
                                        <ArrowRight className="h-3 w-3" />
                                        {pick("Calls", "Gọi tới")} ({activeNodeNeighbors.callees.length})
                                      </div>
                                      {activeNodeNeighbors.callees.length === 0 ? (
                                        <span className="text-xs text-faint">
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
                                                className={`max-w-full min-h-8 truncate rounded-md border px-2.5 font-mono text-xs transition-colors ${
                                                  targetIdx !== undefined
                                                    ? "border-flow/40 bg-flow-soft text-flow hover:border-flow"
                                                    : "cursor-default border-line bg-surface text-faint"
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
                                    className="overflow-hidden border border-line bg-sunken"
                                  >
                                    <button
                                      type="button"
                                      aria-expanded={!specsCollapsed}
                                      onClick={() => setSpecsCollapsed((v) => !v)}
                                      className="flex w-full items-center justify-between border-b border-line bg-sunken px-4 py-2.5 text-left text-xs font-semibold text-soft transition-colors hover:bg-sunken"
                                    >
                                      <span>
                                        {pick("Key specifications", "Thông số và đặc tả chính")} (
                                        {activeDoc.specs.length})
                                      </span>
                                      <span className="inline-flex items-center gap-1 text-xs font-medium text-faint">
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
                                      <div className="divide-y divide-line">
                                        {activeDoc.specs.map((spec, i) => {
                                          const formattedMd = formatSpecValueToMarkdown(spec.value);
                                          const isLong =
                                            formattedMd.length > 180 || formattedMd.includes("\n");
                                          return isLong ? (
                                            <div
                                              key={`${spec.key}_${i}`}
                                              className="bg-surface px-5 py-4"
                                            >
                                              <div className="mb-2 inline-flex items-center rounded-md bg-sunken px-2.5 py-0.5 text-xs font-semibold text-soft">
                                                {spec.key}
                                              </div>
                                              <div className="doc-markdown-compact border-l-2 border-accent/40 pl-3.5">
                                                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                                                  {formattedMd}
                                                </ReactMarkdown>
                                              </div>
                                            </div>
                                          ) : (
                                            <div
                                              key={`${spec.key}_${i}`}
                                              className="grid grid-cols-1 gap-1.5 bg-surface px-5 py-3 sm:grid-cols-4 sm:gap-4"
                                            >
                                              <div className="text-xs font-semibold text-soft">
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
      )}
    </Dialog>
  );
}
