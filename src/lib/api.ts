import type {
  ApiKeyItem,
  ApiKeyScope,
  ApiKeyType,
  JobLogEntry,
  JobProgress,
  PortalAuditLog,
  PortalJobItem,
  PortalJobsPagination,
  PortalProfile,
  PortalUsageOverview,
  PortalUserRole,
} from "../types";

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "http://localhost:3000"
).replace(/\/+$/, "");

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
      { token }
    );
  },

  getJobLogs(
    token: string,
    jobId: string,
    options?: {
      afterSeq?: number;
      apiKey?: string;
    }
  ) {
    const qs = new URLSearchParams();
    if (options?.afterSeq && options.afterSeq > 0) {
      qs.set("after_seq", String(options.afterSeq));
    }
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<{
      job_id: string;
      status: string;
      logs: JobLogEntry[];
      last_seq: number;
    }>(`/api/v1/portal/jobs/${encodeURIComponent(jobId)}/logs${suffix}`, {
      token,
      ...(options?.apiKey?.trim() ? { apiKey: options.apiKey.trim() } : {}),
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
    },
    options?: {
      apiKey?: string;
    }
  ): () => void {
    const controller = new AbortController();
    const trimmedApiKey = options?.apiKey?.trim();

    void (async () => {
      let receivedEnd = false;
      try {
        const resp = await fetch(
          `${API_BASE_URL}/api/v1/portal/jobs/${encodeURIComponent(jobId)}/logs/stream`,
          {
            method: "GET",
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "text/event-stream",
              ...(trimmedApiKey ? { "X-API-Key": trimmedApiKey } : {}),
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
        const reader = resp.body.getReader();
        const decoder = new TextDecoder("utf-8");
        let buffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() ?? "";

          for (const frame of frames) {
            if (!frame.trim() || frame.startsWith(":")) continue;
            let eventType = "message";
            const dataLines: string[] = [];
            for (const line of frame.split(/\r?\n/)) {
              if (line.startsWith("event:")) {
                eventType = line.slice(6).trim();
              } else if (line.startsWith("data:")) {
                dataLines.push(line.slice(5).trim());
              }
            }
            if (dataLines.length === 0) continue;
            const rawData = dataLines.join("\n");
            try {
              const parsed = JSON.parse(rawData) as Record<string, unknown>;
              if (eventType === "log") {
                callbacks.onLog(parsed as unknown as JobLogEntry);
              } else if (eventType === "end") {
                receivedEnd = true;
                callbacks.onEnd?.(String(parsed.status ?? "done"));
              }
            } catch {
              // ignore non-JSON SSE frames
            }
          }
        }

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

  // Direct Docs API calls for Playground testing with a real X-API-Key
  triggerAnalyze(
    apiKey: string,
    body: {
      repo_url: string;
      branch: string;
      commit_sha: string | null;
      changed_files: string[];
      granularity: "node" | "module";
    }
  ) {
    return requestJson<{ job_id: string; status: string; deduplicated?: boolean }>(
      "/api/v1/docs/analyze",
      { method: "POST", apiKey, body }
    );
  },

  pollJobStatus(apiKey: string, jobId: string) {
    return requestJson<{
      job_id: string;
      status: "processing" | "done" | "failed";
      progress?: JobProgress;
      commit_sha?: string;
      code_map?: unknown[];
      documents?: unknown[];
      error?: { code: string; message: string };
    }>(`/api/v1/docs/jobs/${encodeURIComponent(jobId)}`, { apiKey });
  },
};
