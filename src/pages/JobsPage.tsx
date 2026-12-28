import {
  Activity,
  CheckCircle2,
  Clock,
  GitBranch,
  Loader2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { JobDetailModal } from "../components/JobDetailModal";
import { portalApi } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import { getRoleTheme } from "../lib/roleTheme";
import type { JobProgress, PortalJobItem, PortalProfile } from "../types";

interface JobsPageProps {
  token: string;
  profile: PortalProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function JobsPage({ token, profile, onNotify }: JobsPageProps) {
  const { lang, dateLocale, pick } = useLanguage();
  const canViewAll = profile.role === "admin";
  const theme = getRoleTheme(profile.role, lang);
  const [scope, setScope] = useState<"mine" | "all">(canViewAll ? "all" : "mine");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [jobs, setJobs] = useState<PortalJobItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedJob, setSelectedJob] = useState<PortalJobItem | null>(null);
  const [selectedProgress, setSelectedProgress] = useState<JobProgress | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadJobs = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await portalApi.listJobs(token, {
          scope,
          status: statusFilter,
          limit: 50,
        });
        setJobs(res.jobs);
      } catch (err) {
        if (!silent) {
          onNotify(
            err instanceof Error
              ? err.message
              : pick("Failed to load jobs.", "Không tải được danh sách jobs."),
            "error"
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [token, scope, statusFilter, onNotify, pick]
  );

  useEffect(() => {
    void loadJobs();
  }, [loadJobs]);

  useEffect(() => {
    const hasProcessing = jobs.some((j) => j.status === "processing");
    if (!hasProcessing) return;
    const timer = setInterval(() => {
      void loadJobs(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [jobs, loadJobs]);

  async function openJobDetail(jobId: string) {
    setDetailLoading(true);
    try {
      const res = await portalApi.getJobDetail(token, jobId);
      setSelectedJob(res.job);
      setSelectedProgress(res.progress ?? res.job.progress ?? null);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("Failed to load job details.", "Không tải được chi tiết job."),
        "error"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  useEffect(() => {
    if (!selectedJob || selectedJob.status !== "processing") return;
    const timer = setInterval(async () => {
      try {
        const res = await portalApi.getJobDetail(token, selectedJob.job_id);
        setSelectedJob(res.job);
        setSelectedProgress(res.progress ?? res.job.progress ?? null);
      } catch {
        // ignore transient poll errors
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [selectedJob, token]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {pick("Analysis jobs", "Lịch sử Jobs phân tích")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {pick(
              "Track live progress for running jobs and read generated Markdown and Mermaid diagrams.",
              "Theo dõi tiến độ realtime các job đang chạy và đọc tài liệu Markdown kèm sơ đồ Mermaid đã sinh."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewAll && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium shadow-2xs dark:border-white/[0.1] dark:bg-[#161B26]">
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`cursor-pointer rounded-md px-3 py-1.5 transition-colors ${
                  scope === "all"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {pick("All jobs", "Tất cả jobs")}
              </button>
              <button
                type="button"
                onClick={() => setScope("mine")}
                className={`cursor-pointer rounded-md px-3 py-1.5 transition-colors ${
                  scope === "mine"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {pick("Mine", "Của tôi")}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadJobs()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-[#1E2534]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {pick("Refresh", "Làm mới")}
          </button>
        </div>
      </div>

      {/* Connected Status Segmented Filter */}
      <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium shadow-2xs dark:border-white/[0.1] dark:bg-[#161B26]">
        {[
          { id: "all", label: pick("All", "Tất cả") },
          { id: "processing", label: pick("Running", "Đang chạy") },
          { id: "done", label: pick("Completed", "Hoàn tất") },
          { id: "failed", label: pick("Failed", "Thất bại") },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setStatusFilter(tab.id)}
            className={`cursor-pointer rounded-md px-3 py-1.5 transition-colors ${
              statusFilter === tab.id
                ? theme.activeFilterTab
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Jobs Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-white/[0.08]">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-[#11151E] dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">{pick("Repository and job ID", "Repository và Job ID")}</th>
                <th className="px-4 py-3">{pick("Branch / commit", "Nhánh / Commit")}</th>
                <th className="px-4 py-3">{pick("Status and progress", "Trạng thái và tiến độ")}</th>
                <th className="px-4 py-3">{pick("Source key", "Nguồn gọi")}</th>
                <th className="px-4 py-3">{pick("Created", "Thời gian tạo")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {loading && jobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400 dark:text-slate-500">
                    {pick("Loading jobs...", "Đang tải danh sách jobs...")}
                  </td>
                </tr>
              ) : jobs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center">
                    <Activity className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {pick("No jobs found", "Chưa có job nào")}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {pick(
                        "Trigger an analysis from the API Playground or via HTTP API.",
                        "Hãy chạy thử phân tích repository tại mục API Playground."
                      )}
                    </p>
                  </td>
                </tr>
              ) : (
                jobs.map((job) => {
                  const repoShort = job.repo_url.replace(/^https?:\/\/github\.com\//i, "");
                  const keyName =
                    typeof job.metadata?.api_key_name === "string"
                      ? job.metadata.api_key_name
                      : "Static ENV / Legacy";
                  const totalTokens =
                    typeof job.metadata?.total_tokens === "number"
                      ? job.metadata.total_tokens
                      : null;

                  return (
                    <tr
                      key={job.job_id}
                      onClick={() => void openJobDetail(job.job_id)}
                      className="cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-white">{repoShort}</div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {job.job_id}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1 font-mono text-xs text-slate-700 dark:text-slate-200">
                          <GitBranch className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                          {job.branch}
                        </div>
                        {job.commit_sha && (
                          <div className="mt-0.5 font-mono text-xs text-slate-400 dark:text-slate-500">
                            {job.commit_sha.slice(0, 8)}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 tabular-nums">
                        {job.status === "done" && (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {pick("Done", "Hoàn tất")}
                            </span>
                            {totalTokens !== null && (
                              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                {totalTokens.toLocaleString(dateLocale)} tokens
                              </div>
                            )}
                          </div>
                        )}
                        {job.status === "failed" && (
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                              <XCircle className="h-3.5 w-3.5" />
                              {pick("Failed", "Thất bại")}
                            </span>
                            {job.error?.code && (
                              <div className="mt-1 font-mono text-[11px] text-rose-600 dark:text-rose-400">
                                {job.error.code}
                              </div>
                            )}
                          </div>
                        )}
                        {job.status === "processing" && (
                          <div className="w-44 space-y-1">
                            <div className="flex items-center justify-between text-xs font-medium text-blue-700 dark:text-blue-300">
                              <span className="inline-flex items-center gap-1">
                                <Loader2 className="h-3 w-3 animate-spin" />
                                {job.progress?.stage ?? "processing"}
                              </span>
                              <span>{job.progress?.percent ?? 0}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-white/[0.1]">
                              <div
                                className="h-full rounded-full bg-blue-600 transition-[width] duration-300 dark:bg-blue-400"
                                style={{ width: `${job.progress?.percent ?? 5}%` }}
                              />
                            </div>
                            {job.progress?.message && (
                              <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                                {job.progress.message}
                              </div>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                        {keyName}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <div className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-slate-400 dark:text-slate-500" />
                          {new Date(job.created_at).toLocaleString(dateLocale)}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {(selectedJob || detailLoading) && (
        <JobDetailModal
          token={token}
          job={selectedJob}
          progress={selectedProgress}
          loading={detailLoading}
          onClose={() => {
            setSelectedJob(null);
            setSelectedProgress(null);
          }}
        />
      )}
    </div>
  );
}
