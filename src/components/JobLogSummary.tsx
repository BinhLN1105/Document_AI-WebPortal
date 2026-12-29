import { AlertTriangle, Check, ChevronRight } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { LogLine } from "@/components/LogLine";
import { Notice, PixelLoader } from "@/components/portal-kit";
import { useLanguage } from "@/lib/i18n";
import { summarizeLog, type BatchEvent, type LogBatch, type LogItem } from "@/lib/jobLogSummary";
import type { JobLogEntry } from "@/types";

function formatSeconds(total: number): string {
  const s = Math.max(0, Math.round(total));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

function elapsed(from: number, to: number | undefined): string | null {
  return to === undefined ? null : formatSeconds((to - from) / 1000);
}

/** The API shortens long lists to this many entries. */
const LIST_LIMIT = 20;

type RowState = "done" | "running" | "warn";

function functionCount(n: number, pick: (en: string, vi: string) => string): string {
  return pick(`${n} function${n === 1 ? "" : "s"}`, `${n} hàm`);
}

function Row({
  state,
  title,
  detail,
  note,
  time,
}: {
  state: RowState;
  title: ReactNode;
  detail?: ReactNode;
  note?: ReactNode;
  time?: ReactNode;
}) {
  const { pick } = useLanguage();
  return (
    <span className="flex min-h-9 min-w-0 flex-1 items-center gap-3 py-1.5">
      <span className="flex w-4 shrink-0 justify-center">
        {state === "running" ? (
          <span className="text-accent">
            <PixelLoader />
          </span>
        ) : state === "warn" ? (
          <AlertTriangle className="h-4 w-4 text-warn" aria-hidden="true" />
        ) : (
          <Check className="h-4 w-4 text-ok" aria-hidden="true" />
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-left">
        <span className="font-medium break-words text-ink">{title}</span>
        {detail && <span className="text-soft tabular-nums">{detail}</span>}
        {note && <span className="text-warn">{note}</span>}
      </span>
      <span className="shrink-0 text-faint tabular-nums">
        {state === "running" ? pick("Running", "Đang chạy") : time}
      </span>
    </span>
  );
}

function EventLine({ event }: { event: BatchEvent }) {
  const { pick } = useLanguage();
  if (event.kind === "busy") {
    return (
      <span className="text-warn">
        {pick(`AI busy, retried after ${event.seconds}s`, `AI bận, thử lại sau ${event.seconds} giây`)}
      </span>
    );
  }
  if (event.kind === "model") {
    return (
      <span className="break-all">
        {pick("Changed model to", "Đổi sang model")} {event.model}
      </span>
    );
  }
  const count = `${event.functions.length}${event.functions.length >= LIST_LIMIT ? "+" : ""}`;
  const label =
    event.tool === "doc_ma_nguon_ham" || event.tool === "doc_nhieu_ma_nguon_ham"
      ? event.functions.length > 0
        ? pick(`Read the code of ${count} function(s)`, `Đọc code ${count} hàm`)
        : pick("Read a function's code", "Đọc code một hàm")
      : event.tool === "kiem_tra_cu_phap_so_do"
        ? pick("Checked a diagram", "Kiểm tra sơ đồ")
        : event.tool === "xem_ham_lien_quan"
          ? pick("Looked up related functions", "Xem các hàm liên quan")
          : event.tool;
  return <span title={event.functions.join("\n") || undefined}>{label}</span>;
}

function Batch({ batch, running }: { batch: LogBatch; running: boolean }) {
  const { pick } = useLanguage();
  return (
    <li className="py-1.5">
      <div className="flex gap-3 tabular-nums">
        <span className="text-ink">{pick(`Batch ${batch.step}`, `Lô ${batch.step}`)}</span>
        <span className="flex-1">
          {functionCount(batch.functions, pick)}
        </span>
        <span className="text-faint">
          {running ? pick("Running", "Đang chạy") : elapsed(batch.startedAt, batch.endedAt)}
        </span>
      </div>
      {batch.events.length > 0 && (
        <ul className="mt-1 space-y-0.5 pl-4">
          {batch.events.map((event) => (
            <li key={event.seq}>
              <EventLine event={event} />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function WorkItem({ item, state }: { item: Extract<LogItem, { kind: "work" }>; state: RowState }) {
  const { pick } = useLanguage();
  const [open, setOpen] = useState(false);
  const { batches } = item;
  const functions = batches.reduce((sum, b) => sum + b.functions, 0);
  const busy = batches.flatMap((b) => b.events).filter((e) => e.kind === "busy").length;
  const last = batches[batches.length - 1]!;

  return (
    <li>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 pr-3 pl-4 transition-colors hover:bg-sunken"
      >
        <Row
          state={state}
          title={item.title}
          detail={
            <>
              {functionCount(functions, pick)}
              {batches.length > 1 && pick(`, ${batches.length} batches`, `, ${batches.length} lô`)}
            </>
          }
          note={busy > 0 && pick(`AI busy ${busy}×`, `AI bận ${busy} lần`)}
          time={elapsed(batches[0]!.startedAt, last.endedAt)}
        />
        <ChevronRight
          className={`h-4 w-4 shrink-0 text-faint transition-transform duration-150 ${open ? "rotate-90" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ul className="mr-9 mb-2 ml-11 divide-y divide-line border-y border-line text-soft">
          {batches.map((batch) => (
            <Batch key={batch.seq} batch={batch} running={state === "running" && batch === last} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** The job as a short timeline: what was written, how long it took, and what went wrong. */
export function JobLogSummary({ logs, running }: { logs: JobLogEntry[]; running: boolean }) {
  const { pick, dateLocale } = useLanguage();
  const summary = useMemo(() => summarizeLog(logs), [logs]);
  const { items, skipped, busyCount, modelChanges } = summary;
  const lastStep = items.filter((item) => item.kind !== "raw").at(-1);
  // An error after the last step is what stopped it.
  const stopped =
    !running &&
    lastStep?.kind !== "done" &&
    items.some((item) => item.kind === "raw" && item.entry.level === "ERROR" && item.seq > (lastStep?.seq ?? 0));

  const troubles = [
    busyCount > 0 && pick(`AI was busy ${busyCount} times`, `AI bận ${busyCount} lần`),
    modelChanges > 0 && pick(`model changed ${modelChanges} times`, `đổi model ${modelChanges} lần`),
  ].filter(Boolean);

  return (
    <div className="pb-2">
      {skipped && (
        <Notice
          tone="warn"
          title={pick(
            `${skipped.functions} of ${skipped.total} functions have no document`,
            `${skipped.functions}/${skipped.total} hàm không có tài liệu`
          )}
        >
          {pick(
            `The job reached its limit of ${skipped.batchLimit} AI batches.`,
            `Job đã chạm mức tối đa ${skipped.batchLimit} lô gọi AI.`
          )}
        </Notice>
      )}
      {troubles.length > 0 && (
        <p className="border-b border-line px-4 py-2.5 text-soft tabular-nums">{troubles.join(", ")}</p>
      )}
      <ol className="pt-1">
        {items.map((item) => {
          const isRunning = running && item === lastStep;
          const state = isRunning ? "running" : stopped && item === lastStep ? "warn" : "done";
          if (item.kind === "raw") {
            return (
              <li key={item.seq} className="font-mono">
                <LogLine entry={item.entry} />
              </li>
            );
          }
          if (item.kind === "work") {
            return <WorkItem key={item.seq} item={item} state={state} />;
          }
          return (
            <li key={item.seq} className="flex pr-9 pl-4">
              {item.kind === "clone" ? (
                <Row
                  state={state}
                  title={pick("Download the code", "Tải mã nguồn")}
                  detail={item.branch}
                  time={elapsed(item.startedAt, item.endedAt)}
                />
              ) : item.kind === "overview" ? (
                <Row
                  state={item.fallback ? "warn" : "done"}
                  title={pick("Write the overview", "Viết tổng quan")}
                  note={
                    item.fallback &&
                    pick("AI failed, so a basic template was used", "AI không viết được nên dùng mẫu cơ bản")
                  }
                />
              ) : (
                <Row
                  state="done"
                  title={pick("Finished", "Hoàn tất")}
                  detail={pick(
                    `${item.documents} documents, ${item.tokens.toLocaleString(dateLocale)} tokens`,
                    `${item.documents} tài liệu, ${item.tokens.toLocaleString(dateLocale)} token`
                  )}
                  time={formatSeconds(item.seconds)}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
