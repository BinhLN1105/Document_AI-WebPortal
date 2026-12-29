import { Play, Square, Terminal } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { ApiKeyField, maskApiKey } from "@/components/ApiKeyField";
import { AnalyzeRequestFields } from "@/components/AnalyzeRequestFields";
import { LiveLogViewer } from "@/components/LiveLogViewer";
import {
  Button,
  CodeBlock,
  EmptyState,
  JobStatusBadge,
  Notice,
  PageHeader,
  Panel,
  ProgressBar,
} from "@/components/portal-kit";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { announceJobsChanged, API_BASE_URL, ApiClientError, portalApi } from "@/lib/api";
import { describeError, describeJobError } from "@/lib/errors";
import { useLanguage } from "@/lib/i18n";
import { useJobEvents } from "@/lib/live";
import { useAnalyzeRequest } from "@/lib/useAnalyzeRequest";
import type { JobProgress, JobStatus } from "@/types";

const DEFAULT_REPO = "https://github.com/LeMinhSang2k5/TodoAppCloud";
const DEFAULT_REPO_BRANCH = "master";
/** Repository typed on the landing page before signing in. */
const PENDING_REPO_KEY = "codedoc_pending_repo";

function readPendingRepo(): string | null {
  try {
    return sessionStorage.getItem(PENDING_REPO_KEY);
  } catch {
    return null;
  }
}

type View = "analyze" | "curl";

/**
 * Beside each other, the panels are as tall as their content but never reach past the window:
 * the file list and the log give way first, then the panel itself scrolls.
 */
const PANEL = "flex min-w-0 flex-col lg:max-h-[max(26rem,calc(100dvh-21.75rem))]";
const FIELDS = "relative flex min-h-0 flex-col gap-4 overflow-y-auto p-5 sm:px-6";

/** The job being followed, kept per user so a reload or another tab picks it up. */
const jobStorageKey = (userId: string) => `codedoc_playground_job:${userId}`;

function readSavedJob(userId: string): string | null {
  try {
    return localStorage.getItem(jobStorageKey(userId));
  } catch {
    return null;
  }
}

function saveJob(userId: string, jobId: string | null): void {
  try {
    if (jobId) localStorage.setItem(jobStorageKey(userId), jobId);
    else localStorage.removeItem(jobStorageKey(userId));
  } catch {
    // Storage is blocked: the job still runs, it just is not remembered.
  }
}

interface PlaygroundPageProps {
  token: string;
  userId: string;
  canRun: boolean;
  onNotify: (msg: string, type?: "success" | "error") => void;
  onOpenJob: (jobId: string) => void;
}

