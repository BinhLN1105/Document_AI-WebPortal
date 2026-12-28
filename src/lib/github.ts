export interface ParsedGithubRepo {
  owner: string;
  repo: string;
  normalizedUrl: string;
}

export interface GithubRepoMetadata {
  owner: string;
  repo: string;
  defaultBranch: string;
  branches: string[];
  language: string | null;
  description: string | null;
}

export interface GithubCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  author: string;
  date: string;
}

export interface GithubCommitFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
}

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_REPO_PATH_RE = /^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/;

const SOURCE_CODE_EXT_RE = /\.(?:ts|tsx|js|jsx|mjs|cjs|py|java|cs|go|rs|php|rb|kt|c|cc|cpp|h|hpp)$/i;
const IGNORED_PATH_SEGMENT_RE =
  /(?:^|\/)(?:node_modules|dist|build|coverage|docs?|datasets?|fixtures?|__mocks__|__tests__|tests?|experiments?|benchmarks?)(?:\/|$)/i;

const repoCache = new Map<string, GithubRepoMetadata>();
const commitsCache = new Map<string, GithubCommitSummary[]>();
const commitFilesCache = new Map<string, GithubCommitFile[]>();

export function parseGithubRepoUrl(rawUrl: string): ParsedGithubRepo | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.includes("..")) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") return null;
  const match = GITHUB_REPO_PATH_RE.exec(parsed.pathname);
  if (!match?.[1] || !match?.[2]) return null;
  const owner = match[1];
  const repo = match[2];
  return {
    owner,
    repo,
    normalizedUrl: `https://github.com/${owner}/${repo}`,
  };
}

export function isLikelySourceCodeFile(filePath: string): boolean {
  const normalized = filePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!SOURCE_CODE_EXT_RE.test(normalized)) return false;
  if (IGNORED_PATH_SEGMENT_RE.test(normalized)) return false;
  if (/\.(?:test|spec|d|min|config)\.[^.]+$/i.test(normalized)) return false;
  return true;
}

async function githubFetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
    },
    signal,
  });

  if (res.status === 403 || res.status === 429) {
    throw new Error("GITHUB_RATE_LIMIT");
  }
  if (res.status === 404 || res.status === 422) {
    throw new Error("GITHUB_NOT_FOUND");
  }
  if (!res.ok) {
    throw new Error(`GITHUB_HTTP_${res.status}`);
  }
  return (await res.json()) as T;
}

export async function fetchGithubRepoMeta(
  owner: string,
  repo: string,
  options: { force?: boolean; signal?: AbortSignal } = {}
): Promise<GithubRepoMetadata> {
  const key = `${owner}/${repo}`.toLowerCase();
  if (!options.force && repoCache.has(key)) {
    return repoCache.get(key)!;
  }

  const [repoInfo, rawBranches] = await Promise.all([
    githubFetchJson<{
      default_branch?: string;
      language?: string | null;
      description?: string | null;
    }>(`${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, options.signal),
    githubFetchJson<Array<{ name?: string }>>(
      `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`,
      options.signal
    ),
  ]);

  const defaultBranch = repoInfo.default_branch?.trim() || "main";
  const branchNames = rawBranches
    .map((b) => b.name?.trim() ?? "")
    .filter(Boolean);

  // Put default branch first, then sort the rest alphabetically
  const uniqueBranches = Array.from(new Set([defaultBranch, ...branchNames])).sort((a, b) => {
    if (a === defaultBranch) return -1;
    if (b === defaultBranch) return 1;
    return a.localeCompare(b);
  });

  const meta: GithubRepoMetadata = {
    owner,
    repo,
    defaultBranch,
    branches: uniqueBranches,
    language: repoInfo.language ?? null,
    description: repoInfo.description ?? null,
  };
  repoCache.set(key, meta);
  return meta;
}

export async function fetchGithubBranchCommits(
  owner: string,
  repo: string,
  branch: string,
  options: { force?: boolean; signal?: AbortSignal } = {}
): Promise<GithubCommitSummary[]> {
  const trimmedBranch = branch.trim();
  if (!trimmedBranch) return [];
  const key = `${owner}/${repo}@${trimmedBranch}`.toLowerCase();
  if (!options.force && commitsCache.has(key)) {
    return commitsCache.get(key)!;
  }

  const rawCommits = await githubFetchJson<
    Array<{
      sha?: string;
      commit?: {
        message?: string;
        author?: { name?: string; date?: string };
      };
      author?: { login?: string };
    }>
  >(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(trimmedBranch)}&per_page=25`,
    options.signal
  );

  const commits: GithubCommitSummary[] = rawCommits
    .filter((c) => typeof c.sha === "string" && c.sha.length >= 7)
    .map((c) => {
      const sha = c.sha!;
      const firstLine = (c.commit?.message ?? "").split(/\r?\n/)[0]?.trim() || "(no message)";
      return {
        sha,
        shortSha: sha.slice(0, 7),
        message: firstLine,
        author: c.author?.login ?? c.commit?.author?.name ?? "unknown",
        date: c.commit?.author?.date ?? "",
      };
    });

  commitsCache.set(key, commits);
  return commits;
}

export async function fetchGithubCommitFiles(
  owner: string,
  repo: string,
  sha: string,
  options: { force?: boolean; signal?: AbortSignal } = {}
): Promise<GithubCommitFile[]> {
  const trimmedSha = sha.trim();
  if (!/^[0-9a-fA-F]{6,40}$/.test(trimmedSha)) return [];
  const key = `${owner}/${repo}#${trimmedSha}`.toLowerCase();
  if (!options.force && commitFilesCache.has(key)) {
    return commitFilesCache.get(key)!;
  }

  const detail = await githubFetchJson<{
    files?: Array<{
      filename?: string;
      status?: string;
      additions?: number;
      deletions?: number;
    }>;
  }>(
    `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(trimmedSha)}`,
    options.signal
  );

  const files: GithubCommitFile[] = (detail.files ?? [])
    .filter((f) => typeof f.filename === "string" && f.filename.trim().length > 0)
    .map((f) => ({
      filename: f.filename!.trim().replace(/\\/g, "/"),
      status: f.status ?? "modified",
      additions: f.additions ?? 0,
      deletions: f.deletions ?? 0,
    }));

  commitFilesCache.set(key, files);
  return files;
}
