import {
  Activity,
  CheckCircle2,
  Cpu,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { portalApi } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import { getRoleTheme } from "../lib/roleTheme";
import type { PortalJobItem, PortalProfile, PortalUsageOverview } from "../types";

interface OverviewPageProps {
  token: string;
  profile: PortalProfile;
  onNavigateToJobs: () => void;
  onNavigateToKeys: () => void;
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
}

export function OverviewPage({
  token,
  profile,
  onNavigateToJobs,
  onNavigateToKeys,
}: OverviewPageProps) {
  const { lang, dateLocale, pick } = useLanguage();
  const canViewAll = profile.role === "admin";
  const theme = getRoleTheme(profile.role, lang);
  const [scope, setScope] = useState<"mine" | "all">(canViewAll ? "all" : "mine");
  const [overview, setOverview] = useState<PortalUsageOverview | null>(null);
  const [recentJobs, setRecentJobs] = useState<PortalJobItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ovRes, jobsRes] = await Promise.all([
        portalApi.getOverview(token, scope),
        portalApi.listJobs(token, { scope, limit: 6 }),
      ]);
      setOverview(ovRes.overview);
      setRecentJobs(jobsRes.jobs);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : pick("Failed to load overview metrics.", "Không thể tải dữ liệu tổng quan.")
      );
    } finally {
      setLoading(false);
    }
  }, [token, scope, pick]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const maxDailyJobs = Math.max(
    1,
    ...(overview?.daily_trend.map((d) => d.total) ?? [1])
  );

  const successRate =
    overview && overview.done_jobs + overview.failed_jobs > 0
      ? Math.round((overview.done_jobs / (overview.done_jobs + overview.failed_jobs)) * 100)
      : 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {profile.role === "admin"
              ? pick("System overview", "Tổng quan toàn hệ thống")
              : profile.role === "developer"
                ? pick("Developer overview", "Tổng quan không gian Developer")
                : pick("Account overview", "Tổng quan tài khoản")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{theme.shortDesc}</p>
        </div>

        <div className="flex items-center gap-2">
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
                {pick("Workspace", "Toàn hệ thống")}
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
            onClick={() => void loadData()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-[#1E2534]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {pick("Refresh", "Làm mới")}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {pick("Total jobs", "Tổng số jobs")}
            </span>
            <div className={`rounded-lg p-2 ${theme.iconAccentBox}`}>
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {overview ? overview.total_jobs : "-"}
            </span>
            {overview && (
              <span className="text-xs font-medium text-emerald-600 tabular-nums dark:text-[#3ECF8E]">
                {overview.daily_jobs_today} {pick("today", "hôm nay")}
              </span>
            )}
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <span>{pick("Done", "Xong")}: {overview?.done_jobs ?? 0}</span>
            <span>{pick("Running", "Chạy")}: {overview?.processing_jobs ?? 0}</span>
            <span>{pick("Failed", "Lỗi")}: {overview?.failed_jobs ?? 0}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {pick("Active API keys", "API Keys đang hoạt động")}
            </span>
            <div className="rounded-lg bg-indigo-50 p-2 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
              <KeyRound className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline justify-between">
            <span className="text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {overview ? overview.active_api_keys : "-"}
            </span>
            <button
              type="button"
              onClick={onNavigateToKeys}
              className="cursor-pointer text-xs font-medium text-slate-700 hover:text-slate-950 hover:underline dark:text-slate-300 dark:hover:text-white"
            >
              {pick("Manage", "Quản lý")}
            </button>
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {pick("Stored as one-way SHA-256 hashes", "Lưu trữ một chiều bằng SHA-256 hash")}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {pick("LLM tokens used", "Tổng token LLM")}
            </span>
            <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600 dark:bg-emerald-500/15 dark:text-[#3ECF8E]">
              <Cpu className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {overview ? formatNumber(overview.total_tokens) : "-"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">tokens</span>
          </div>
          <p className="mt-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {pick("Completion rate", "Tỉ lệ hoàn tất")}: {successRate}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {pick("AI Harness quality", "Chất lượng AI Harness")}
            </span>
            <div className="rounded-lg bg-amber-50 p-2 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900 tabular-nums dark:text-white">
              {overview ? `${overview.avg_mermaid_valid_rate.toFixed(1)}%` : "-"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {pick("valid Mermaid", "Mermaid hợp lệ")}
            </span>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            <ShieldAlert className="h-3.5 w-3.5 text-emerald-600 dark:text-[#3ECF8E]" />
            <span>{pick("Avg hallucination", "Hallucination TB")}:</span>
            <strong className="text-slate-700 dark:text-slate-200">
              {overview ? `${overview.avg_hallucination_rate.toFixed(2)}%` : "-"}
            </strong>
          </div>
        </div>
      </div>

      {/* 7-Day Trend + Recent Jobs */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-3 dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {pick("7-day activity", "Lưu lượng 7 ngày gần nhất")}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {pick(
                "Daily analysis volume (completed vs failed) and token usage",
                "Số lượng job phân tích (hoàn tất so với lỗi) và lượng token theo ngày"
              )}
            </p>
          </div>

          {overview && overview.daily_trend.length > 0 ? (
            <div className="mt-6 flex h-52 items-end gap-3 px-2">
              {overview.daily_trend.map((day) => {
                const totalHeight = Math.max(6, Math.round((day.total / maxDailyJobs) * 140));
                const doneRatio = day.total > 0 ? day.done / day.total : 0;
                const doneHeight = Math.round(totalHeight * doneRatio);
                const failedHeight = Math.max(
                  day.failed > 0 ? 4 : 0,
                  Math.round(totalHeight * (day.total > 0 ? day.failed / day.total : 0))
                );
                return (
                  <div key={day.date} className="flex flex-1 flex-col items-center gap-2">
                    <div className="text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">
                      {day.total > 0 ? day.total : ""}
                    </div>
                    <div
                      className="flex w-full max-w-10 flex-col justify-end overflow-hidden rounded-t-md bg-slate-100 dark:bg-white/[0.06]"
                      style={{ height: "144px" }}
                      title={`${day.date}: ${day.done} done, ${day.failed} failed, ${formatNumber(day.tokens)} tokens`}
                    >
                      {day.total > 0 && (
                        <div className="flex w-full flex-col justify-end">
                          {failedHeight > 0 && (
                            <div
                              className="w-full bg-rose-400 transition-[height] duration-300 dark:bg-rose-500"
                              style={{ height: `${failedHeight}px` }}
                            />
                          )}
                          <div
                            className={`w-full transition-[height] duration-300 ${theme.chartBarColor}`}
                            style={{ height: `${Math.max(4, doneHeight)}px` }}
                          />
                        </div>
                      )}
                    </div>
                    <div className="text-center tabular-nums">
                      <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        {formatShortDate(day.date)}
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500">
                        {day.tokens > 0 ? formatNumber(day.tokens) : "0"}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex h-52 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
              {loading
                ? pick("Loading chart...", "Đang tải biểu đồ...")
                : pick("No runs in the last 7 days.", "Chưa có dữ liệu 7 ngày gần nhất.")}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-2 dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              {pick("Recent jobs", "Jobs gần đây")}
            </h2>
            <button
              type="button"
              onClick={onNavigateToJobs}
              className="cursor-pointer text-xs font-medium text-slate-700 hover:text-slate-950 hover:underline dark:text-slate-300 dark:hover:text-white"
            >
              {pick("View all", "Xem tất cả")}
            </button>
          </div>

          {recentJobs.length === 0 ? (
            <div className="flex h-48 items-center justify-center text-sm text-slate-400 dark:text-slate-500">
              {loading
                ? pick("Loading...", "Đang tải...")
                : pick("No analysis jobs yet.", "Chưa có job phân tích nào.")}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.07]">
              {recentJobs.map((job) => {
                const repoShort = job.repo_url.replace(/^https?:\/\/github\.com\//i, "");
                return (
                  <div key={job.job_id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {repoShort}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        <span className="font-mono">{job.branch}</span>
                        <span>/</span>
                        <span>{new Date(job.created_at).toLocaleString(dateLocale)}</span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                        job.status === "done"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : job.status === "processing"
                            ? "bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                      }`}
                    >
                      {job.status === "done" && <CheckCircle2 className="h-3 w-3" />}
                      {job.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
