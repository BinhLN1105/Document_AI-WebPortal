import { useEffect, useState } from "react";
import { Link } from "react-router";
import { API_BASE_URL, JOBS_CHANGED_EVENT, portalApi } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { getRoleCopy } from "@/lib/roleTheme";
import type { PortalProfile } from "@/types";

const CHECK_EVERY_MS = 15_000;
const TIMEOUT_MS = 8_000;

interface ApiStatus {
  online: boolean;
  latencyMs: number;
}

async function checkApi(): Promise<ApiStatus> {
  const startedAt = performance.now();
  try {
    const res = await fetch(`${API_BASE_URL}/health`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    return { online: res.ok, latencyMs: Math.round(performance.now() - startedAt) };
  } catch {
    return { online: false, latencyMs: 0 };
  }
}

/** One line at the bottom of the window: is the API up, what is running, and who is signed in. */
export function StatusBar({ token, profile }: { token: string; profile: PortalProfile }) {
  const { lang, pick } = useLanguage();
  const [api, setApi] = useState<ApiStatus | null>(null);
  const [runningJobs, setRunningJobs] = useState<number | null>(null);
  const isAdmin = profile.role === "admin";
  const live = useLive();

  useEffect(() => {
    let stopped = false;
    async function refresh() {
      if (document.hidden) return;
      const status = await checkApi();
      if (stopped) return;
      setApi(status);
      if (!status.online) {
        setRunningJobs(null);
        return;
      }
      try {
        const res = await portalApi.listJobs(token, {
          scope: isAdmin ? "all" : "mine",
          status: "processing",
          limit: 1,
        });
        if (!stopped) setRunningJobs(res.pagination?.total ?? res.jobs.length);
      } catch {
        if (!stopped) setRunningJobs(null);
      }
    }

    const check = () => void refresh();
    check();
    const timer = setInterval(check, CHECK_EVERY_MS);
    // A tab in the background does not check, so catch up as soon as it is looked at again.
    document.addEventListener("visibilitychange", check);
    window.addEventListener(JOBS_CHANGED_EVENT, check);
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener(JOBS_CHANGED_EVENT, check);
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
    };
  }, [token, isAdmin]);

  return (
    <footer className="z-20 flex h-8 shrink-0 items-center justify-between gap-4 border-t border-line bg-surface px-4 text-xs text-soft">
      <div className="flex min-w-0 items-center gap-4">
        <span className="flex shrink-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${!api ? "bg-line-strong" : api.online ? "bg-ok" : "bg-bad"}`}
          />
          <span role="status">
            {!api
              ? pick("Checking API", "Đang kiểm tra API")
              : api.online
                ? pick("API online", "API hoạt động")
                : pick("API unreachable", "Mất kết nối API")}
          </span>
          {api?.online && (
            <span className="font-mono text-faint tabular-nums">{api.latencyMs} ms</span>
          )}
        </span>
        {api?.online && live && (
          <span
            className="hidden shrink-0 sm:inline"
            title={pick(
              "Job changes appear here as they happen.",
              "Thay đổi của job hiện ra ngay khi xảy ra."
            )}
          >
            {pick("Live updates", "Cập nhật trực tiếp")}
          </span>
        )}
        {runningJobs !== null && (
          <Link to="/jobs" className="truncate rounded tabular-nums hover:text-ink hover:underline">
            {runningJobs === 0
              ? pick("No jobs running", "Không có job đang chạy")
              : pick(
                  `${runningJobs} ${runningJobs === 1 ? "job" : "jobs"} running`,
                  `${runningJobs} job đang chạy`
                )}
          </Link>
        )}
      </div>
      <span className="hidden min-w-0 truncate sm:block">
        {profile.email} · {getRoleCopy(profile.role, lang).label}
      </span>
    </footer>
  );
}
