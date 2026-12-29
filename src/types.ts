export type PortalUserRole = "admin" | "developer" | "viewer";
export type ApiKeyType = "service" | "sandbox" | "readonly";
export type ApiKeyScope = "docs:analyze" | "docs:read";
export type JobStatus = "processing" | "done" | "failed";

export interface PortalProfile {
  user_id: string;
  email: string;
  full_name: string;
  role: PortalUserRole;
  is_active: boolean;
  active_keys_count?: number;
  created_at: string;
  updated_at: string;
}

export interface ApiKeyItem {
  id: string;
  owner_user_id: string;
  /** Only in the list of everyone's keys; null when the account no longer exists. */
  owner_email?: string | null;
  name: string;
  key_prefix: string;
  key_type: ApiKeyType;
  scopes: ApiKeyScope[];
  rate_limit_per_min: number;
  daily_job_quota: number;
  is_active: boolean;
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobProgress {
  percent: number;
  stage: string;
  message: string;
  completed_steps: number;
  total_steps: number;
  elapsed_seconds: number;
}

/** What the server pushes when a job starts, moves forward (with progress), or ends. */
export interface JobEvent {
  job_id: string;
  status: JobStatus;
  progress: JobProgress | null;
}

export type JobLogLevel = "INFO" | "WARN" | "ERROR";

export interface JobLogEntry {
  seq: number;
  ts: string;
  level: JobLogLevel;
  message: string;
  meta?: Record<string, unknown>;
}

export interface DocItem {
  doc_id: string;
  title: string;
  path: string;
  specs?: Array<{ key: string; value: string }>;
  markdown: string;
  mermaid_diagram: string | null;
  source_node_ids: string[];
}

export interface CodeMapNode {
  node_id: string;
  name: string;
  file_path: string;
  start_line?: number;
  end_line?: number;
  calls?: string[];
}

export interface PortalJobItem {
  job_id: string;
  repo_url: string;
  branch: string;
  commit_sha: string | null;
  changed_files: string[];
  status: JobStatus;
  metadata: Record<string, unknown>;
  error: { code: string; message: string } | null;
  progress?: JobProgress | null;
  documents?: DocItem[] | null;
  code_map?: CodeMapNode[] | null;
  created_at: string;
  updated_at: string;
}

export interface PortalJobsPagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
  has_prev: boolean;
  has_next: boolean;
}

export interface PortalUsageOverview {
  total_jobs: number;
  done_jobs: number;
  failed_jobs: number;
  processing_jobs: number;
  total_tokens: number;
  avg_hallucination_rate: number;
  avg_mermaid_valid_rate: number;
  active_api_keys: number;
  daily_jobs_today: number;
  daily_trend: Array<{
    date: string;
    total: number;
    done: number;
    failed: number;
    tokens: number;
  }>;
}

export interface PortalAuditLog {
  id: number;
  actor_user_id: string | null;
  actor_email: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
}
