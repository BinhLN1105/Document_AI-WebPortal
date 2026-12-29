import type { JobProgress, PortalJobItem } from "@/types";

/** The same list with one job's progress replaced; a job not in it changes nothing. */
export function withProgress(
  jobs: PortalJobItem[],
  jobId: string,
  progress: JobProgress
): PortalJobItem[] {
  return jobs.map((job) =>
    job.job_id === jobId && job.status === "processing" ? { ...job, progress } : job
  );
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "5 minutes ago" in the given language; under a minute reads as "now". */
export function timeAgo(isoDate: string, locale: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(isoDate).getTime()) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return format.format(-Math.floor(seconds / size), unit);
  }
  return format.format(0, "second");
}
