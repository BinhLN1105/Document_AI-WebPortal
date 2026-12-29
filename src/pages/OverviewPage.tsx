import { Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Button,
  EmptyState,
  JobStatusBadge,
  ListRow,
  Notice,
  PageHeader,
  Panel,
  Placeholder,
  ProgressBar,
  RefreshButton,
  Segmented,
} from "@/components/portal-kit";
import { portalApi } from "@/lib/api";
import { describeError, describeJobError } from "@/lib/errors";
import { useLanguage } from "@/lib/i18n";
import { timeAgo, withProgress } from "@/lib/jobs";
import { useJobEvents, useJobsRefresh } from "@/lib/live";
import { CountUp } from "@/lib/motion";
import { getRoleCopy } from "@/lib/roleTheme";
import type { PortalJobItem, PortalProfile, PortalUsageOverview } from "@/types";

interface OverviewPageProps {
  token: string;
  profile: PortalProfile;
  onOpenJob: (jobId: string) => void;
  onNavigateToJobs: () => void;
  onNavigateToKeys: () => void;
  onNavigateToPlayground: () => void;
}

const DAY_MS = 86_400_000;
const CHART_HEIGHT = 160;
/** Bar heights drawn while the chart loads; they stand for nothing. */
const PLACEHOLDER_BARS = [56, 96, 72, 128, 88, 112, 64];

function shortDate(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return month && day ? `${day}/${month}` : isoDate;
}