export function PlaygroundPage({ token, userId, canRun, onNotify, onOpenJob }: PlaygroundPageProps) {
  const { pick } = useLanguage();
  const [view, setView] = useState<View>("analyze");
  const [initialRequest] = useState(() => {
    const pending = readPendingRepo();
    // The branch of a typed repository is unknown until GitHub names its default.
    return pending
      ? { repoUrl: pending, branch: "" }
      : { repoUrl: DEFAULT_REPO, branch: DEFAULT_REPO_BRANCH };
  });
  const request = useAnalyzeRequest(initialRequest);
  const restoreRequest = useRef(request.restore);
  restoreRequest.current = request.restore;

  const [apiKey, setApiKey] = useState("");
  const [keyRevealed, setKeyRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [jobId, setJobId] = useState<string | null>(() => readSavedJob(userId));
  const [jobStatus, setJobStatus] = useState<JobStatus | null>(null);
  const [progress, setProgress] = useState<JobProgress | null>(null);
  const [resultSummary, setResultSummary] = useState<{
    commit_sha?: string;
    nodesCount: number;
    docsCount: number;
    error?: { code: string; message: string };
  } | null>(null);
  const [snippetTab, setSnippetTab] = useState<"curl" | "ts">("curl");
  const [runError, setRunError] = useState<string | null>(null);
  const [pollError, setPollError] = useState<string | null>(null);

  /** True until a job remembered from an earlier visit has loaded. */
  const restoringRef = useRef(jobId !== null);
  const running = jobId !== null && (jobStatus === null || jobStatus === "processing");

  function trackJob(next: string | null) {
    saveJob(userId, next);
    setJobId(next);
    setJobStatus(next ? "processing" : null);
    setProgress(null);
    setResultSummary(null);
  }

  // Cleared in an effect, not in the initialiser, which StrictMode runs twice.
  useEffect(() => {
    try {
      sessionStorage.removeItem(PENDING_REPO_KEY);
    } catch {
      // Storage is blocked, so there was nothing to clear.
    }
  }, []);

  /** Asks about the followed job at once; set while one is followed. */
  const pollNowRef = useRef<(() => void) | null>(null);
  useJobEvents(({ job_id, status, progress: live }) => {
    if (job_id !== jobId) return;
    if (live) setProgress(live);
    else if (status !== "processing" && running) pollNowRef.current?.();
  });

  // Follows the job until it ends; also picks it up again after a reload.
  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    pollNowRef.current = () => {
      clearTimeout(timer);
      void poll(jobId!);
    };

    async function poll(id: string) {
      try {
        const { job, progress: live } = await portalApi.getJobDetail(token, id);
        if (stopped) return;
        if (restoringRef.current) {
          restoringRef.current = false;
          if (job.status === "processing") restoreRequest.current(job);
        }
        setPollError(null);
        setJobStatus(job.status);
        if (live) setProgress(live);
        if (job.status === "processing") {
          timer = setTimeout(() => void poll(id), 3000);
          return;
        }
        announceJobsChanged();
        setResultSummary({
          commit_sha: job.commit_sha ?? undefined,
          nodesCount: job.code_map?.length ?? 0,
          docsCount: job.documents?.length ?? 0,
          error: job.error ?? undefined,
        });
      } catch (err) {
        if (stopped) return;
        if (err instanceof ApiClientError && err.status === 404) {
          saveJob(userId, null);
          setJobId(null);
          setJobStatus(null);
          if (!restoringRef.current) setRunError(describeError(err, pick, err.message));
          restoringRef.current = false;
          return;
        }
        setPollError(
          describeError(
            err,
            pick,
            pick("Could not check the job's progress.", "Không kiểm tra được tiến độ job.")
          )
        );
        timer = setTimeout(() => void poll(id), 6000);
      }
    }

    void poll(jobId);
    return () => {
      stopped = true;
      clearTimeout(timer);
      pollNowRef.current = null;
    };
  }, [jobId, token, userId, pick]);

  async function handleRun(e: FormEvent) {
    e.preventDefault();
    if (running) return;
    setRunError(null);
    setPollError(null);
    setSubmitting(true);
    trackJob(null);

    try {
      const created = await portalApi.runPlayground(token, request.body, apiKey);

      restoringRef.current = false;
      trackJob(created.job_id);
      announceJobsChanged();
      onNotify(pick("Job started.", "Đã bắt đầu job."));
    } catch (err) {
      setRunError(
        describeError(err, pick, pick("Could not start the job.", "Không tạo được job."))
      );
    } finally {
      setSubmitting(false);
    }
  }

  const requestBody = JSON.stringify(request.body, null, 2);

  const typedKey = apiKey.trim();
  // Both tabs share the key, like the rest of the request.
  const keyField = {
    value: apiKey,
    onChange: setApiKey,
    revealed: keyRevealed,
    onRevealedChange: setKeyRevealed,
  };

  const curlSnippet = (key: string) => `curl -X POST "${API_BASE_URL}/api/v1/docs/analyze" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${key}" \\
  -d '${JSON.stringify(request.body)}'`;

  const tsSnippet = (key: string) => `const res = await fetch("${API_BASE_URL}/api/v1/docs/analyze", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-API-Key": "${key}",
  },
  body: JSON.stringify(${requestBody.replace(/\n/g, "\n  ")}),
});
const { job_id } = await res.json();
console.log("Created job:", job_id);`;

  const snippet = snippetTab === "curl" ? curlSnippet : tsSnippet;
  const snippetKey = typedKey || "YOUR_API_KEY";
  const shownKey = typedKey && !keyRevealed ? maskApiKey(typedKey) : snippetKey;

  // Both tabs edit the same request, so what you copy is what you would run.
  const requestFields = <AnalyzeRequestFields request={request} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Playground"
        description={pick(
          "Generate documentation for a GitHub repository, or copy the same request for your own code.",
          "Sinh tài liệu cho một repository GitHub, hoặc lấy đúng request đó để gọi từ code của bạn."
        )}
      />

      <Tabs value={view} onValueChange={(next) => setView(next as View)} className="space-y-6">
        <TabsList
          aria-label={pick("Playground view", "Phần của Playground")}
          className="flex gap-6 border-b border-line"
        >
          {(
            [
              { id: "analyze", label: pick("Analyze", "Phân tích"), icon: Play },
              { id: "curl", label: pick("Get cURL", "Lấy cURL"), icon: Terminal },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="relative flex h-11 cursor-pointer items-center gap-2 text-sm font-medium text-soft hover:text-ink data-[state=active]:text-accent"
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
              {view === id && (
                <motion.span
                  layoutId="playground-tab"
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="analyze" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <Panel className={PANEL}>
            <form onSubmit={handleRun} className="flex min-h-0 flex-col">
              <div className={`${FIELDS} pb-1`}>
                <ApiKeyField
                  {...keyField}
                  placeholder={pick("Leave empty to use Default key", "Để trống để dùng key Default")}
                />

                {requestFields}
              </div>

              <div className="shrink-0 space-y-4 px-5 pt-3 pb-5 sm:px-6">
                {!canRun && (
                  <Notice tone="warn">
                    {pick(
                      "Your account can only view data. Ask an admin for Developer access to run jobs.",
                      "Tài khoản của bạn chỉ xem được dữ liệu. Hãy nhờ Admin nâng quyền Developer để chạy job."
                    )}
                  </Notice>
                )}

                <AnimatePresence>
                  {(runError ?? pollError) && <Notice tone="bad">{runError ?? pollError}</Notice>}
                </AnimatePresence>

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant="primary" icon={Play} busy={submitting} disabled={!canRun || running || !request.ready}>
                    {running ? pick("Job running", "Job đang chạy") : pick("Start job", "Bắt đầu job")}
                  </Button>
                  {running && (
                    <Button
                      variant="danger"
                      icon={Square}
                      onClick={() => {
                        trackJob(null);
                        setPollError(null);
                        onNotify(
                          pick(
                            "Stopped following. The job keeps running; find it in Jobs.",
                            "Đã ngừng theo dõi. Job vẫn chạy, xem lại ở mục Jobs."
                          )
                        );
                      }}
                    >
                      {pick("Stop following", "Ngừng theo dõi")}
                    </Button>
                  )}
                </div>
              </div>
            </form>
          </Panel>

          {jobId ? (
            <Panel className={PANEL}>
              <div className={FIELDS}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg font-semibold">{pick("This job", "Job này")}</h2>
                    <p className="truncate font-mono text-[13px] text-faint">{jobId}</p>
                  </div>
                  {jobStatus && <JobStatusBadge status={jobStatus} />}
              </div>

              {jobStatus === "processing" && (
                <div>
                  <div className="mb-1.5 flex justify-between gap-3 text-sm text-soft">
                    <span>{progress?.message ?? pick("Waiting to start", "Đang chờ chạy")}</span>
                    <span className="font-mono tabular-nums">{progress?.percent ?? 0}%</span>
                  </div>
                  <ProgressBar
                    percent={progress?.percent ?? 0}
                    label={pick("Job progress", "Tiến độ job")}
                  />
                  {progress && (
                    <p className="mt-1.5 font-mono text-[13px] text-faint tabular-nums">
                      {pick(
                        `Step ${progress.completed_steps} of ${progress.total_steps}, ${progress.elapsed_seconds}s elapsed`,
                        `Bước ${progress.completed_steps}/${progress.total_steps}, đã chạy ${progress.elapsed_seconds} giây`
                      )}
                    </p>
                  )}
                </div>
              )}

              {resultSummary?.error && (
                <Notice tone="bad" title={resultSummary.error.code}>
                  {describeJobError(resultSummary.error, pick)}
                </Notice>
              )}
              {resultSummary && !resultSummary.error && (
                <Notice
                  tone="ok"
                  title={pick("Documentation is ready", "Tài liệu đã sẵn sàng")}
                  action={
                    <Button size="sm" onClick={() => onOpenJob(jobId)}>
                      {pick("Read documentation", "Đọc tài liệu")}
                    </Button>
                  }
                >
                  {pick(
                    `${resultSummary.docsCount} documents from ${resultSummary.nodesCount} code elements`,
                    `${resultSummary.docsCount} tài liệu từ ${resultSummary.nodesCount} thành phần code`
                  )}
                  {resultSummary.commit_sha &&
                    pick(
                      ` at commit ${resultSummary.commit_sha.slice(0, 8)}.`,
                      ` tại commit ${resultSummary.commit_sha.slice(0, 8)}.`
                    )}
                </Notice>
              )}

              <LiveLogViewer token={token} jobId={jobId} jobStatus={jobStatus} plain />
              </div>
            </Panel>
          ) : (
            <Panel>
              <EmptyState
                title={pick("No job running", "Chưa chạy job nào")}
                body={pick(
                  "Start a job to follow its progress and log here.",
                  "Bắt đầu một job để theo dõi tiến độ và log tại đây."
                )}
              />
            </Panel>
          )}
        </TabsContent>

        <TabsContent value="curl" className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <Panel className={PANEL}>
            <div className={FIELDS}>
              <ApiKeyField
                {...keyField}
                placeholder="YOUR_API_KEY"
              />
              {requestFields}
            </div>
          </Panel>
          <div className="min-w-0 space-y-3">
            <CodeBlock
              title={
                <ToggleGroup
                  type="single"
                  aria-label={pick("Code language", "Ngôn ngữ code")}
                  value={snippetTab}
                  onValueChange={(next) => next && setSnippetTab(next as "curl" | "ts")}
                  className="gap-1"
                >
                  {(
                    [
                      { id: "curl", label: "cURL" },
                      { id: "ts", label: "TypeScript" },
                    ] as const
                  ).map((tab) => (
                    <ToggleGroupItem
                      key={tab.id}
                      value={tab.id}
                      className="text-code-faint hover:text-white data-[state=on]:bg-white/15 data-[state=on]:text-white"
                    >
                      {tab.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              }
              code={snippet(shownKey)}
              copyText={snippet(snippetKey)}
            />
            <p className="text-[13px] leading-relaxed text-soft">
              {typedKey ? (
                pick(
                  "The copied code contains your full key. Do not share it or commit it.",
                  "Đoạn code được chép có chứa key đầy đủ. Đừng chia sẻ hay commit nó."
                )
              ) : (
                <>
                  {pick("Replace YOUR_API_KEY with a key from ", "Thay YOUR_API_KEY bằng key của bạn ở trang ")}
                  <Link to="/keys" className="font-medium text-accent underline underline-offset-2">
                    API Keys
                  </Link>
                  .
                </>
              )}
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
