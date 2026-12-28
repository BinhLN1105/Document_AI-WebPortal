import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Play,
  ShieldCheck,
  Square,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LiveLogViewer } from "../components/LiveLogViewer";
import { API_BASE_URL, portalApi } from "../lib/api";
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

export function PlaygroundPage({ token, onNotify }: PlaygroundPageProps) {
  const { pick } = useLanguage();
  const [apiKey, setApiKey] = useState("");
  const [revealKey, setRevealKey] = useState(false);
  const [showLiveLogs, setShowLiveLogs] = useState(true);
  const [repoUrl, setRepoUrl] = useState("https://github.com/LeMinhSang2k5/TodoAppCloud");
  const [branch, setBranch] = useState("main");
  const [granularity, setGranularity] = useState<"node" | "module">("node");
  const [changedFilesText, setChangedFilesText] = useState("");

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
  const [copiedSnippet, setCopiedSnippet] = useState<"curl" | "ts" | null>(null);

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

  const changedFiles = changedFilesText
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  async function handleRun(e: FormEvent) {
    e.preventDefault();
    if (!apiKey.trim()) {
      onNotify(
        pick(
          "Paste an API key (docai_live_... or docai_test_...) before running.",
          "Vui lòng dán API Key (docai_live_... hoặc docai_test_...) trước khi chạy."
        ),
        "error"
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
        commit_sha: null,
        changed_files: changedFiles,
        granularity,
      });

      setJobId(created.job_id);
      setJobStatus(created.status);
      onNotify(
        pick(
          `Created job ${created.job_id}. Polling progress automatically...`,
          `Đã tạo job ${created.job_id}. Đang tự động theo dõi tiến độ...`
        )
      );

      setPolling(true);
      const pollOnce = async () => {
        try {
          const data = await portalApi.pollJobStatus(apiKey.trim(), created.job_id);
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
              : pick("Error polling job status.", "Lỗi khi kiểm tra tiến độ job."),
            "error"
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
        "error"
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

  const requestBody = JSON.stringify(
    {
      repo_url: repoUrl.trim(),
      branch: branch.trim() || "main",
      commit_sha: null,
      changed_files: changedFiles,
      granularity,
    },
    null,
    2
  );

  const buildCurlSnippet = (keyText: string) => `curl -X POST "${API_BASE_URL}/api/v1/docs/analyze" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${keyText}" \\
  -d '${JSON.stringify({
    repo_url: repoUrl.trim(),
    branch: branch.trim() || "main",
    commit_sha: null,
    changed_files: changedFiles,
    granularity,
  })}'`;

  const buildTsSnippet = (keyText: string) => `const res = await fetch("${API_BASE_URL}/api/v1/docs/analyze", {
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          API Playground
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {pick(
            "Test POST /analyze and GET /jobs/:job_id directly against the live backend using your API key.",
            "Kiểm thử trực tiếp cặp endpoint POST /analyze và GET /jobs/:job_id bằng API Key thật của bạn."
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Request Form */}
        <form
          onSubmit={handleRun}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Terminal className="h-4 w-4 text-slate-700 dark:text-[#3ECF8E]" />
            {pick("Request configuration", "Cấu hình Request")}
          </div>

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
                {revealKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {revealKey ? pick("Hide key", "Ẩn key") : pick("Show key", "Hiện key")}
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
                  "Dán key vừa tạo (docai_live_... hoặc docai_test_...)"
                )}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-9 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E] dark:focus:ring-[#3ECF8E]/20"
              />
              <button
                type="button"
                onClick={() => setRevealKey((prev) => !prev)}
                title={revealKey ? pick("Hide API key", "Ẩn API Key") : pick("Show API key", "Hiện API Key")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
              >
                {revealKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              GitHub Repository URL
            </label>
            <input
              type="url"
              required
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Branch
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {pick("Granularity", "Độ mịn tài liệu")}
              </label>
              <select
                value={granularity}
                onChange={(e) => setGranularity(e.target.value as "node" | "module")}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
              >
                <option value="node">
                  {pick("node (Per function)", "node (Chi tiết từng hàm)")}
                </option>
                <option value="module">
                  {pick("module (Grouped summary)", "module (Tổng hợp theo module)")}
                </option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {pick(
                "changed_files (optional, one path per line)",
                "changed_files (tùy chọn, mỗi dòng 1 đường dẫn file)"
              )}
            </label>
            <textarea
              rows={3}
              value={changedFilesText}
              onChange={(e) => setChangedFilesText(e.target.value)}
              placeholder={pick(
                "Leave blank to analyze the full repository...",
                "Để trống để phân tích toàn bộ repo..."
              )}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E]"
            />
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
              {pick("Send POST /api/v1/docs/analyze", "Gửi POST /api/v1/docs/analyze")}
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
                      {progress?.message ?? pick("Initializing pipeline...", "Đang khởi tạo pipeline...")}
                    </span>
                    <span className="font-semibold">{progress?.percent ?? 0}%</span>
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
                        {progress.completed_steps}/{progress.total_steps} {pick("steps", "bước")} /{" "}
                        {progress.elapsed_seconds}s
                      </span>
                    </div>
                  )}
                </div>
              )}

              {resultSummary && (
                <div className="pt-1 text-xs">
                  {resultSummary.error ? (
                    <div className="text-rose-700 dark:text-rose-400">
                      <strong>{resultSummary.error.code}:</strong> {resultSummary.error.message}
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 divide-x divide-slate-200 rounded-lg border border-slate-200 bg-slate-50 tabular-nums dark:divide-white/[0.08] dark:border-white/[0.08] dark:bg-[#11151E]">
                      <div className="p-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Commit</div>
                        <div className="font-mono font-semibold text-slate-800 dark:text-slate-100">
                          {resultSummary.commit_sha?.slice(0, 8) ?? "-"}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Code map</div>
                        <div className="font-semibold text-slate-800 dark:text-slate-100">
                          {resultSummary.nodesCount} nodes
                        </div>
                      </div>
                      <div className="p-2.5">
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Documents</div>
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
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 dark:border-white/[0.08] dark:bg-[#161B26] dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-[#3ECF8E]" />
              {revealKey
                ? pick(
                    "Live API key is visible in snippets. Hide before sharing your screen.",
                    "Đang hiện API Key thật trong snippet. Hãy ẩn trước khi chia sẻ màn hình."
                  )
                : pick(
                    "API key is masked in snippets and copy output.",
                    "API Key đang được che an toàn trong snippet và lệnh Copy."
                  )}
            </span>
            <button
              type="button"
              onClick={() => setRevealKey((prev) => !prev)}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-white/[0.12] dark:bg-[#11151E] dark:text-slate-200 dark:hover:bg-white/[0.08]"
            >
              {revealKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {revealKey ? pick("Hide", "Ẩn") : pick("Show", "Hiện")}
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#161B26] p-5 text-slate-100 shadow-2xs dark:border-white/[0.09] dark:bg-[#11151E]">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">cURL snippet</span>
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
