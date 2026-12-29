import {
  ArrowDown,
  Check,
  Copy,
  Pause,
  Play,
  RefreshCw,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { JobLogSummary } from "@/components/JobLogSummary";
import { LogLine } from "@/components/LogLine";
import { Loading, Segmented } from "@/components/portal-kit";
import { ApiClientError, portalApi } from "@/lib/api";
import { useLanguage } from "@/lib/i18n";
import type { JobLogEntry, JobLogLevel } from "@/types";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

/** Gives up height, down to a readable minimum, when its panel runs out of room. */
const PLAIN_SIZE = "h-80 min-h-40";

interface LiveLogViewerProps {
  token: string;
  jobId: string;
  jobStatus?: string | null;
  /** Only the summary, without the toolbar and the original lines. */
  plain?: boolean;
}

/** Some proxies hold back a stream; after this long without one, ask for the log instead. */
const STREAM_OPEN_TIMEOUT_MS = 4000;
const POLL_INTERVAL_MS = 2500;

type StreamState = "connecting" | "live" | "ended" | "error";

/** Presence dot: always in the same place, only its colour changes. */
function StatusDot({ state }: { state: StreamState }) {
  const { pick } = useLanguage();
  const { color, label } = {
    live: { color: "bg-ok", label: pick("Live", "Đang trực tiếp") },
    connecting: { color: "bg-warn", label: pick("Connecting", "Đang kết nối") },
    error: { color: "bg-bad", label: pick("Disconnected", "Mất kết nối") },
    ended: { color: "bg-line-strong", label: pick("Log ended", "Log đã kết thúc") },
  }[state];
  return (
    <span title={label} className="relative m-1 inline-flex h-2.5 w-2.5 shrink-0">
      {state === "live" && (
        <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-full bg-ok opacity-60" />
      )}
      <span
        aria-hidden="true"
        className={`relative h-full w-full rounded-full transition-colors duration-300 ${color}`}
      />
      <span role="status" className="sr-only">
        {label}
      </span>
    </span>
  );
}

export function LiveLogViewer({
  token,
  jobId,
  jobStatus,
  plain = false,
}: LiveLogViewerProps) {
  const { pick } = useLanguage();
  const [logs, setLogs] = useState<JobLogEntry[]>([]);
  const [streamState, setStreamState] = useState<StreamState>("connecting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [view, setView] = useState<"summary" | "lines">("summary");
  const showLines = view === "lines" && !plain;
  const [levelFilter, setLevelFilter] = useState<"ALL" | JobLogLevel>("ALL");
  const [searchText, setSearchText] = useState("");
  const finished = jobStatus === "done" || jobStatus === "failed";
  // A finished job opens at the top, where the warnings are.
  const [autoScroll, setAutoScroll] = useState(!finished);
  const [copied, setCopied] = useState(false);
  const [reconnectTick, setReconnectTick] = useState(0);

  /** Set once this job's lines have been on screen, so a job that finishes does not flash a loader. */
  const [revealed, setRevealed] = useState(false);
  const loading = !revealed && jobStatus !== "processing";

  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  /** Arrival time per line, so filtering does not replay the entrance. */
  const seenSeqRef = useRef<Map<number, number>>(new Map());
  /** Fetches what the stream has not delivered; set while this job's log is open. */
  const catchUpRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setLogs([]);
    seenSeqRef.current = new Map();
    setRevealed(false);
  }, [jobId]);

  useEffect(() => {
    if (jobStatus === "processing" || streamState === "ended" || streamState === "error") {
      setRevealed(true);
    }
  }, [jobStatus, streamState]);

  // Reconnecting replays the log from the start; lines already shown are skipped by seq.
  useEffect(() => {
    setStreamState("connecting");
    setErrorMsg(null);

    let closed = false;
    let ended = false;
    let pollTimer: ReturnType<typeof setTimeout> | undefined;
    let polling = false;

    function append(entries: JobLogEntry[]) {
      const fresh = entries.filter((entry) => !seenSeqRef.current.has(entry.seq));
      if (closed || fresh.length === 0) return;
      for (const entry of fresh) seenSeqRef.current.set(entry.seq, performance.now());
      // Lines read back from the server's disk can arrive out of order.
      setLogs((prev) => [...prev, ...fresh].sort((a, b) => a.seq - b.seq).slice(-800));
    }

    function end() {
      if (closed) return;
      ended = true;
      clearTimeout(pollTimer);
      setErrorMsg(null);
      setStreamState("ended");
    }

    async function loadSnapshot() {
      const afterSeq = Math.max(0, ...seenSeqRef.current.keys());
      const snapshot = await portalApi.getJobLogs(token, jobId, afterSeq);
      append(snapshot.logs);
      return snapshot;
    }

    async function poll() {
      try {
        const { status } = await loadSnapshot();
        if (closed || ended || !polling) return;
        if (status !== "processing") return end();
        setErrorMsg(null);
        setStreamState("live");
      } catch (err) {
        if (closed || ended || !polling) return;
        setErrorMsg(err instanceof Error ? err.message : String(err));
        setStreamState("error");
        // The server answered and refused, so asking again will not help.
        if (err instanceof ApiClientError && err.status < 500 && err.status !== 429) return;
      }
      pollTimer = setTimeout(() => void poll(), POLL_INTERVAL_MS);
    }

    function startPolling() {
      if (closed || ended || polling) return;
      polling = true;
      void poll();
    }

    // Shows the existing log at once. The stream still decides the state, so a failure here is not one.
    void loadSnapshot().catch(() => undefined);
    catchUpRef.current = () => void loadSnapshot().catch(() => undefined);

    const openTimer = setTimeout(startPolling, STREAM_OPEN_TIMEOUT_MS);
    const stopStream = portalApi.streamJobLogs(token, jobId, {
      onOpen: () => {
        clearTimeout(openTimer);
        if (closed || ended) return;
        polling = false;
        clearTimeout(pollTimer);
        setErrorMsg(null);
        setStreamState("live");
      },
      onLog: (entry) => append([entry]),
      onEnd: end,
      onError: () => {
        clearTimeout(openTimer);
        startPolling();
      },
    });

    return () => {
      closed = true;
      catchUpRef.current = null;
      clearTimeout(openTimer);
      clearTimeout(pollTimer);
      stopStream();
    };
  }, [token, jobId, reconnectTick]);

  // The last lines can still be on their way when the job is reported as finished.
  useEffect(() => {
    if (jobStatus && jobStatus !== "processing") catchUpRef.current?.();
  }, [jobStatus]);

  const counts = useMemo(() => {
    let info = 0;
    let warn = 0;
    let err = 0;
    for (const l of logs) {
      if (l.level === "INFO") info += 1;
      else if (l.level === "WARN") warn += 1;
      else err += 1;
    }
    return { all: logs.length, INFO: info, WARN: warn, ERROR: err };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return logs.filter((entry) => {
      if (levelFilter !== "ALL" && entry.level !== levelFilter) return false;
      if (!q) return true;
      if (entry.message.toLowerCase().includes(q)) return true;
      if (entry.meta && JSON.stringify(entry.meta).toLowerCase().includes(q)) return true;
      return false;
    });
  }, [logs, levelFilter, searchText]);

  useEffect(() => {
    if (!autoScroll || !scrollBoxRef.current) return;
    scrollBoxRef.current.scrollTop = scrollBoxRef.current.scrollHeight;
  }, [logs.length, filteredLogs.length, autoScroll, loading, view]);

  function handleScroll() {
    const el = scrollBoxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom > 48 && autoScroll) {
      setAutoScroll(false);
    } else if (distanceFromBottom <= 16 && !autoScroll && !finished) {
      setAutoScroll(true);
    }
  }

  function handleCopyAll() {
    const text = (showLines ? filteredLogs : logs)
      .map((l) => {
        const metaStr = l.meta ? ` ${JSON.stringify(l.meta)}` : "";
        return `[${l.ts}] [${l.level}] ${l.message}${metaStr}`;
      })
      .join("\n");
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  if (loading) {
    return (
      <Loading className={`border border-line bg-surface ${plain ? PLAIN_SIZE : "min-h-0 flex-1"}`}>
        {pick("Loading log...", "Đang tải log...")}
      </Loading>
    );
  }

  return (
    <div
      className={`flex flex-col overflow-hidden border border-line bg-surface text-ink ${
        plain ? PLAIN_SIZE : "min-h-0 flex-1"
      }`}
    >
      {/* Header Toolbar */}
      {!plain && (
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-sunken px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <StatusDot state={streamState} />

          <Segmented
            label={pick("Log view", "Cách xem log")}
            value={view}
            onChange={setView}
            options={[
              { id: "summary", label: pick("Summary", "Tóm tắt") },
              { id: "lines", label: pick("Original log", "Log gốc") },
            ]}
          />

          {showLines && (
          <ToggleGroup
            type="single"
            value={levelFilter}
            onValueChange={(next) => next && setLevelFilter(next as typeof levelFilter)}
            aria-label={pick("Filter by level", "Lọc theo mức")}
            className="rounded-lg border border-line bg-surface p-0.5 text-xs font-medium tabular-nums"
          >
            {(
              [
                { id: "ALL", label: `${pick("All", "Tất cả")} (${counts.all})` },
                { id: "INFO", label: `INFO (${counts.INFO})` },
                { id: "WARN", label: `WARN (${counts.WARN})` },
                { id: "ERROR", label: `ERROR (${counts.ERROR})` },
              ] as const
            ).map((tab) => (
              <ToggleGroupItem
                key={tab.id}
                value={tab.id}
                className={`px-2.5 text-xs ${
                  levelFilter === tab.id
                    ? tab.id === "ERROR"
                      ? "bg-bad-soft text-bad"
                      : tab.id === "WARN"
                        ? "bg-warn-soft text-warn"
                        : "bg-ink/10 text-ink"
                    : "text-faint hover:text-ink"
                }`}
              >
                {tab.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {showLines && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
            <input
              type="search"
              aria-label={pick("Search the log", "Tìm trong log")}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={pick("Filter...", "Lọc log...")}
              className="h-9 w-36 rounded-lg border border-line bg-surface pl-7 pr-2 text-[13px] text-ink placeholder-faint sm:w-40"
            />
          </div>
          )}

          {!finished && (
          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            aria-pressed={autoScroll}
            aria-label={pick("Follow new lines", "Tự cuộn theo dòng mới")}
            title={
              autoScroll
                ? pick("Pause auto-scroll", "Tạm dừng tự cuộn")
                : pick("Resume auto-scroll", "Tiếp tục tự cuộn")
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border min-h-9 px-3 text-[13px] font-medium transition-colors ${
              autoScroll
                ? "border-ok/40 bg-ok-soft text-ok"
                : "border-line bg-surface text-faint hover:text-ink"
            }`}
          >
            {autoScroll ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{pick("Follow", "Theo dõi")}</span>
          </button>
          )}

          <button
            type="button"
            onClick={handleCopyAll}
            aria-label={pick("Copy log", "Chép log")}
            disabled={(showLines ? filteredLogs : logs).length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface min-h-9 px-3 text-[13px] font-medium text-ink transition-colors hover:bg-ink/10 disabled:opacity-40"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-ok" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {copied ? pick("Copied", "Đã chép") : pick("Copy", "Chép")}
            </span>
          </button>

          {streamState === "error" && (
            <button
              type="button"
              onClick={() => setReconnectTick((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-warn/40 bg-warn-soft min-h-9 px-3 text-[13px] font-medium text-warn transition-colors "
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {pick("Retry", "Kết nối lại")}
            </button>
          )}
        </div>
      </div>
      )}

      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollBoxRef}
          onScroll={handleScroll}
          tabIndex={0}
          role="log"
          aria-live="off"
          aria-label={pick("Job log", "Log của job")}
          className={`h-full overflow-y-auto text-[13px] leading-5 ${showLines ? "font-mono" : ""}`}
        >
          {errorMsg && (
            <div className="m-3 flex flex-wrap items-center gap-3 rounded border border-bad/40 bg-bad-soft px-3 py-2 text-bad">
              {errorMsg}
              {plain && (
                <button
                  type="button"
                  onClick={() => setReconnectTick((n) => n + 1)}
                  className="min-h-9 rounded font-semibold underline underline-offset-2"
                >
                  {pick("Retry", "Kết nối lại")}
                </button>
              )}
            </div>
          )}

          {(showLines ? filteredLogs : logs).length === 0 ? (
            <div className="flex h-full min-h-[120px] items-center justify-center text-xs text-faint">
              {streamState === "live" || streamState === "connecting"
                ? pick(
                    "Waiting for live backend pipeline events...",
                    "Đang chờ các dòng log trực tiếp từ server phân tích..."
                  )
                : logs.length === 0
                  ? pick(
                      "No persisted execution logs available for this job.",
                      "Chưa có lịch sử log cho job này (job cũ trước khi bật tính năng Stream Log)."
                    )
                  : pick("No log lines match the current filter.", "Không có dòng log nào khớp bộ lọc.")}
            </div>
          ) : !showLines ? (
            <JobLogSummary logs={logs} running={jobStatus === "processing"} />
          ) : (
            <ol>
              {filteredLogs.map((entry, i) => {
                // A backlog arrives all at once; only its visible tail needs to move.
                const isNew =
                  jobStatus === "processing" &&
                  i >= filteredLogs.length - 30 &&
                  performance.now() - (seenSeqRef.current.get(entry.seq) ?? 0) < 400;
                return (
                  <li key={entry.seq}>
                    <LogLine entry={entry} isNew={isNew} />
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {plain && autoScroll && (
          <span className="absolute right-2 bottom-2 inline-flex">
            <StatusDot state={streamState} />
          </span>
        )}

        {/* Floating Jump-to-Latest Button when scrolled up */}
        {!autoScroll && !finished && logs.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setAutoScroll(true);
              if (scrollBoxRef.current) {
                scrollBoxRef.current.scrollTop = scrollBoxRef.current.scrollHeight;
              }
            }}
            className="absolute bottom-3 right-4 inline-flex items-center gap-1 rounded-full border border-ok/40 bg-sunken min-h-9 px-4 text-[13px] font-semibold text-ok shadow-lg transition-colors hover:bg-surface"
          >
            <ArrowDown className="h-3 w-3" />
            {pick("Jump to latest", "Cuộn xuống mới nhất")}
          </button>
        )}
      </div>
    </div>
  );
}
