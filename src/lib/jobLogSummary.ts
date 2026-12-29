import type { JobLogEntry } from "@/types";

/** Something that happened while one batch was being written. */
export type BatchEvent =
  | { kind: "busy"; seq: number; seconds: number }
  | { kind: "model"; seq: number; model: string }
  | { kind: "tool"; seq: number; tool: string; functions: string[] };

export interface LogBatch {
  seq: number;
  /** Position as the API reports it, such as "2/40". */
  step: string;
  functions: number;
  startedAt: number;
  /** Missing while the batch runs, or when the log does not say when it ended. */
  endedAt?: number;
  events: BatchEvent[];
}

export type LogItem =
  | { kind: "clone"; seq: number; branch: string; startedAt: number; endedAt?: number }
  /** Consecutive batches for the same feature. */
  | { kind: "work"; seq: number; title: string; batches: LogBatch[] }
  | { kind: "overview"; seq: number; fallback: boolean }
  | { kind: "done"; seq: number; documents: number; tokens: number; seconds: number }
  /** A line this summary does not know; shown as it is. */
  | { kind: "raw"; seq: number; entry: JobLogEntry };

export interface LogSummary {
  items: LogItem[];
  /** Functions left without a document because the job reached its batch limit. */
  skipped: { functions: number; total: number; batchLimit: number } | null;
  busyCount: number;
  modelChanges: number;
}

const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * Turns the API's log lines into a short timeline. Lines are recognised by
 * their fields rather than their wording, which differs between AI providers.
 */
export function summarizeLog(entries: JobLogEntry[]): LogSummary {
  const summary: LogSummary = { items: [], skipped: null, busyCount: 0, modelChanges: 0 };
  const { items } = summary;
  let clone: Extract<LogItem, { kind: "clone" }> | null = null;
  let batch: LogBatch | null = null;

  for (const entry of entries) {
    const { seq } = entry;
    const meta = entry.meta ?? {};
    const at = new Date(entry.ts).getTime();
    if (clone && clone.endedAt === undefined) clone.endedAt = at;

    if ("step" in meta && /^\d+\/\d+$/.test(str(meta.step))) {
      if (batch) batch.endedAt = at;
      batch = {
        seq,
        step: str(meta.step),
        functions: num(meta.nodes_count),
        startedAt: at,
        events: [],
      };
      const title = (str(meta.target) || str(meta.feature) || entry.message).replace(/^Feature: /, "");
      const last = items[items.length - 1];
      if (last?.kind === "work" && last.title === title) last.batches.push(batch);
      else items.push({ kind: "work", seq, title, batches: [batch] });
    } else if ("retry_in_seconds" in meta) {
      summary.busyCount += 1;
      if (batch) batch.events.push({ kind: "busy", seq, seconds: num(meta.retry_in_seconds) });
    } else if ("active_model" in meta) {
      summary.modelChanges += 1;
      if (batch) batch.events.push({ kind: "model", seq, model: str(meta.active_model) });
    } else if ("from_model" in meta && "candidates" in meta) {
      // Announces a model change; the line that names the new model follows.
    } else if (batch && "tool" in meta) {
      const ids = (meta.args as { node_ids?: unknown } | undefined)?.node_ids;
      const functions = Array.isArray(ids) ? ids.map(String) : [];
      batch.events.push({ kind: "tool", seq, tool: str(meta.tool), functions });
    } else if ("truncated_nodes_count" in meta) {
      summary.skipped = {
        functions: num(meta.truncated_nodes_count),
        total: num(meta.total_input_nodes),
        batchLimit: num(meta.max_node_batches),
      };
    } else if ("repo_url" in meta && "doc_granularity" in meta && items.length === 0) {
      clone = { kind: "clone", seq, branch: str(meta.branch), startedAt: at };
      items.push(clone);
    } else if ("module_edges_count" in meta) {
      batch = null;
      items.push({ kind: "overview", seq, fallback: meta.used_fallback === true });
    } else if ("documents_count" in meta && "total_tokens" in meta) {
      batch = null;
      items.push({
        kind: "done",
        seq,
        documents: num(meta.documents_count),
        tokens: num(meta.total_tokens),
        seconds: Math.round((at - new Date(entries[0]!.ts).getTime()) / 1000),
      });
    } else {
      items.push({ kind: "raw", seq, entry });
    }
  }
  return summary;
}
