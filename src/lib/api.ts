import type {
  ApiKeyItem,
  ApiKeyScope,
  ApiKeyType,
  JobEvent,
  JobLogEntry,
  JobProgress,
  PortalAuditLog,
  PortalJobItem,
  PortalJobsPagination,
  PortalProfile,
  PortalUsageOverview,
  PortalUserRole,
} from "@/types";

const configuredApiUrl = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");

/**
 * "localhost" means the device showing the page. When a phone opens the portal by this
 * machine's network address, the API is on that same address, not on the phone.
 */
export const API_BASE_URL = configuredApiUrl.replace(
  /^(https?:\/\/)(?:localhost|127\.0\.0\.1)(?=[:/]|$)/i,
  (_, scheme: string) => `${scheme}${window.location.hostname}`
);

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
    this.name = "ApiClientError";
  }
}

/**
 * Keys typed in the Playground, by the job each one started. Such a job may belong to the
 * key's owner, so reading it needs the same key. Kept in memory only, never in storage.
 */
const jobKeys = new Map<string, string>();

export function forgetJobKeys(): void {
  jobKeys.clear();
}

/** Fired on window when a job starts or ends, here or anywhere else, so lists and counts update at once. */
export const JOBS_CHANGED_EVENT = "codedoc:jobs-changed";

export function announceJobsChanged(): void {
  window.dispatchEvent(new Event(JOBS_CHANGED_EVENT));
}

/** Reads server-sent events until the server closes the stream. Data that is not JSON is skipped. */
async function readEventStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (eventType: string, data: unknown) => void,
  onActivity?: () => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    onActivity?.();

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split(/\r?\n\r?\n/);
    buffer = frames.pop() ?? "";

    for (const frame of frames) {
      let eventType = "message";
      const dataLines: string[] = [];
      for (const line of frame.split(/\r?\n/)) {
        if (line.startsWith("event:")) eventType = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      if (dataLines.length === 0) continue;
      let data: unknown;
      try {
        data = JSON.parse(dataLines.join("\n"));
      } catch {
        continue;
      }
      onEvent(eventType, data);
    }
  }
}

async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    token?: string;
    apiKey?: string;
    body?: unknown;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.token) headers["Authorization"] = `Bearer ${options.token}`;
  if (options.apiKey) headers["X-API-Key"] = options.apiKey;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";

  const resp = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  const payload = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = (payload as { error?: { code?: string; message?: string } }).error;
    throw new ApiClientError(
      resp.status,
      err?.code ?? `HTTP_${resp.status}`,
      err?.message ?? `Request failed with status ${resp.status}`
    );
  }

  return payload as T;
}

