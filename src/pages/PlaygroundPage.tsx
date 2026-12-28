import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  Eye,
  EyeOff,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  ListChecks,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  Terminal,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { LiveLogViewer } from "../components/LiveLogViewer";
import { API_BASE_URL, portalApi } from "../lib/api";
import {
  fetchGithubBranchCommits,
  fetchGithubCommitFiles,
  fetchGithubRepoMeta,
  isLikelySourceCodeFile,
  parseGithubRepoUrl,
  type GithubCommitFile,
  type GithubCommitSummary,
  type GithubRepoMetadata,
} from "../lib/github";
import { useLanguage } from "../lib/i18n";
import type { JobProgress } from "../types";

interface PlaygroundPageProps {
  token: string;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

function maskApiKey(rawKey: string): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return "docai_live_YOUR_API_KEY";
  if (trimmed.length <= 16) return "••••••••••••••••";
  return `${trimmed.slice(0, 12)}••••••••••••${trimmed.slice(-4)}`;
}

function formatCommitDate(iso: string, locale: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    year: "2-digit",
  });
}

function normalizeFilePathInput(raw: string): string {
  return raw.trim().replace(/\\/g, "/").replace(/^\/+/, "");
}

function getFileStatusBadge(status: string): {
  label: string;
  className: string;
} {
  switch (status) {
    case "added":
      return {
        label: "A",
        className:
          "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
      };
    case "removed":
      return {
        label: "D",
        className:
          "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300",
      };
    case "renamed":
      return {
        label: "R",
        className:
          "bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
      };
    default:
      return {
        label: "M",
        className:
          "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      };
  }
}

export function PlaygroundPage({ token, onNotify }: PlaygroundPageProps) {
  const { pick, dateLocale } = useLanguage();
  const [apiKey, setApiKey] = useState("");
  const [revealKey, setRevealKey] = useState(false);
  const [showLiveLogs, setShowLiveLogs] = useState(true);

  const [repoUrl, setRepoUrl] = useState(
    "https://github.com/LeMinhSang2k5/TodoAppCloud",
  );
  const [branch, setBranch] = useState("master");
  const [commitSha, setCommitSha] = useState("");
  const [granularity, setGranularity] = useState<"node" | "module">("node");
  const [changedFiles, setChangedFiles] = useState<string[]>([]);
  const [changedFilesMode, setChangedFilesMode] = useState<"picker" | "raw">(
    "picker",
  );
  const [customFileInput, setCustomFileInput] = useState("");

  // Live GitHub metadata state
  const [repoMeta, setRepoMeta] = useState<GithubRepoMetadata | null>(null);
  const [loadingRepo, setLoadingRepo] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [commits, setCommits] = useState<GithubCommitSummary[]>([]);
  const [loadingCommits, setLoadingCommits] = useState(false);

  const [commitFiles, setCommitFiles] = useState<GithubCommitFile[]>([]);
  const [loadingCommitFiles, setLoadingCommitFiles] = useState(false);
  const [commitFilesError, setCommitFilesError] = useState<string | null>(null);

  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [commitMenuOpen, setCommitMenuOpen] = useState(false);

  const branchDropdownRef = useRef<HTMLDivElement | null>(null);
  const commitDropdownRef = useRef<HTMLDivElement | null>(null);
  const lastLoadedRepoKeyRef = useRef<string | null>(null);

  // Job execution state
  const [submitting, setSubmitting] = useState(false);
  const [polling, setPolling] = useState(false);
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStatus, setJobStatus] = useState<string | null>(null);
  const [progress, setProgress] = useState<JobProgress | null>(null);
  const [resultSummary, setResultSummary] = useState<{
    commit_sha?: string;
    nodesCount: number;
    docsCount: number;
    error?: { code: string; message: string };
  } | null>(null);
  const [copiedSnippet, setCopiedSnippet] = useState<"curl" | "ts" | null>(
    null,
  );

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopPolling() {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    setPolling(false);
  }

  useEffect(() => {
    return () => stopPolling();
  }, []);

  // Close combobox dropdowns on outside click / Escape
  useEffect(() => {
    function handlePointerDown(e: MouseEvent) {
      const target = e.target as Node;
      if (
        branchDropdownRef.current &&
        !branchDropdownRef.current.contains(target)
      ) {
        setBranchMenuOpen(false);
      }
      if (
        commitDropdownRef.current &&
        !commitDropdownRef.current.contains(target)
      ) {
        setCommitMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setBranchMenuOpen(false);
        setCommitMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const parsedRepo = useMemo(() => parseGithubRepoUrl(repoUrl), [repoUrl]);

  // 1. Auto-fetch GitHub repo info & branches whenever repoUrl changes
  useEffect(() => {
    if (!parsedRepo) {
      setRepoMeta(null);
      setRepoError(null);
      setCommits([]);
      setCommitFiles([]);
      lastLoadedRepoKeyRef.current = null;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingRepo(true);
      setRepoError(null);
      try {
        const meta = await fetchGithubRepoMeta(
          parsedRepo.owner,
          parsedRepo.repo,
          {
            force: reloadNonce > 0,
            signal: controller.signal,
          },
        );
        if (controller.signal.aborted) return;
        setRepoMeta(meta);

        const repoKey = `${meta.owner}/${meta.repo}`.toLowerCase();
        const isRepoChanged = lastLoadedRepoKeyRef.current !== repoKey;
        lastLoadedRepoKeyRef.current = repoKey;

        setBranch((prev) => {
          const trimmed = prev.trim();
          if (isRepoChanged || !trimmed || !meta.branches.includes(trimmed)) {
            return meta.defaultBranch;
          }
          return prev;
        });
        if (isRepoChanged) {
          setCommitSha("");
          setCommitFiles([]);
          setChangedFiles([]);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : "UNKNOWN";
        setRepoMeta(null);
        setCommits([]);
        if (msg === "GITHUB_RATE_LIMIT") {
          setRepoError(
            pick(
              "GitHub public API rate limit reached (60 req/hr). You can still edit all fields manually.",
              "Đã chạm giới hạn GitHub API công khai (60 lượt/giờ). Bạn vẫn có thể tự nhập tay tất cả các trường.",
            ),
          );
        } else if (msg === "GITHUB_NOT_FOUND") {
          setRepoError(
            pick(
              "Repository not found or private on GitHub. Check URL or enter fields manually.",
              "Không tìm thấy repo hoặc repo đang ở chế độ Private trên GitHub.",
            ),
          );
        } else {
          setRepoError(
            pick(
              "Could not reach GitHub API. Manual input remains available.",
              "Không thể kết nối GitHub API. Bạn vẫn có thể nhập thủ công.",
            ),
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoadingRepo(false);
      }
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsedRepo, reloadNonce, pick]);

  // 2. Auto-fetch latest commits whenever repoMeta + branch change
  useEffect(() => {
    const trimmedBranch = branch.trim();
    if (!parsedRepo || !trimmedBranch) {
      setCommits([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCommits(true);
      try {
        const list = await fetchGithubBranchCommits(
          parsedRepo.owner,
          parsedRepo.repo,
          trimmedBranch,
          { force: reloadNonce > 0, signal: controller.signal },
        );
        if (!controller.signal.aborted) {
          setCommits(list);
        }
      } catch {
        if (!controller.signal.aborted) {
          setCommits([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoadingCommits(false);
      }
    }, 350);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsedRepo, branch, reloadNonce]);

  // 3. Auto-fetch changed files whenever a valid commitSha is selected/entered
  useEffect(() => {
    const trimmedSha = commitSha.trim();
    if (!parsedRepo || !/^[0-9a-fA-F]{6,40}$/.test(trimmedSha)) {
      setCommitFiles([]);
      setCommitFilesError(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingCommitFiles(true);
      setCommitFilesError(null);
      try {
        const files = await fetchGithubCommitFiles(
          parsedRepo.owner,
          parsedRepo.repo,
          trimmedSha,
          { force: reloadNonce > 0, signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        setCommitFiles(files);
        // Auto-populate changed_files with all files from the selected commit
        setChangedFiles(files.map((f) => f.filename));
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : "UNKNOWN";
        setCommitFiles([]);
        if (msg === "GITHUB_NOT_FOUND") {
          setCommitFilesError(
            pick(
              "Commit SHA not found on GitHub.",
              "Không tìm thấy commit SHA này trên GitHub.",
            ),
          );
        } else if (msg === "GITHUB_RATE_LIMIT") {
          setCommitFilesError(
            pick(
              "GitHub API rate limit reached; edit changed_files manually below.",
              "Chạm giới hạn GitHub API; hãy chỉnh changed_files thủ công bên dưới.",
            ),
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoadingCommitFiles(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [parsedRepo, commitSha, reloadNonce, pick]);

  const commitFileNamesSet = useMemo(
    () => new Set(commitFiles.map((f) => f.filename)),
    [commitFiles],
  );

  const selectedFilesSet = useMemo(() => new Set(changedFiles), [changedFiles]);

  const customAddedFiles = useMemo(
    () => changedFiles.filter((f) => !commitFileNamesSet.has(f)),
    [changedFiles, commitFileNamesSet],
  );

  const changedFilesText = useMemo(
    () => changedFiles.join("\n"),
    [changedFiles],
  );

  function handleRawChangedFilesChange(rawText: string) {
    const next = Array.from(
      new Set(
        rawText.split(/\r?\n/).map(normalizeFilePathInput).filter(Boolean),
      ),
    );
    setChangedFiles(next);
  }

  function toggleCommitFile(filename: string) {
    setChangedFiles((prev) =>
      prev.includes(filename)
        ? prev.filter((f) => f !== filename)
        : [...prev, filename],
    );
  }

  function handleSelectAllCommitFiles() {
    const merged = Array.from(
      new Set([...commitFiles.map((f) => f.filename), ...customAddedFiles]),
    );
    setChangedFiles(merged);
  }

  function handleSelectCodeOnlyCommitFiles() {
    const codeOnly = commitFiles
      .filter((f) => isLikelySourceCodeFile(f.filename))
      .map((f) => f.filename);
    setChangedFiles(codeOnly);
  }

  function handleClearChangedFiles() {
    setChangedFiles([]);
  }

  function handleAddCustomFile() {
    const normalized = normalizeFilePathInput(customFileInput);
    if (!normalized) return;
    setChangedFiles((prev) =>
      prev.includes(normalized) ? prev : [...prev, normalized],
    );
    setCustomFileInput("");
  }

  function handleRemoveFile(filename: string) {
    setChangedFiles((prev) => prev.filter((f) => f !== filename));
  }

  function handleSelectBranch(nextBranch: string) {
    setBranch(nextBranch);
    setCommitSha("");
    setCommitFiles([]);
    setChangedFiles([]);
    setBranchMenuOpen(false);
  }

  function handleSelectCommit(sha: string) {
    setCommitSha(sha);
    setCommitMenuOpen(false);
    if (!sha) {
      setCommitFiles([]);
      setChangedFiles([]);
    }
  }

  const effectiveCommitSha = commitSha.trim() || null;

  async function handleRun(e: FormEvent) {
    e.preventDefault();
    if (!apiKey.trim()) {
      onNotify(
        pick(
          "Paste an API key (docai_live_... or docai_test_...) before running.",
          "Vui lòng dán API Key (docai_live_... hoặc docai_test_...) trước khi chạy.",
        ),
        "error",
      );
      return;
    }

    stopPolling();
    setSubmitting(true);
    setJobId(null);
    setJobStatus(null);
    setProgress(null);
    setResultSummary(null);

    try {
      const created = await portalApi.triggerAnalyze(apiKey.trim(), {
        repo_url: repoUrl.trim(),
        branch: branch.trim() || "main",
        commit_sha: effectiveCommitSha,
        changed_files: changedFiles,
        granularity,
      });

      setJobId(created.job_id);
      setJobStatus(created.status);
      onNotify(
        pick(
          `Created job ${created.job_id}. Polling progress automatically...`,
          `Đã tạo job ${created.job_id}. Đang tự động theo dõi tiến độ...`,
        ),
      );

      setPolling(true);
      const pollOnce = async () => {
        try {
          const data = await portalApi.pollJobStatus(
            apiKey.trim(),
            created.job_id,
          );
          setJobStatus(data.status);
          if (data.progress) setProgress(data.progress);

          if (data.status === "done" || data.status === "failed") {
            stopPolling();
            setResultSummary({
              commit_sha: data.commit_sha,
              nodesCount: data.code_map?.length ?? 0,
              docsCount: data.documents?.length ?? 0,
              error: data.error,
            });
          }
        } catch (pollErr) {
          stopPolling();
          onNotify(
            pollErr instanceof Error
              ? pollErr.message
              : pick(
                  "Error polling job status.",
                  "Lỗi khi kiểm tra tiến độ job.",
                ),
            "error",
          );
        }
      };

      await pollOnce();
      if (pollTimerRef.current === null) {
        pollTimerRef.current = setInterval(() => {
          void pollOnce();
        }, 3000);
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("POST /analyze request failed.", "Gọi API /analyze thất bại."),
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const trimmedKey = apiKey.trim();
  const displayKey = revealKey
    ? trimmedKey || "docai_live_YOUR_API_KEY"
    : maskApiKey(trimmedKey);
  const copyableKey = revealKey
    ? trimmedKey || "docai_live_YOUR_API_KEY"
    : "docai_live_YOUR_API_KEY";

  const payloadObject = {
    repo_url: repoUrl.trim(),
    branch: branch.trim() || "main",
    commit_sha: effectiveCommitSha,
    changed_files: changedFiles,
    granularity,
  };

  const requestBody = JSON.stringify(payloadObject, null, 2);

  const buildCurlSnippet = (
    keyText: string,
  ) => `curl -X POST "${API_BASE_URL}/api/v1/docs/analyze" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${keyText}" \\
  -d '${JSON.stringify(payloadObject)}'`;

  const buildTsSnippet = (
    keyText: string,
  ) => `const res = await fetch("${API_BASE_URL}/api/v1/docs/analyze", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": "${keyText}",
  },
  body: JSON.stringify(${requestBody.replace(/\n/g, "\n  ")}),
});
const { job_id } = await res.json();
console.log("Created job:", job_id);`;

  const curlDisplaySnippet = buildCurlSnippet(displayKey);
  const curlCopySnippet = buildCurlSnippet(copyableKey);
  const tsDisplaySnippet = buildTsSnippet(displayKey);
  const tsCopySnippet = buildTsSnippet(copyableKey);

  function copySnippet(kind: "curl" | "ts", text: string) {
    void navigator.clipboard.writeText(text);
    setCopiedSnippet(kind);
    setTimeout(() => setCopiedSnippet(null), 2000);
  }

  const selectedCommitObj = commits.find(
    (c) => c.sha.toLowerCase() === commitSha.trim().toLowerCase(),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          API Playground
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {pick(
            "Test POST /analyze and GET /jobs/:job_id directly with live GitHub branch, commit, and changed-file introspection.",
            "Kiểm thử trực tiếp POST /analyze và GET /jobs/:job_id với dữ liệu nhánh, commit và file thay đổi thật từ GitHub.",
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Request Form */}
        <form
          onSubmit={handleRun}
          className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Terminal className="h-4 w-4 text-slate-700 dark:text-[#3ECF8E]" />
            {pick("Request configuration", "Cấu hình Request")}
          </div>

          {/* API Key */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Header <code className="font-mono">X-API-Key</code>
              </label>
              <button
                type="button"
                onClick={() => setRevealKey((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
              >
                {revealKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
                {revealKey
                  ? pick("Hide key", "Ẩn key")
                  : pick("Show key", "Hiện key")}
              </button>
            </div>
            <div className="relative">
              <input
                type={revealKey ? "text" : "password"}
                required
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={pick(
                  "Paste your key (docai_live_... or docai_test_...)",
                  "Dán key vừa tạo (docai_live_... hoặc docai_test_...)",
                )}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E] dark:focus:ring-[#3ECF8E]/20"
              />
              <button
                type="button"
                onClick={() => setRevealKey((prev) => !prev)}
                title={
                  revealKey
                    ? pick("Hide API key", "Ẩn API Key")
                    : pick("Show API key", "Hiện API Key")
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
              >
                {revealKey ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* GitHub Repository URL with live sync */}
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                GitHub Repository URL
              </label>
              {parsedRepo && (
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  disabled={loadingRepo}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-slate-500 transition-colors hover:text-slate-800 disabled:opacity-50 dark:text-slate-400 dark:hover:text-[#3ECF8E]"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingRepo ? "animate-spin" : ""}`}
                  />
                  {pick("Sync GitHub", "Đồng bộ GitHub")}
                </button>
              )}
            </div>
            <input
              type="url"
              required
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/owner/repository"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
            />

            {/* GitHub Sync Status */}
            {loadingRepo && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                {pick(
                  "Fetching branches & commits from GitHub...",
                  "Đang tải danh sách nhánh & commit từ GitHub...",
                )}
              </p>
            )}
            {!loadingRepo && repoMeta && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-emerald-700 dark:text-emerald-300">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-medium dark:bg-emerald-500/15">
                  <GitBranch className="h-3 w-3" />
                  {repoMeta.branches.length}{" "}
                  {pick(
                    repoMeta.branches.length === 1 ? "branch" : "branches",
                    "nhánh",
                  )}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {pick("Default:", "Mặc định:")}{" "}
                  <code className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                    {repoMeta.defaultBranch}
                  </code>
                </span>
                {repoMeta.language && (
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-white/[0.08] dark:text-slate-300">
                    {repoMeta.language}
                  </span>
                )}
              </div>
            )}
            {!loadingRepo && repoError && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{repoError}</span>
              </p>
            )}
          </div>

          {/* Branch Combobox & Granularity */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div ref={branchDropdownRef} className="relative">
              <label className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3.5 w-3.5 text-slate-400" />
                  Branch
                </span>
                {repoMeta && (
                  <span className="text-[11px] font-normal text-slate-400">
                    {pick("Pick or type", "Chọn hoặc nhập")}
                  </span>
                )}
              </label>
              <div className="relative flex">
                <input
                  type="text"
                  value={branch}
                  onChange={(e) => {
                    setBranch(e.target.value);
                    setCommitSha("");
                  }}
                  onFocus={() => {
                    if (repoMeta?.branches.length) setBranchMenuOpen(true);
                  }}
                  placeholder="main"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
                />
                <button
                  type="button"
                  onClick={() => setBranchMenuOpen((open) => !open)}
                  disabled={!repoMeta?.branches.length}
                  title={pick(
                    "Choose branch from GitHub",
                    "Chọn nhánh từ GitHub",
                  )}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-white/[0.08] dark:hover:text-white"
                >
                  <ChevronDown
                    className={`h-4 w-4 transition-transform ${branchMenuOpen ? "rotate-180" : ""}`}
                  />
                </button>
              </div>

              {branchMenuOpen && repoMeta && repoMeta.branches.length > 0 && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-white/[0.12] dark:bg-[#161B26]">
                  {repoMeta.branches.map((bName) => {
                    const isSelected = bName === branch.trim();
                    const isDefault = bName === repoMeta.defaultBranch;
                    return (
                      <button
                        key={bName}
                        type="button"
                        onClick={() => handleSelectBranch(bName)}
                        className={`flex w-full cursor-pointer items-center justify-between px-3 py-1.5 text-left font-mono text-xs transition-colors ${
                          isSelected
                            ? "bg-slate-900 text-white dark:bg-[#3ECF8E]/20 dark:text-[#3ECF8E]"
                            : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                        }`}
                      >
                        <span className="truncate">{bName}</span>
                        <span className="ml-2 flex shrink-0 items-center gap-1.5">
                          {isDefault && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-sans text-[10px] font-semibold ${
                                isSelected
                                  ? "bg-white/20 text-white dark:bg-[#3ECF8E]/25 dark:text-[#3ECF8E]"
                                  : "bg-slate-100 text-slate-500 dark:bg-white/[0.08] dark:text-slate-400"
                              }`}
                            >
                              default
                            </span>
                          )}
                          {isSelected && <Check className="h-3.5 w-3.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {pick("Granularity", "Độ mịn tài liệu")}
              </label>
              <select
                value={granularity}
                onChange={(e) =>
                  setGranularity(e.target.value as "node" | "module")
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
              >
                <option value="node">
                  {pick("node (Per function)", "node (Chi tiết từng hàm)")}
                </option>
                <option value="module">
                  {pick(
                    "module (Grouped summary)",
                    "module (Tổng hợp theo module)",
                  )}
                </option>
              </select>
            </div>
          </div>

          {/* Commit SHA Combobox (Editable + Dropdown) */}
          <div ref={commitDropdownRef} className="relative">
            <div className="mb-1 flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <GitCommitHorizontal className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  commit_sha{" "}
                  <span className="font-normal text-slate-400">
                    (
                    {pick(
                      "optional — blank = latest HEAD",
                      "tùy chọn — để trống = HEAD mới nhất",
                    )}
                    )
                  </span>
                </span>
              </label>
              {loadingCommits && (
                <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  {pick("Loading commits...", "Đang tải commits...")}
                </span>
              )}
            </div>

            <div className="relative flex">
              <input
                type="text"
                value={commitSha}
                onChange={(e) => setCommitSha(e.target.value)}
                onFocus={() => {
                  if (commits.length > 0) setCommitMenuOpen(true);
                }}
                placeholder={pick(
                  "Latest HEAD (null) — or pick/paste a commit SHA...",
                  "HEAD mới nhất (null) — hoặc chọn/dán mã commit SHA...",
                )}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-16 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E]"
              />
              {commitSha.trim() && (
                <button
                  type="button"
                  onClick={() => handleSelectCommit("")}
                  title={pick(
                    "Reset to latest HEAD (null)",
                    "Đặt lại về HEAD mới nhất (null)",
                  )}
                  className="absolute right-8 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/[0.08] dark:hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setCommitMenuOpen((open) => !open)}
                disabled={commits.length === 0}
                title={pick(
                  "Choose commit from GitHub",
                  "Chọn commit từ GitHub",
                )}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-white/[0.08] dark:hover:text-white"
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${commitMenuOpen ? "rotate-180" : ""}`}
                />
              </button>
            </div>

            {selectedCommitObj && (
              <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono font-semibold text-slate-700 dark:text-[#3ECF8E]">
                  {selectedCommitObj.shortSha}
                </span>{" "}
                — {selectedCommitObj.message}{" "}
                <span className="text-slate-400">
                  ({selectedCommitObj.author}
                  {selectedCommitObj.date
                    ? ` · ${formatCommitDate(selectedCommitObj.date, dateLocale)}`
                    : ""}
                  )
                </span>
              </p>
            )}

            {commitMenuOpen && commits.length > 0 && (
              <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-white/[0.12] dark:bg-[#161B26]">
                <button
                  type="button"
                  onClick={() => handleSelectCommit("")}
                  className={`flex w-full cursor-pointer items-center justify-between border-b border-slate-100 px-3 py-2 text-left text-xs transition-colors dark:border-white/[0.06] ${
                    !commitSha.trim()
                      ? "bg-slate-900 text-white dark:bg-[#3ECF8E]/20 dark:text-[#3ECF8E]"
                      : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  <span className="font-medium">
                    {pick(
                      "Latest HEAD (auto — commit_sha: null)",
                      "HEAD mới nhất (tự động — commit_sha: null)",
                    )}
                  </span>
                  {!commitSha.trim() && <Check className="h-3.5 w-3.5" />}
                </button>

                {commits.map((c) => {
                  const isSelected =
                    c.sha.toLowerCase() === commitSha.trim().toLowerCase();
                  return (
                    <button
                      key={c.sha}
                      type="button"
                      onClick={() => handleSelectCommit(c.sha)}
                      className={`flex w-full cursor-pointer flex-col gap-0.5 px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? "bg-slate-900 text-white dark:bg-[#3ECF8E]/20 dark:text-white"
                          : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono text-xs font-semibold ${
                            isSelected
                              ? "text-emerald-300 dark:text-[#3ECF8E]"
                              : "text-slate-900 dark:text-[#3ECF8E]"
                          }`}
                        >
                          {c.shortSha}
                        </span>
                        <span
                          className={`text-[10px] ${
                            isSelected ? "text-slate-300" : "text-slate-400"
                          }`}
                        >
                          {c.author}
                          {c.date
                            ? ` · ${formatCommitDate(c.date, dateLocale)}`
                            : ""}
                        </span>
                      </div>
                      <span
                        className={`truncate text-xs ${
                          isSelected
                            ? "text-slate-100"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {c.message}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive changed_files Picker + Editable Mode */}
          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-white/[0.08] dark:bg-[#11151E]/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <FileCode2 className="h-3.5 w-3.5 text-slate-400" />
                  changed_files
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    changedFiles.length === 0
                      ? "bg-slate-200/80 text-slate-600 dark:bg-white/[0.08] dark:text-slate-400"
                      : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                  }`}
                >
                  {changedFiles.length === 0
                    ? pick("0 (Full repo)", "0 (Toàn bộ repo)")
                    : pick(
                        `${changedFiles.length} selected`,
                        `Đã chọn ${changedFiles.length}`,
                      )}
                </span>
              </div>

              <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px] dark:border-white/[0.1] dark:bg-[#161B26]">
                <button
                  type="button"
                  onClick={() => setChangedFilesMode("picker")}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors ${
                    changedFilesMode === "picker"
                      ? "bg-slate-900 text-white dark:bg-[#3ECF8E] dark:text-[#07150E]"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <ListChecks className="h-3 w-3" />
                  {pick("Picker", "Chọn file")}
                </button>
                <button
                  type="button"
                  onClick={() => setChangedFilesMode("raw")}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors ${
                    changedFilesMode === "raw"
                      ? "bg-slate-900 text-white dark:bg-[#3ECF8E] dark:text-[#07150E]"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  <Code2 className="h-3 w-3" />
                  {pick("Edit raw", "Sửa tay")}
                </button>
              </div>
            </div>

            {/* Quick actions when commit files exist or files are selected */}
            {(commitFiles.length > 0 || changedFiles.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {commitFiles.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleSelectAllCommitFiles}
                      className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                    >
                      {pick(
                        `Select all (${commitFiles.length})`,
                        `Chọn tất cả (${commitFiles.length})`,
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleSelectCodeOnlyCommitFiles}
                      className="cursor-pointer rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                    >
                      {pick("Code files only", "Chỉ file code")}
                    </button>
                  </>
                )}
                {changedFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearChangedFiles}
                    className="cursor-pointer rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                  >
                    {pick(
                      "Clear all (Full repo)",
                      "Bỏ chọn hết (Quét toàn repo)",
                    )}
                  </button>
                )}
              </div>
            )}

            {loadingCommitFiles && (
              <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin" />
                {pick(
                  "Loading files changed in this commit...",
                  "Đang tải danh sách file thay đổi của commit...",
                )}
              </p>
            )}
            {!loadingCommitFiles && commitFilesError && (
              <p className="flex items-start gap-1.5 text-[11px] text-amber-700 dark:text-amber-300">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{commitFilesError}</span>
              </p>
            )}

            {changedFilesMode === "picker" ? (
              <div className="space-y-2">
                {/* Auto-loaded files from selected commit */}
                {commitFiles.length > 0 && (
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1.5 dark:border-white/[0.08] dark:bg-[#161B26]">
                    {commitFiles.map((file) => {
                      const checked = selectedFilesSet.has(file.filename);
                      const badge = getFileStatusBadge(file.status);
                      return (
                        <label
                          key={file.filename}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs transition-colors ${
                            checked
                              ? "bg-emerald-50/70 text-slate-900 dark:bg-emerald-500/10 dark:text-white"
                              : "text-slate-500 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-white/[0.04]"
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCommitFile(file.filename)}
                              className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-slate-900 dark:accent-[#3ECF8E]"
                            />
                            <span
                              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono text-[10px] font-bold ${badge.className}`}
                              title={file.status}
                            >
                              {badge.label}
                            </span>
                            <span className="truncate font-mono text-[11px]">
                              {file.filename}
                            </span>
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums">
                            {file.additions > 0 && (
                              <span className="text-emerald-600 dark:text-emerald-400">
                                +{file.additions}
                              </span>
                            )}
                            {file.additions > 0 && file.deletions > 0 && " "}
                            {file.deletions > 0 && (
                              <span className="text-rose-600 dark:text-rose-400">
                                -{file.deletions}
                              </span>
                            )}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {/* Custom / manually added file chips */}
                {customAddedFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {customAddedFiles.map((filePath) => (
                      <span
                        key={filePath}
                        className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] text-slate-700 dark:border-white/[0.12] dark:bg-[#161B26] dark:text-slate-200"
                      >
                        <span className="truncate">{filePath}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFile(filePath)}
                          className="cursor-pointer rounded text-slate-400 transition-colors hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                {/* Inline add custom path */}
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customFileInput}
                    onChange={(e) => setCustomFileInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomFile();
                      }
                    }}
                    placeholder={pick(
                      "Add a custom file path (e.g. src/services/auth.ts) & press Enter...",
                      "Thêm đường dẫn file bất kỳ (VD: src/services/auth.ts) rồi nhấn Enter...",
                    )}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#161B26] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomFile}
                    disabled={!customFileInput.trim()}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/[0.14] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-white/[0.08]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {pick("Add", "Thêm")}
                  </button>
                </div>

                {commitFiles.length === 0 &&
                  changedFiles.length === 0 &&
                  !loadingCommitFiles && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {pick(
                        "Select a commit above to auto-load its changed files, or leave empty to analyze the full repository.",
                        "Chọn 1 commit ở trên để tự tải các file thay đổi, hoặc để trống để phân tích toàn bộ repo.",
                      )}
                    </p>
                  )}
              </div>
            ) : (
              <textarea
                rows={4}
                value={changedFilesText}
                onChange={(e) => handleRawChangedFilesChange(e.target.value)}
                placeholder={pick(
                  "One relative path per line (e.g. server/routes/auth.js). Leave blank to analyze the full repository...",
                  "Mỗi dòng 1 đường dẫn tương đối (VD: server/routes/auth.js). Để trống để phân tích toàn bộ repo...",
                )}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#161B26] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E]"
              />
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-[#3ECF8E] dark:text-[#07150E] dark:hover:bg-[#4ae29d]"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {pick(
                "Send POST /api/v1/docs/analyze",
                "Gửi POST /api/v1/docs/analyze",
              )}
            </button>

            {polling && (
              <button
                type="button"
                onClick={stopPolling}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
              >
                <Square className="h-3.5 w-3.5" />
                {pick("Stop polling", "Dừng polling")}
              </button>
            )}
          </div>

          {/* Live Run Output */}
          {jobId && (
            <div className="mt-4 space-y-3 border-t border-slate-200 pt-4 dark:border-white/[0.08]">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                  {jobId}
                </span>
                <span
                  className={`rounded-md px-2 py-0.5 font-semibold ${
                    jobStatus === "done"
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
                      : jobStatus === "failed"
                        ? "bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                        : "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                  }`}
                >
                  {jobStatus}
                </span>
              </div>

              {jobStatus === "processing" && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs text-slate-600 tabular-nums dark:text-slate-300">
                    <span>
                      {progress?.message ??
                        pick(
                          "Initializing pipeline...",
                          "Đang khởi tạo pipeline...",
                        )}
                    </span>
                    <span className="font-semibold">
                      {progress?.percent ?? 0}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.1]">
                    <div
                      className="h-full rounded-full bg-emerald-600 transition-[width] duration-300 dark:bg-[#3ECF8E]"
                      style={{ width: `${progress?.percent ?? 5}%` }}
                    />
                  </div>
                  {progress && (
                    <div className="flex justify-between text-xs text-slate-400 tabular-nums dark:text-slate-500">
                      <span>
                        {pick("Stage", "Giai đoạn")}: {progress.stage}
                      </span>
                      <span>
                        {progress.completed_steps}/{progress.total_steps}{" "}
                        {pick("steps", "bước")} / {progress.elapsed_seconds}s
                      </span>
                    </div>
                  )}
                </div>
              )}

              {resultSummary && (
                <div className="pt-1 text-xs">
                  {resultSummary.error ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700 break-words [overflow-wrap:anywhere] dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300">
                      <strong className="font-mono">
                        {resultSummary.error.code}:
                      </strong>{" "}
                      <span>{resultSummary.error.message}</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 tabular-nums dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#11151E]">
                      <div className="p-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Commit
                        </div>
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {resultSummary.commit_sha?.slice(0, 8) ?? "-"}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Code map
                        </div>
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {resultSummary.nodesCount} nodes
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Documents
                        </div>
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {resultSummary.docsCount} files
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Collapsible Live Stream Logs */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowLiveLogs((v) => !v)}
                  className="mb-2 inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 transition-colors hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                >
                  {showLiveLogs ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5" />
                  )}
                  {pick("Live execution logs", "Xem log chạy thời gian thực")}
                </button>
                {showLiveLogs && (
                  <LiveLogViewer
                    token={token}
                    apiKey={apiKey}
                    jobId={jobId}
                    jobStatus={jobStatus}
                    compact
                  />
                )}
              </div>
            </div>
          )}
        </form>

        {/* Right: Ready-to-copy Snippets (Masked by Default) */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#161B26] dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#3ECF8E]" />
              {revealKey
                ? pick(
                    "Live API key is visible in snippets. Hide before sharing your screen.",
                    "Đang hiện API Key thật trong snippet. Hãy ẩn trước khi chia sẻ màn hình.",
                  )
                : pick(
                    "API key is masked in snippets and copy output.",
                    "API Key đang được che an toàn trong snippet và lệnh Copy.",
                  )}
            </span>
            <button
              type="button"
              onClick={() => setRevealKey((prev) => !prev)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.12] dark:bg-[#11151E] dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              {revealKey ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {revealKey ? pick("Hide", "Ẩn") : pick("Show", "Hiện")}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#161B26] p-5 text-slate-100 shadow-2xs dark:border-white/[0.09] dark:bg-[#11151E]">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                cURL snippet
              </span>
              <button
                type="button"
                onClick={() => copySnippet("curl", curlCopySnippet)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.14]"
              >
                {copiedSnippet === "curl" ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedSnippet === "curl" ? pick("Copied", "Đã chép") : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
              {curlDisplaySnippet}
            </pre>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#161B26] p-5 text-slate-100 shadow-2xs dark:border-white/[0.09] dark:bg-[#11151E]">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                TypeScript / JavaScript fetch
              </span>
              <button
                type="button"
                onClick={() => copySnippet("ts", tsCopySnippet)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:bg-white/[0.14]"
              >
                {copiedSnippet === "ts" ? (
                  <Check className="h-3 w-3 text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                {copiedSnippet === "ts" ? pick("Copied", "Đã chép") : "Copy"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-sky-300">
              {tsDisplaySnippet}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
