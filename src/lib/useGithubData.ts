import { useEffect, useRef, useState } from "react";

export type GithubError = "GITHUB_RATE_LIMIT" | "GITHUB_NOT_FOUND" | "GITHUB_UNREACHABLE";

interface LoadOptions {
  force: boolean;
  signal: AbortSignal;
}

const DEBOUNCE_MS = 400;
const TIMEOUT_MS = 10_000;

function toGithubError(err: unknown): GithubError {
  const code = err instanceof Error ? err.message : "";
  return code === "GITHUB_RATE_LIMIT" || code === "GITHUB_NOT_FOUND" ? code : "GITHUB_UNREACHABLE";
}

/**
 * Loads one thing from GitHub for `key`; a null key loads nothing. Raising
 * `refreshCount` skips the cache. Data for an earlier key is never returned.
 */
export function useGithubData<T>(
  key: string | null,
  refreshCount: number,
  load: (options: LoadOptions) => Promise<T>
): { data: T | null; loading: boolean; error: GithubError | null } {
  const [result, setResult] = useState<{
    key: string;
    refreshCount: number;
    data: T | null;
    error: GithubError | null;
  } | null>(null);
  const loadRef = useRef(load);
  loadRef.current = load;
  const lastRefreshRef = useRef(refreshCount);

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    let disposed = false;
    let timeout: ReturnType<typeof setTimeout> | undefined;

    const debounce = setTimeout(async () => {
      const force = refreshCount !== lastRefreshRef.current;
      lastRefreshRef.current = refreshCount;
      timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        const data = await loadRef.current({ force, signal: controller.signal });
        if (!disposed) setResult({ key, refreshCount, data, error: null });
      } catch (err) {
        if (!disposed) setResult({ key, refreshCount, data: null, error: toGithubError(err) });
      } finally {
        clearTimeout(timeout);
      }
    }, DEBOUNCE_MS);

    return () => {
      disposed = true;
      clearTimeout(debounce);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [key, refreshCount]);

  const current = key !== null && result?.key === key ? result : null;
  const loading = key !== null && current?.refreshCount !== refreshCount;
  return { data: current?.data ?? null, loading, error: loading ? null : (current?.error ?? null) };
}
