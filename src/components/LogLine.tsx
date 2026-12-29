import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useLanguage } from "@/lib/i18n";
import type { JobLogEntry, JobLogLevel } from "@/types";

function formatLogTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 19);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** The same on every line. */
const HIDDEN_META = new Set(["job_id"]);

interface MetaView {
  /** Short values, shown on the line itself. */
  short: Array<{ k: string; v: string }>;
  /** Objects and long text, shown when the line is opened. */
  long: Array<{ k: string; v: string }>;
}

function splitMeta(meta?: Record<string, unknown>): MetaView {
  const view: MetaView = { short: [], long: [] };
  for (const [k, raw] of Object.entries(meta ?? {})) {
    if (HIDDEN_META.has(k) || raw === null || raw === undefined) continue;
    const isObject = typeof raw === "object";
    const v = isObject ? JSON.stringify(raw, null, 2) : String(raw);
    (isObject || v.length > 72 ? view.long : view.short).push({ k, v });
  }
  return view;
}

const MESSAGE_TONE: Record<JobLogLevel, string> = {
  INFO: "text-ink",
  WARN: "text-warn",
  ERROR: "text-bad",
};

/** One log line as the API wrote it, with its fields. */
export function LogLine({ entry, isNew = false }: { entry: JobLogEntry; isNew?: boolean }) {
  const { pick } = useLanguage();
  const [open, setOpen] = useState(false);
  const meta = splitMeta(entry.meta);
  const expandable = meta.long.length > 0;

  return (
    <motion.div
      initial={isNew ? { opacity: 0, y: 8 } : false}
      animate={{ opacity: 1, y: 0 }}
      className={`grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-3 border-l-2 px-3 py-1.5 ${
        entry.level === "ERROR"
          ? "border-bad bg-bad-soft"
          : entry.level === "WARN"
            ? "border-warn bg-warn-soft"
            : "border-transparent"
      }`}
    >
      <time dateTime={entry.ts} className="text-faint tabular-nums select-none">
        {formatLogTime(entry.ts)}
      </time>
      <div className="min-w-0">
        <p className={`break-words ${MESSAGE_TONE[entry.level]}`}>
          {entry.level !== "INFO" && <span className="mr-2 font-semibold">{entry.level}</span>}
          {entry.message}
        </p>
        {(meta.short.length > 0 || expandable) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs">
            {meta.short.map((m) => (
              <span key={m.k} className="min-w-0 break-all">
                <span className="text-faint">{m.k}</span>{" "}
                <span className="text-ink">{m.v}</span>
              </span>
            ))}
            {expandable && (
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen((v) => !v)}
                className="inline-flex min-h-6 items-center gap-1 rounded text-accent hover:underline"
              >
                <ChevronRight
                  className={`h-3 w-3 transition-transform duration-150 ${open ? "rotate-90" : ""}`}
                  aria-hidden="true"
                />
                {meta.long.map((m) => m.k).join(", ")}
                <span className="sr-only">
                  {open ? pick("(hide)", "(ẩn)") : pick("(show)", "(hiện)")}
                </span>
              </button>
            )}
          </p>
        )}
        {open &&
          meta.long.map((m) => (
            <pre
              key={m.k}
              tabIndex={0}
              aria-label={m.k}
              className="mt-1.5 max-h-64 overflow-auto rounded border border-line bg-sunken p-3 text-xs break-words whitespace-pre-wrap text-ink"
            >
              {m.v}
            </pre>
          ))}
      </div>
    </motion.div>
  );
}
