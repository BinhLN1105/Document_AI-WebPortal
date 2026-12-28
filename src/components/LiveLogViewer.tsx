import {
  ArrowDown,
  Check,
  Copy,
  Pause,
  Play,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { portalApi } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import type { JobLogEntry, JobLogLevel } from "../types";

interface LiveLogViewerProps {
  token: string;
  jobId: string;
  jobStatus?: string | null;
  apiKey?: string;
  compact?: boolean;
}

type StreamState = "connecting" | "live" | "ended" | "error";

function formatLogTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(11, 19);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatMetaChips(meta?: Record<string, unknown>): Array<{ k: string; v: string }> {
  if (!meta) return [];
  const chips: Array<{ k: string; v: string }> = [];
  for (const [k, raw] of Object.entries(meta)) {
    if (k === "job_id") continue;
    let v: string;
    if (typeof raw === "string") v = raw;
    else if (typeof raw === "number" || typeof raw === "boolean") v = String(raw);
    else v = JSON.stringify(raw);
    chips.push({ k, v: v.length > 70 ? `${v.slice(0, 67)}...` : v });
    if (chips.length >= 6) break;
  }
  return chips;
}

export function LiveLogViewer({
  token,
  jobId,
  jobStatus,
  apiKey,
  compact = false,
}: LiveLogViewerProps) {
  const { pick } = useLanguage();
  const [logs, setLogs] = useState<JobLogEntry[]>([]);
  const [streamState, setStreamState] = useState<StreamState>("connecting");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<"ALL" | JobLogLevel>("ALL");
  const [searchText, setSearchText] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [copied, setCopied] = useState(false);
  const [reconnectTick, setReconnectTick] = useState(0);

  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const seenSeqRef = useRef<Set<number>>(new Set());
  const maxSeqRef = useRef<number>(0);
  const jobStatusRef = useRef<string | null | undefined>(jobStatus);
  jobStatusRef.current = jobStatus;

  useEffect(() => {
    setLogs([]);
    seenSeqRef.current = new Set();
    maxSeqRef.current = 0;
    setStreamState("connecting");
    setErrorMsg(null);

    let disposed = false;
    let sseOpened = false;
    let ended = false;
    let fallbackPollTimer: ReturnType<typeof setInterval> | null = null;

    const trimmedApiKey = apiKey?.trim() || undefined;

    const appendEntries = (entries: JobLogEntry[]) => {
      if (disposed || entries.length === 0) return;
      const fresh: JobLogEntry[] = [];
      for (const entry of entries) {
        if (seenSeqRef.current.has(entry.seq)) continue;
        seenSeqRef.current.add(entry.seq);
        if (entry.seq > maxSeqRef.current) maxSeqRef.current = entry.seq;
        fresh.push(entry);
      }
      if (fresh.length === 0) return;
      setLogs((prev) => {
        const next = [...prev, ...fresh];
        return next.length > 800 ? next.slice(next.length - 800) : next;
      });
    };

    const stopFallbackPoll = () => {
      if (fallbackPollTimer !== null) {
        clearInterval(fallbackPollTimer);
        fallbackPollTimer = null;
      }
    };

    const fetchSnapshot = async (): Promise<boolean> => {
      if (disposed || ended) return false;
      try {
        const data = await portalApi.getJobLogs(token, jobId, {
          afterSeq: maxSeqRef.current,
          ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
        });
        if (disposed) return false;
        appendEntries(data.logs);
        if (data.last_seq > maxSeqRef.current) maxSeqRef.current = data.last_seq;
        setErrorMsg(null);
        if (data.status !== "processing") {
          ended = true;
          stopFallbackPoll();
          setStreamState("ended");
        } else {
          setStreamState("live");
        }
        return true;
      } catch (err) {
        if (disposed) return false;
        const msg = err instanceof Error ? err.message : "Failed to load logs";
        setErrorMsg(msg);
        setStreamState("error");
        stopFallbackPoll();
        return false;
      }
    };

    const startFallbackPoll = () => {
      if (disposed || ended || fallbackPollTimer !== null) return;
      void fetchSnapshot();
      fallbackPollTimer = setInterval(() => {
        void fetchSnapshot();
      }, 2500);
    };

    // Nạp ngay snapshot hiện có (<100ms) để người dùng thấy log tức thì mà không phải chờ SSE handshake
    void fetchSnapshot();

    const stopSse = portalApi.streamJobLogs(
      token,
      jobId,
      {
        onOpen: () => {
          if (disposed || ended) return;
          sseOpened = true;
          stopFallbackPoll();
          setErrorMsg(null);
          setStreamState(jobStatusRef.current === "processing" ? "live" : "ended");
        },
        onLog: (entry) => {
          appendEntries([entry]);
          if (!ended && jobStatusRef.current === "processing") {
            setStreamState("live");
          }
        },
        onEnd: () => {
          if (disposed) return;
          ended = true;
          stopFallbackPoll();
          setStreamState("ended");
        },
        onError: (msg) => {
          if (disposed || ended) return;
          // Nếu lỗi quyền/không tìm thấy (404/401/403) thì báo lỗi thẳng; còn lỗi đứt kết nối SSE khi job đang chạy thì tự fallback sang polling
          const isTerminalAuthError = /not found|unauthorized|forbidden|disabled/i.test(msg);
          if (!isTerminalAuthError && jobStatusRef.current === "processing") {
            startFallbackPoll();
          } else {
            setErrorMsg(msg);
            setStreamState("error");
          }
        },
      },
      trimmedApiKey ? { apiKey: trimmedApiKey } : undefined
    );

    // Nếu sau 4 giây SSE vẫn chưa mở được (VD proxy/antivirus giữ buffer), tự chuyển sang polling định kỳ
    const sseWatchdog = setTimeout(() => {
      if (!disposed && !ended && !sseOpened && jobStatusRef.current === "processing") {
        startFallbackPoll();
      }
    }, 4000);

    return () => {
      disposed = true;
      clearTimeout(sseWatchdog);
      stopFallbackPoll();
      stopSse();
    };
  }, [token, jobId, apiKey, reconnectTick]);

  // Đồng bộ trạng thái kết thúc khi jobStatus từ polling bên ngoài chuyển sang done/failed
  useEffect(() => {
    if (jobStatus && jobStatus !== "processing" && streamState === "live") {
      const trimmedApiKey = apiKey?.trim() || undefined;
      void portalApi
        .getJobLogs(token, jobId, {
          afterSeq: maxSeqRef.current,
          ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
        })
        .then((data) => {
          const fresh: JobLogEntry[] = [];
          for (const entry of data.logs) {
            if (seenSeqRef.current.has(entry.seq)) continue;
            seenSeqRef.current.add(entry.seq);
            if (entry.seq > maxSeqRef.current) maxSeqRef.current = entry.seq;
            fresh.push(entry);
          }
          if (fresh.length > 0) {
            setLogs((prev) => {
              const next = [...prev, ...fresh];
              return next.length > 800 ? next.slice(next.length - 800) : next;
            });
          }
          setStreamState("ended");
        })
        .catch(() => {
          setStreamState("ended");
        });
    }
  }, [jobStatus, streamState, token, jobId, apiKey]);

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
  }, [filteredLogs.length, autoScroll]);

  function handleScroll() {
    const el = scrollBoxRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom > 48 && autoScroll) {
      setAutoScroll(false);
    } else if (distanceFromBottom <= 16 && !autoScroll) {
      setAutoScroll(true);
    }
  }

  function handleCopyAll() {
    const text = filteredLogs
      .map((l) => {
        const metaStr = l.meta ? ` ${JSON.stringify(l.meta)}` : "";
        return `[${l.ts}] [${l.level}] ${l.message}${metaStr}`;
      })
      .join("\n");
    void navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div
      className={`flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-[#0B0E14] text-slate-100 shadow-2xs dark:border-white/[0.1] ${
        compact ? "h-80" : "min-h-0 flex-1"
      }`}
    >
      {/* Header Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] bg-[#11151E] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
            <Terminal className="h-3.5 w-3.5 text-[#3ECF8E]" />
            {pick("Execution logs", "Nhật ký chạy thực tế")}
          </span>

          {streamState === "live" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-[#3ECF8E]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#3ECF8E]" />
              LIVE
            </span>
          ) : streamState === "connecting" ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/30 bg-blue-500/15 px-2 py-0.5 text-[11px] font-medium text-blue-300">
              {pick("Connecting...", "Đang kết nối...")}
            </span>
          ) : streamState === "error" ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300">
              {pick("Disconnected", "Mất kết nối")}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.06] px-2 py-0.5 text-[11px] font-medium text-slate-300 tabular-nums">
              {logs.length} {pick("lines", "dòng")}
            </span>
          )}

          {/* Level Filter Pills */}
          <div className="inline-flex rounded-lg border border-white/[0.09] bg-[#0B0E14] p-0.5 text-[11px] font-medium tabular-nums">
            {(
              [
                { id: "ALL", label: `${pick("All", "Tất cả")} (${counts.all})` },
                { id: "INFO", label: `INFO (${counts.INFO})` },
                { id: "WARN", label: `WARN (${counts.WARN})` },
                { id: "ERROR", label: `ERROR (${counts.ERROR})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLevelFilter(tab.id)}
                className={`cursor-pointer rounded-md px-2 py-0.5 transition-colors ${
                  levelFilter === tab.id
                    ? tab.id === "ERROR"
                      ? "bg-rose-500/25 text-rose-200"
                      : tab.id === "WARN"
                        ? "bg-amber-500/25 text-amber-200"
                        : "bg-white/[0.14] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder={pick("Filter...", "Lọc log...")}
              className="w-32 rounded-md border border-white/[0.1] bg-[#0B0E14] py-1 pl-6 pr-2 text-[11px] text-slate-200 placeholder-slate-500 focus:border-[#3ECF8E]/60 focus:outline-none sm:w-40"
            />
          </div>

          <button
            type="button"
            onClick={() => setAutoScroll((v) => !v)}
            title={
              autoScroll
                ? pick("Pause auto-scroll", "Tạm dừng tự cuộn")
                : pick("Resume auto-scroll", "Tiếp tục tự cuộn")
            }
            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
              autoScroll
                ? "border-[#3ECF8E]/35 bg-[#3ECF8E]/10 text-[#3ECF8E]"
                : "border-white/[0.1] bg-white/[0.04] text-slate-400 hover:text-white"
            }`}
          >
            {autoScroll ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            <span className="hidden sm:inline">{pick("Follow", "Theo dõi")}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyAll}
            disabled={filteredLogs.length === 0}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-white/[0.1] hover:text-white disabled:opacity-40"
          >
            {copied ? (
              <Check className="h-3 w-3 text-[#3ECF8E]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">
              {copied ? pick("Copied", "Đã chép") : "Copy"}
            </span>
          </button>

          {(streamState === "error" || streamState === "connecting") && (
            <button
              type="button"
              onClick={() => setReconnectTick((n) => n + 1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-amber-400/35 bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-200 transition-colors hover:bg-amber-500/25"
            >
              <RefreshCw className="h-3 w-3" />
              {pick("Retry", "Kết nối lại")}
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Monospace Log Body */}
      <div className="relative flex-1 min-h-0">
        <div
          ref={scrollBoxRef}
          onScroll={handleScroll}
          className="h-full overflow-y-auto p-3 font-mono text-[11.5px] leading-relaxed"
        >
          {errorMsg && (
            <div className="mb-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {filteredLogs.length === 0 ? (
            <div className="flex h-full min-h-[120px] items-center justify-center text-xs text-slate-500">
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
          ) : (
            <div className="space-y-1">
              {filteredLogs.map((entry) => {
                const chips = formatMetaChips(entry.meta);
                const levelClass =
                  entry.level === "ERROR"
                    ? "bg-rose-500/20 text-rose-300 border-rose-500/30"
                    : entry.level === "WARN"
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                      : "bg-emerald-500/15 text-[#3ECF8E] border-emerald-500/25";
                const msgClass =
                  entry.level === "ERROR"
                    ? "text-rose-200"
                    : entry.level === "WARN"
                      ? "text-amber-100"
                      : "text-slate-200";

                return (
                  <div
                    key={entry.seq}
                    className="flex items-start gap-2 rounded px-1.5 py-0.5 hover:bg-white/[0.04]"
                  >
                    <span className="shrink-0 select-none text-slate-500 tabular-nums">
                      {formatLogTime(entry.ts)}
                    </span>
                    <span
                      className={`mt-0.5 shrink-0 rounded border px-1.5 py-0 text-[10px] font-semibold leading-4 ${levelClass}`}
                    >
                      {entry.level}
                    </span>
                    <div className="min-w-0 flex-1 break-words">
                      <span className={msgClass}>{entry.message}</span>
                      {chips.length > 0 && (
                        <span className="ml-2 inline-flex flex-wrap gap-1 align-middle">
                          {chips.map((c) => (
                            <span
                              key={c.k}
                              className="rounded bg-white/[0.06] px-1.5 py-0 text-[10.5px] text-slate-400"
                            >
                              <span className="text-slate-500">{c.k}=</span>
                              <span className="text-slate-300">{c.v}</span>
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Floating Jump-to-Latest Button when scrolled up */}
        {!autoScroll && filteredLogs.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setAutoScroll(true);
              if (scrollBoxRef.current) {
                scrollBoxRef.current.scrollTop = scrollBoxRef.current.scrollHeight;
              }
            }}
            className="absolute bottom-3 right-4 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#3ECF8E]/40 bg-[#11151E]/95 px-3 py-1 text-[11px] font-semibold text-[#3ECF8E] shadow-lg backdrop-blur-sm transition-colors hover:bg-[#1A2230]"
          >
            <ArrowDown className="h-3 w-3" />
            {pick("Jump to latest", "Cuộn xuống mới nhất")}
          </button>
        )}
      </div>
    </div>
  );
}