export const portalApi = {
  getMe(token: string) {
    return requestJson<{ profile: PortalProfile }>("/api/v1/portal/me", { token });
  },

  getOverview(token: string, scope: "mine" | "all" = "mine") {
    return requestJson<{ scope: "mine" | "all"; overview: PortalUsageOverview }>(
      `/api/v1/portal/overview?scope=${scope}`,
      { token }
    );
  },

  listKeys(token: string, scope: "mine" | "all" = "mine") {
    return requestJson<{ keys: ApiKeyItem[] }>(`/api/v1/portal/keys?scope=${scope}`, { token });
  },

  createKey(
    token: string,
    body: {
      name: string;
      key_type: ApiKeyType;
      scopes?: ApiKeyScope[];
      rate_limit_per_min?: number;
      daily_job_quota?: number;
      expires_at?: string | null;
    }
  ) {
    return requestJson<{ key: ApiKeyItem; raw_key: string }>("/api/v1/portal/keys", {
      method: "POST",
      token,
      body,
    });
  },

  updateKey(
    token: string,
    id: string,
    body: {
      name?: string;
      is_active?: boolean;
      rate_limit_per_min?: number;
      daily_job_quota?: number;
    }
  ) {
    return requestJson<{ key: ApiKeyItem }>(`/api/v1/portal/keys/${id}`, {
      method: "PATCH",
      token,
      body,
    });
  },

  rotateKey(token: string, id: string) {
    return requestJson<{ key: ApiKeyItem; raw_key: string }>(`/api/v1/portal/keys/${id}/rotate`, {
      method: "POST",
      token,
    });
  },

  revokeKey(token: string, id: string) {
    return requestJson<{ key: ApiKeyItem }>(`/api/v1/portal/keys/${id}`, {
      method: "DELETE",
      token,
    });
  },

  listJobs(
    token: string,
    params: {
      scope?: "mine" | "all";
      status?: string;
      q?: string;
      page?: number;
      limit?: number;
    } = {}
  ) {
    const qs = new URLSearchParams();
    if (params.scope) qs.set("scope", params.scope);
    if (params.status && params.status !== "all") qs.set("status", params.status);
    if (params.q?.trim()) qs.set("q", params.q.trim());
    if (params.page && params.page > 0) qs.set("page", String(params.page));
    if (params.limit && params.limit > 0) qs.set("limit", String(params.limit));
    return requestJson<{ jobs: PortalJobItem[]; pagination?: PortalJobsPagination }>(
      `/api/v1/portal/jobs?${qs.toString()}`,
      { token }
    );
  },

  getJobDetail(token: string, jobId: string) {
    return requestJson<{ job: PortalJobItem; progress: JobProgress | null }>(
      `/api/v1/portal/jobs/${encodeURIComponent(jobId)}`,
      { token, apiKey: jobKeys.get(jobId) }
    );
  },

  /** The log so far as plain JSON, for an instant first view and when SSE is unavailable. */
  getJobLogs(
    token: string,
    jobId: string,
    afterSeq = 0
  ) {
    const suffix = afterSeq > 0 ? `?after_seq=${afterSeq}` : "";
    return requestJson<{
      job_id: string;
      status: string;
      logs: JobLogEntry[];
      last_seq: number;
    }>(`/api/v1/portal/jobs/${encodeURIComponent(jobId)}/logs${suffix}`, {
      token,
      apiKey: jobKeys.get(jobId),
    });
  },

  /**
   * Streams real-time + historical job logs via SSE using Authorization Bearer header
   * (never exposes JWT in query string). Returns an abort/unsubscribe function.
   */
  streamJobLogs(
    token: string,
    jobId: string,
    callbacks: {
      onOpen?: () => void;
      onLog: (entry: JobLogEntry) => void;
      onEnd?: (status: string) => void;
      onError?: (message: string) => void;
    }
  ): () => void {
    const controller = new AbortController();

    void (async () => {
      let receivedEnd = false;
      const apiKey = jobKeys.get(jobId);
      try {
        const resp = await fetch(
          `${API_BASE_URL}/api/v1/portal/jobs/${encodeURIComponent(jobId)}/logs/stream`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "text/event-stream",
              ...(apiKey ? { "X-API-Key": apiKey } : {}),
            },
            signal: controller.signal,
          }
        );

        if (!resp.ok || !resp.body) {
          const payload = await resp.json().catch(() => ({}));
          const msg =
            (payload as { error?: { message?: string } }).error?.message ??
            `Log stream failed with status ${resp.status}`;
          callbacks.onError?.(msg);
          return;
        }

        callbacks.onOpen?.();
        await readEventStream(resp.body, (eventType, data) => {
          if (eventType === "log") {
            callbacks.onLog(data as JobLogEntry);
          } else if (eventType === "end") {
            receivedEnd = true;
            callbacks.onEnd?.(String((data as { status?: string }).status ?? "done"));
          }
        });

        if (!receivedEnd && !controller.signal.aborted) {
          callbacks.onError?.("Log stream disconnected");
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        callbacks.onError?.(err instanceof Error ? err.message : "Log stream disconnected");
      }
    })();

    return () => controller.abort();
  },

  /**
   * Job changes as they happen: every job for an admin, one's own for anyone else.
   * Returns a function that stops listening; onClose is not called after that.
   */
  streamJobEvents(
    token: string,
    callbacks: {
      onOpen: () => void;
      /** Any bytes at all, including the server's heartbeat. */
      onActivity: () => void;
      onEvent: (event: JobEvent) => void;
      onClose: (err?: unknown) => void;
    }
  ): () => void {
    const controller = new AbortController();
    void (async () => {
      let failure: unknown;
      try {
        const resp = await fetch(`${API_BASE_URL}/api/v1/portal/events`, {
          headers: { Authorization: `Bearer ${token}`, Accept: "text/event-stream" },
          signal: controller.signal,
        });
        if (!resp.ok || !resp.body) {
          throw new ApiClientError(resp.status, "EVENT_STREAM_FAILED", "Event stream failed");
        }
        callbacks.onOpen();
        await readEventStream(
          resp.body,
          (eventType, data) => {
            if (eventType === "job") callbacks.onEvent(data as JobEvent);
          },
          callbacks.onActivity
        );
      } catch (err) {
        failure = err;
      }
      if (!controller.signal.aborted) callbacks.onClose(failure);
    })();
    return () => controller.abort();
  },

  listUsers(token: string) {
    return requestJson<{ users: PortalProfile[] }>("/api/v1/portal/admin/users", { token });
  },

  updateUser(token: string, userId: string, body: { role?: PortalUserRole; is_active?: boolean }) {
    return requestJson<{ user: PortalProfile }>(`/api/v1/portal/admin/users/${userId}`, {
      method: "PATCH",
      token,
      body,
    });
  },

  listAuditLogs(token: string, limit: number = 60) {
    return requestJson<{ logs: PortalAuditLog[] }>(
      `/api/v1/portal/admin/audit-logs?limit=${limit}`,
      { token }
    );
  },

  /** Starts a job with the typed key, or with the user's Default key when it is empty. */
  async runPlayground(
    token: string,
    body: {
      repo_url: string;
      branch: string;
      commit_sha: string | null;
      changed_files: string[];
      granularity: "node" | "module";
    },
    typedKey = ""
  ) {
    const apiKey = typedKey.trim();
    // A header cannot carry other characters: fetch would fail as if the API were down.
    if (/[^\x21-\x7e]/.test(apiKey)) {
      throw new ApiClientError(401, "INVALID_API_KEY", "This API key is invalid");
    }
    const created = await requestJson<{ job_id: string; status: string; deduplicated?: boolean }>(
      "/api/v1/portal/playground/analyze",
      { method: "POST", token, apiKey, body }
    );
    if (apiKey) jobKeys.set(created.job_id, apiKey);
    return created;
  },
};
