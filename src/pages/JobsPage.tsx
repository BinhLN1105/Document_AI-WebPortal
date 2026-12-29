import { GitBranch, Play, Search } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { JobDetailModal } from "@/components/JobDetailModal";
import {
  Button,
  Cell,
  DataTable,
  EmptyState,
  JobStatusBadge,
  Loading,
  PageHeader,
  Pagination,
  Panel,
  ProgressBar,
  Row,
  RefreshButton,
  Segmented,
  TABLE_PAGE,
  TABLE_PANEL,
} from "@/components/portal-kit";
import { portalApi } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { useLanguage } from "@/lib/i18n";
import { withProgress } from "@/lib/jobs";
import { useJobEvents, useJobsRefresh } from "@/lib/live";
import type { JobProgress, JobStatus, PortalJobItem, PortalProfile } from "@/types";

type StatusFilter = "all" | JobStatus;

interface JobsPageProps {
  token: string;
  profile: PortalProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function JobsPage({
  token,
  profile,
  onNotify,
}: JobsPageProps) {
  const { dateLocale, pick } = useLanguage();
  const { jobId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const canViewAll = profile.role === "admin";
  const [scope, setScope] = useState<"mine" | "all">(canViewAll ? "all" : "mine");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totals, setTotals] = useState({ jobs: 0, pages: 1 });
  const [jobs, setJobs] = useState<PortalJobItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedJob, setSelectedJob] = useState<PortalJobItem | null>(null);
  const [selectedProgress, setSelectedProgress] = useState<JobProgress | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(searchText.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  /** Only the newest request may update the list; an older one can answer later. */
  const requestRef = useRef(0);

  const loadJobs = useCallback(
    async (silent = false) => {
      const requestId = ++requestRef.current;
      if (!silent) setLoading(true);
      try {
        const res = await portalApi.listJobs(token, {
          scope,
          status: statusFilter,
          q: query,
          page,
          limit: pageSize,
        });
        if (requestId !== requestRef.current) return;
        setJobs(res.jobs);
        setTotals({
          jobs: res.pagination?.total ?? res.jobs.length,
          pages: res.pagination?.total_pages ?? 1,
        });
        // The server answers with the last page when the one asked for is gone.
        if (res.pagination) setPage(res.pagination.page);
      } catch (err) {
        if (!silent && requestId === requestRef.current) {
          onNotify(
            describeError(err, pick, pick("Failed to load jobs.", "Không tải được danh sách jobs.")),
            "error"
          );
        }
      } finally {
        // A background refresh may have replaced the request that showed the loader.
        if (requestId === requestRef.current) setLoading(false);
      }
    },
    [token, scope, statusFilter, query, page, pageSize, onNotify, pick]
  );

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  const reload = useCallback(() => void loadJobs(true), [loadJobs]);
  useJobsRefresh(
    reload,
    jobs.some((j) => j.status === "processing")
  );

  // The URL decides which job is open, so a job link can be shared or reloaded.
  useEffect(() => {
    setSelectedJob(null);
    setSelectedProgress(null);
    if (!jobId) return;
    let current = true;
    portalApi
      .getJobDetail(token, jobId)
      .then((res) => {
        if (!current) return;
        setSelectedJob(res.job);
        setSelectedProgress(res.progress ?? res.job.progress ?? null);
      })
      .catch((err: unknown) => {
        if (!current) return;
        onNotify(
          describeError(err, pick, pick("Failed to load job details.", "Không tải được chi tiết job.")),
          "error"
        );
        void navigate("/jobs", { replace: true });
      });
    return () => {
      current = false;
    };
    // Changing language or refreshing the token must not reload an open job.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jobId]);

  // The list already knows a job's status, so one without documents opens on its log at once.
  const listedJob = jobs.find((job) => job.job_id === jobId);
  const loadedJob = selectedJob?.job_id === jobId ? selectedJob : null;
  const openJob = loadedJob ?? (listedJob && listedJob.status !== "done" ? listedJob : null);

  function closeJob() {
    // Opened from this list: step back, so Back does not reopen the job.
    if (location.state?.fromList) void navigate(-1);
    else void navigate("/jobs", { replace: true });
  }

  const openJobIdRef = useRef(jobId);
  useEffect(() => {
    openJobIdRef.current = jobId;
  }, [jobId]);

  const refreshOpenJob = useCallback(
    async (id: string) => {
      try {
        const res = await portalApi.getJobDetail(token, id);
        // Another job may have been opened while this one was on its way.
        if (openJobIdRef.current !== id) return;
        setSelectedJob(res.job);
        setSelectedProgress(res.progress ?? res.job.progress ?? null);
      } catch {
        // ignore transient poll errors
      }
    },
    [token]
  );

  // Kept next to the live events: a job started with someone else's key sends this user none.
  useEffect(() => {
    if (!selectedJob || selectedJob.status !== "processing") return;
    const timer = setInterval(() => void refreshOpenJob(selectedJob.job_id), 4000);
    return () => clearInterval(timer);
  }, [selectedJob, refreshOpenJob]);

  useJobEvents(({ job_id, status, progress }) => {
    if (progress) setJobs((prev) => withProgress(prev, job_id, progress));
    if (job_id !== jobId) return;
    if (progress) setSelectedProgress(progress);
    else if (status !== "processing") void refreshOpenJob(job_id);
  });

  // Typing waits a moment before it searches; that wait is part of loading too.
  const refreshing = loading || searchText.trim() !== query;

  const columns = {
    repo: pick("Repository", "Repository"),
    status: pick("Status", "Trạng thái"),
    branch: pick("Branch", "Nhánh"),
    key: pick("API key", "API key"),
    created: pick("Created", "Tạo lúc"),
  };

  return (
    <div className={TABLE_PAGE}>
      <PageHeader
        title={pick("Analysis jobs", "Jobs phân tích")}
        description={pick(
          "Follow jobs while they run, then open one to read its documentation, diagrams, and log.",
          "Theo dõi job đang chạy, rồi mở từng job để đọc tài liệu, sơ đồ và log."
        )}
        actions={
          <>
            {canViewAll && (
              <Segmented
                label={pick("Jobs shown", "Phạm vi job")}
                value={scope}
                onChange={(next) => {
                  setScope(next);
                  setPage(1);
                }}
                options={[
                  { id: "all", label: pick("Everyone", "Tất cả") },
                  { id: "mine", label: pick("Mine", "Của tôi") },
                ]}
              />
            )}
            <RefreshButton loading={loading} onClick={() => void loadJobs()} />
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={pick("Filter by status", "Lọc theo trạng thái")}
          value={statusFilter}
          onChange={(next) => {
            setStatusFilter(next);
            setPage(1);
          }}
          options={[
            { id: "all", label: pick("All", "Tất cả") },
            { id: "processing", label: pick("Running", "Đang chạy") },
            { id: "done", label: pick("Completed", "Hoàn tất") },
            { id: "failed", label: pick("Failed", "Thất bại") },
          ]}
        />
        <div className="relative w-full sm:w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label={pick("Search jobs", "Tìm job")}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={pick("Repository, job ID, branch, error", "Repository, mã job, nhánh, mã lỗi")}
            className="field [padding-left:2.25rem]"
          />
        </div>
      </div>

      <Panel className={TABLE_PANEL}>
        {refreshing ? (
          <Loading>{pick("Loading jobs...", "Đang tải danh sách job...")}</Loading>
        ) : jobs.length === 0 ? (
          query ? (
            <EmptyState
              title={pick(`No jobs match "${query}"`, `Không có job nào khớp "${query}"`)}
              action={
                <Button onClick={() => setSearchText("")}>
                  {pick("Clear search", "Xóa tìm kiếm")}
                </Button>
              }
            />
          ) : statusFilter !== "all" ? (
            <EmptyState
              title={pick("No jobs with this status", "Không có job nào ở trạng thái này")}
              action={
                <Button onClick={() => setStatusFilter("all")}>
                  {pick("Show any status", "Xem mọi trạng thái")}
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={pick("No jobs yet", "Chưa có job nào")}
              body={pick(
                "Run a job from the Playground or call the API with your key.",
                "Chạy job từ Playground hoặc gọi API bằng key của bạn."
              )}
              action={
                profile.role !== "viewer" && (
                  <Button variant="primary" icon={Play} onClick={() => void navigate("/playground")}>
                    {pick("Open Playground", "Mở Playground")}
                  </Button>
                )
              }
            />
          )
        ) : (
          <DataTable label={pick("Analysis jobs", "Jobs phân tích")} columns={Object.values(columns)}>
            {jobs.map((job, i) => {
              const repoShort = job.repo_url.replace(/^https?:\/\/github\.com\//i, "");
              const keyName =
                typeof job.metadata?.api_key_name === "string"
                  ? job.metadata.api_key_name
                  : pick("Server key", "Key của server");
              const totalTokens =
                typeof job.metadata?.total_tokens === "number" ? job.metadata.total_tokens : null;

              return (
                <Row key={job.job_id} index={i} running={job.status === "processing"}>
                  <Cell>
                    <button
                      type="button"
                      onClick={() =>
                        void navigate(`/jobs/${encodeURIComponent(job.job_id)}`, {
                          state: { fromList: true },
                        })
                      }
                      className="max-w-full rounded text-left font-medium break-words after:absolute after:inset-0"
                    >
                      {repoShort}
                    </button>
                    <div className="mt-0.5 font-mono text-[13px] break-all text-faint">
                      {job.job_id}
                    </div>
                  </Cell>
                  <Cell label={columns.status}>
                    {job.status === "processing" ? (
                      <div className="w-full max-w-64 min-w-44">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <JobStatusBadge status={job.status} />
                          <span className="font-mono text-[13px] tabular-nums">
                            {job.progress?.percent ?? 0}%
                          </span>
                        </div>
                        <ProgressBar
                          percent={job.progress?.percent ?? 0}
                          label={pick("Job progress", "Tiến độ job")}
                        />
                        {job.progress?.message && (
                          <p className="mt-1.5 truncate text-[13px] text-soft">
                            {job.progress.message}
                          </p>
                        )}
                      </div>
                    ) : (
                      <>
                        <JobStatusBadge status={job.status} />
                        {job.status === "done" && totalTokens !== null && (
                          <p className="mt-1 font-mono text-[13px] text-faint tabular-nums">
                            {totalTokens.toLocaleString(dateLocale)} tokens
                          </p>
                        )}
                        {job.status === "failed" && job.error?.code && (
                          <p className="mt-1 font-mono text-[13px] break-all text-bad">
                            {job.error.code}
                          </p>
                        )}
                      </>
                    )}
                  </Cell>
                  <Cell label={columns.branch}>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[13px]">
                      <GitBranch className="h-3.5 w-3.5 shrink-0 text-faint" aria-hidden="true" />
                      {job.branch}
                    </span>
                    {job.commit_sha && (
                      <div className="font-mono text-[13px] text-faint">
                        {job.commit_sha.slice(0, 8)}
                      </div>
                    )}
                  </Cell>
                  <Cell label={columns.key}>{keyName}</Cell>
                  <Cell label={columns.created}>
                    <span className="font-mono text-[13px] text-soft tabular-nums">
                      {new Date(job.created_at).toLocaleString(dateLocale)}
                    </span>
                  </Cell>
                </Row>
              );
            })}
          </DataTable>
        )}
        {!refreshing && totals.jobs > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={totals.jobs}
            totalPages={totals.pages}
            onPage={setPage}
            onPageSize={(next) => {
              setPageSize(next);
              setPage(1);
            }}
          />
        )}
      </Panel>

      <AnimatePresence>
        {jobId && (
          <JobDetailModal
            token={token}
            job={openJob}
            progress={loadedJob ? selectedProgress : (openJob?.progress ?? null)}
            onClose={closeJob}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