function repoName(url: string): string {
  return url.replace(/^https?:\/\/github\.com\//i, "");
}

export function OverviewPage({
  token,
  profile,
  onOpenJob,
  onNavigateToJobs,
  onNavigateToKeys,
  onNavigateToPlayground,
}: OverviewPageProps) {
  const { lang, dateLocale, pick } = useLanguage();
  const isAdmin = profile.role === "admin";
  const [scope, setScope] = useState<"mine" | "all">(isAdmin ? "all" : "mine");
  const [overview, setOverview] = useState<PortalUsageOverview | null>(null);
  const [jobs, setJobs] = useState<PortalJobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  /** Only the newest request may update the page; an older one can answer later. */
  const requestRef = useRef(0);

  const loadData = useCallback(
    async (silent = false) => {
      const requestId = ++requestRef.current;
      if (!silent) setLoading(true);
      try {
        const [ovRes, jobsRes] = await Promise.all([
          portalApi.getOverview(token, scope),
          portalApi.listJobs(token, { scope, limit: 50 }),
        ]);
        if (requestId !== requestRef.current) return;
        setOverview(ovRes.overview);
        setJobs(jobsRes.jobs);
        setError(null);
      } catch (err) {
        if (!silent && requestId === requestRef.current) {
          setError(
            describeError(
              err,
              pick,
              pick("Failed to load the overview.", "Không tải được dữ liệu tổng quan.")
            )
          );
        }
      } finally {
        // A background refresh may have replaced the request that showed the loader.
        if (requestId === requestRef.current) setLoading(false);
      }
    },
    [token, scope, pick]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const running = jobs.filter((j) => j.status === "processing");
  const hasRunning = running.length > 0;

  const reload = useCallback(() => void loadData(true), [loadData]);
  useJobsRefresh(reload, hasRunning);
  useJobEvents(({ job_id, progress }) => {
    if (progress) setJobs((prev) => withProgress(prev, job_id, progress));
  });

  const recentFailed = jobs
    .filter(
      (j) => j.status === "failed" && Date.now() - new Date(j.created_at).getTime() < 7 * DAY_MS
    )
    .slice(0, 3);
  const needsAttention = [...running.slice(0, 4), ...recentFailed];

  const finished = overview ? overview.done_jobs + overview.failed_jobs : 0;
  const number = (n: number) => n.toLocaleString(dateLocale);
  const compact = (n: number) =>
    new Intl.NumberFormat(dateLocale, { notation: "compact", maximumFractionDigits: 1 }).format(n);
  const trend = overview?.daily_trend ?? [];
  const maxDaily = Math.max(1, ...trend.map((d) => d.total));
  const hasTrend = trend.some((d) => d.total > 0);

  /** On every load, not just the first, figures give way to placeholders. */
  const shown = loading ? null : overview;
  const stats = [
    {
      label: pick("Jobs finished successfully", "Job hoàn tất thành công"),
      value:
        shown && finished > 0 ? (
          <>
            <CountUp value={shown.done_jobs} format={number} /> / {number(finished)}
          </>
        ) : (
          "–"
        ),
    },
    {
      label: pick("Jobs started today", "Job chạy hôm nay"),
      value: <CountUp value={shown?.daily_jobs_today ?? 0} format={number} />,
    },
    {
      label: pick("AI tokens used", "Token AI đã dùng"),
      value: <CountUp value={shown?.total_tokens ?? 0} format={compact} />,
    },
    {
      label: pick("Diagrams that render correctly", "Sơ đồ hiển thị đúng"),
      value:
        shown && shown.done_jobs > 0
          ? `${shown.avg_mermaid_valid_rate.toLocaleString(dateLocale, { maximumFractionDigits: 1 })}%`
          : "–",
    },
    {
      label: pick("Names not found in the code", "Tên không có trong code"),
      value:
        shown && shown.done_jobs > 0
          ? `${shown.avg_hallucination_rate.toLocaleString(dateLocale, { maximumFractionDigits: 2 })}%`
          : "–",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={pick("Overview", "Tổng quan")}
        description={getRoleCopy(profile.role, lang).shortDesc}
        actions={
          <>
            {isAdmin && (
              <Segmented
                label={pick("Data shown", "Phạm vi dữ liệu")}
                value={scope}
                onChange={setScope}
                options={[
                  { id: "all", label: pick("Everyone", "Tất cả") },
                  { id: "mine", label: pick("Mine", "Của tôi") },
                ]}
              />
            )}
            <RefreshButton loading={loading} onClick={() => void loadData()} />
          </>
        }
      />

      <AnimatePresence>{error && <Notice tone="bad">{error}</Notice>}</AnimatePresence>

      {loading ? (
        <Panel>
          <p role="status" className="sr-only">
            {pick("Loading overview...", "Đang tải tổng quan...")}
          </p>
          <div className="flex h-12 items-end px-5 pb-1">
            <Placeholder className="h-5 w-64 max-w-full" />
          </div>
          {/* A refresh keeps the number of rows on screen; the first load cannot know it yet. */}
          {needsAttention.length > 0 ? (
            <div className="mt-3">
              {needsAttention.map((job) => (
                <div
                  key={job.job_id}
                  className="grid h-[4.8rem] items-center gap-x-6 border-t border-line px-5 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.2fr)]"
                >
                  <Placeholder className="h-6 w-24" />
                  <Placeholder className="h-4 w-40 max-w-full" />
                  <Placeholder className="h-4 w-full max-sm:hidden" />
                </div>
              ))}
            </div>
          ) : (
            <div className="flex h-16 items-center px-5 pb-5">
              <Placeholder className="h-4 w-96 max-w-full" />
            </div>
          )}
        </Panel>
      ) : !overview ? null : jobs.length === 0 ? (
        <Panel>
          <EmptyState
            title={pick("No analysis jobs yet", "Chưa có job phân tích nào")}
            body={
              profile.role === "viewer"
                ? pick(
                    "Your account can only view data. Ask an admin for Developer access to create a key and run your first job.",
                    "Tài khoản của bạn chỉ xem được dữ liệu. Hãy nhờ Admin nâng quyền Developer để tạo key và chạy job đầu tiên."
                  )
                : pick(
                    "Create an API key, then point the Playground at a GitHub repository to generate its documentation.",
                    "Tạo một API key, rồi dùng Playground để sinh tài liệu cho một repository GitHub."
                  )
            }
            action={
              profile.role !== "viewer" && (
                <div className="flex flex-wrap justify-center gap-2">
                  <Button variant="primary" onClick={onNavigateToKeys}>
                    {pick("Create an API key", "Tạo API key")}
                  </Button>
                  <Button onClick={onNavigateToPlayground}>
                    {pick("Open Playground", "Mở Playground")}
                  </Button>
                </div>
              )
            }
          />
        </Panel>
      ) : (
        <Panel>
          <h2 className="px-5 pt-5 text-lg font-semibold">
            {needsAttention.length > 0
              ? pick("Running and recently failed", "Đang chạy và vừa lỗi")
              : pick("Nothing needs your attention", "Không có gì cần xử lý")}
          </h2>
          {needsAttention.length > 0 ? (
            <ul className="mt-3">
              <AnimatePresence>
                {needsAttention.map((job, i) => (
                  <ListRow
                    key={job.job_id}
                    index={i}
                    className={`border-t border-line first:border-t-0 ${job.status === "processing" ? "job-running" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpenJob(job.job_id)}
                      className="grid w-full gap-x-6 gap-y-2 px-5 py-4 text-left transition-colors duration-150 hover:bg-sunken focus-visible:-outline-offset-2 sm:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center"
                    >
                      <JobStatusBadge status={job.status} />
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{repoName(job.repo_url)}</span>
                        <span
                          className="block truncate text-[13px] text-faint"
                          title={new Date(job.created_at).toLocaleString(dateLocale)}
                        >
                          <time dateTime={job.created_at}>{timeAgo(job.created_at, dateLocale)}</time>
                          <span className="font-mono">
                            {" · "}
                            {job.branch}
                            {job.commit_sha && ` · ${job.commit_sha.slice(0, 8)}`}
                          </span>
                        </span>
                      </span>
                      {job.status === "processing" ? (
                        <span className="block min-w-0">
                          <span className="mb-1.5 flex justify-between gap-3 text-[13px] text-soft">
                            <span className="truncate">
                              {job.progress?.message ?? pick("Waiting to start", "Đang chờ chạy")}
                            </span>
                            <span className="font-mono tabular-nums">{job.progress?.percent ?? 0}%</span>
                          </span>
                          <ProgressBar
                            percent={job.progress?.percent ?? 0}
                            label={pick("Job progress", "Tiến độ job")}
                          />
                        </span>
                      ) : (
                        <span className="line-clamp-2 text-sm text-soft">
                          {job.error
                            ? describeJobError(job.error, pick)
                            : pick("Open the job to see its log.", "Mở job để xem log.")}
                        </span>
                      )}
                    </button>
                  </ListRow>
                ))}
              </AnimatePresence>
            </ul>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 px-5 pt-1 pb-5">
              <p className="text-sm text-soft">
                {pick(
                  "No job is running and none failed in the last 7 days.",
                  "Không có job nào đang chạy và không có lỗi trong 7 ngày qua."
                )}
              </p>
              {profile.role !== "viewer" && (
                <Button variant="primary" icon={Play} onClick={onNavigateToPlayground}>
                  {pick("Run a new job", "Chạy job mới")}
                </Button>
              )}
            </div>
          )}
        </Panel>
      )}

      {(loading || overview) && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <Panel className="p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <h2 className="text-lg font-semibold">
                {pick("Jobs in the last 7 days", "Job trong 7 ngày qua")}
              </h2>
              <div className="flex gap-4 text-[13px] text-soft" aria-hidden="true">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 bg-accent" />
                  {pick("Completed", "Hoàn tất")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="bar-failed h-3 w-3" />
                  {pick("Failed", "Thất bại")}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 bg-line-strong/50" />
                  {pick("Running", "Đang chạy")}
                </span>
              </div>
            </div>

            {!shown ? (
              <div className="mt-6 flex items-end gap-2 sm:gap-4" aria-hidden="true">
                {PLACEHOLDER_BARS.map((height, i) => (
                  <div key={i} className="flex min-w-0 flex-1 flex-col items-center">
                    {/* As tall as the tallest real bar and its number, so the panel keeps its height. */}
                    <div
                      className="flex w-full max-w-12 flex-col justify-end"
                      style={{ height: CHART_HEIGHT + 24 }}
                    >
                      <div className="flex" style={{ height }}>
                        <Placeholder className="w-full" />
                      </div>
                    </div>
                    <span className="flex h-[25px] w-full items-end justify-center border-t border-line-strong">
                      <Placeholder className="h-3 w-9" />
                    </span>
                  </div>
                ))}
              </div>
            ) : hasTrend ? (
              <>
                <div className="mt-6 flex items-end gap-2 sm:gap-4" aria-hidden="true">
                  {trend.map((day, dayIndex) => {
                    const px = (n: number) => Math.round((n / maxDaily) * CHART_HEIGHT);
                    const active = Math.max(0, day.total - day.done - day.failed);
                    return (
                      <div
                        key={day.date}
                        className="flex min-w-0 flex-1 flex-col items-center"
                        title={`${shortDate(day.date)}: ${day.total} jobs, ${number(day.tokens)} tokens`}
                      >
                        <span className="mb-1 font-mono text-[13px] font-medium tabular-nums">
                          {day.total || ""}
                        </span>
                        <motion.div
                          className="flex w-full max-w-12 origin-bottom flex-col gap-0.5"
                          initial={{ scaleY: 0 }}
                          animate={{ scaleY: 1 }}
                          transition={{ duration: 0.6, delay: 0.2 + dayIndex * 0.06 }}
                        >
                          {active > 0 && (
                            <div className="bg-line-strong/50" style={{ height: px(active) }} />
                          )}
                          {day.failed > 0 && (
                            <div className="bar-failed" style={{ height: px(day.failed) }} />
                          )}
                          {day.done > 0 && (
                            <div className="bg-accent" style={{ height: px(day.done) }} />
                          )}
                        </motion.div>
                        <span className="w-full border-t border-line-strong pt-2 text-center font-mono text-xs text-faint tabular-nums">
                          {shortDate(day.date)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {/* Safari shows the caption of a table that is itself sr-only, so hide a wrapper. */}
                <div className="sr-only">
                  <table>
                    <caption>{pick("Jobs per day", "Số job theo ngày")}</caption>
                    <thead>
                      <tr>
                        <th>{pick("Date", "Ngày")}</th>
                        <th>{pick("Completed", "Hoàn tất")}</th>
                        <th>{pick("Failed", "Thất bại")}</th>
                        <th>Tokens</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trend.map((day) => (
                        <tr key={day.date}>
                          <td>{day.date}</td>
                          <td>{day.done}</td>
                          <td>{day.failed}</td>
                          <td>{day.tokens}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p className="py-16 text-center text-sm text-soft">
                {pick("No jobs ran in the last 7 days.", "Không có job nào chạy trong 7 ngày qua.")}
              </p>
            )}
          </Panel>

          <Panel className="p-5">
            <h2 className="text-lg font-semibold">{pick("Usage and quality", "Mức dùng và chất lượng")}</h2>
            <dl className="mt-3">
              {stats.map((s) => (
                <div
                  key={s.label}
                  className={`flex justify-between gap-4 border-t border-line py-3 first:border-t-0 ${shown ? "items-baseline" : "items-center"}`}
                >
                  <dt className="text-sm text-soft">{s.label}</dt>
                  <dd className="font-mono font-medium whitespace-nowrap tabular-nums">
                    {shown ? (
                      s.value
                    ) : (
                      <span className="flex h-6 items-center">
                        <Placeholder className="h-4 w-14" />
                      </span>
                    )}
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 border-t border-line pt-3">
                <dt className="text-sm text-soft">
                  {pick("Active API keys", "API key đang hoạt động")}
                </dt>
                <dd className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onNavigateToKeys}
                    className="min-h-9 rounded text-sm font-medium whitespace-nowrap text-accent hover:underline"
                  >
                    {pick("View keys", "Xem key")}
                  </button>
                  <span className="font-mono font-medium tabular-nums">
                    {shown ? number(shown.active_api_keys) : <Placeholder className="h-4 w-6" />}
                  </span>
                </dd>
              </div>
            </dl>
          </Panel>
        </div>
      )}

      {(loading || jobs.length > 0) && (
        <Panel>
          <div className="flex items-center justify-between gap-4 px-5 pt-4 pb-2">
            <h2 className="text-lg font-semibold">{pick("Recent jobs", "Job gần đây")}</h2>
            <Button variant="ghost" size="sm" onClick={onNavigateToJobs}>
              {pick("View all jobs", "Xem tất cả job")}
            </Button>
          </div>
          {loading && (
            <div aria-hidden="true">
              {PLACEHOLDER_BARS.slice(0, 6).map((_, i) => (
                <div
                  key={i}
                  className="flex h-16 items-center justify-between gap-4 border-t border-line px-5"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <Placeholder className="h-4 w-56 max-w-full" />
                    <Placeholder className="h-3 w-40 max-w-full" />
                  </div>
                  <Placeholder className="h-6 w-24" />
                </div>
              ))}
            </div>
          )}
          <ul hidden={loading}>
            <AnimatePresence>
              {jobs.slice(0, 6).map((job, i) => (
                <ListRow key={job.job_id} index={i} className="border-t border-line">
                  <button
                    type="button"
                    onClick={() => onOpenJob(job.job_id)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-3 text-left transition-colors duration-150 hover:bg-sunken focus-visible:-outline-offset-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">
                        {repoName(job.repo_url)}
                      </span>
                      <span className="block truncate text-[13px] text-faint">
                        <span className="font-mono">{job.branch}</span>
                        {", "}
                        {new Date(job.created_at).toLocaleString(dateLocale)}
                      </span>
                    </span>
                    <JobStatusBadge status={job.status} />
                  </button>
                </ListRow>
              ))}
            </AnimatePresence>
          </ul>
        </Panel>
      )}
    </div>
  );
}
