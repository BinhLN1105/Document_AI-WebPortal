import { useEffect, useRef, useSyncExternalStore } from "react";
import { announceJobsChanged, ApiClientError, JOBS_CHANGED_EVENT, portalApi } from "@/lib/api";
import type { JobEvent } from "@/types";

/** Fired on window with a JobEvent each time the server reports on a job. */
const JOB_EVENT = "codedoc:job";

const FIRST_RETRY_MS = 1_000;
const MAX_RETRY_MS = 30_000;
/** The server sends something at least every 15 s, so a longer silence means a dead connection. */
const SILENCE_LIMIT_MS = 40_000;

/** Several jobs can change at once; one reload covers them all. */
const RELOAD_DELAY_MS = 250;
/** Safety net while the live connection is up, and the normal pace when nothing is running. */
const SLOW_POLL_MS = 30_000;
/** Without the live connection, a running job is asked about this often. */
const FAST_POLL_MS = 4_000;

let live = false;
const liveListeners = new Set<() => void>();

function setLive(next: boolean) {
  if (live === next) return;
  live = next;
  for (const listener of liveListeners) listener();
}

/** True while the server is pushing job changes to this tab. */
export function useLive(): boolean {
  return useSyncExternalStore(
    (listener) => {
      liveListeners.add(listener);
      return () => liveListeners.delete(listener);
    },
    () => live
  );
}

/**
 * Keeps one connection to the server's job events while the tab is visible. Hidden tabs let go
 * of it, because a browser allows only a few connections per server across all its tabs.
 */
export function useLiveConnection(token: string) {
  useEffect(() => {
    let stop: (() => void) | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let silence: ReturnType<typeof setTimeout> | undefined;
    let retryMs = FIRST_RETRY_MS;
    let connectedBefore = false;

    function disconnect() {
      clearTimeout(timer);
      clearTimeout(silence);
      stop?.();
      stop = null;
      setLive(false);
    }

    function retry() {
      disconnect();
      if (document.hidden) return;
      timer = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
    }

    function heard() {
      clearTimeout(silence);
      silence = setTimeout(retry, SILENCE_LIMIT_MS);
    }

    function connect() {
      disconnect();
      if (document.hidden) return;
      heard();
      stop = portalApi.streamJobEvents(token, {
        onOpen: () => {
          retryMs = FIRST_RETRY_MS;
          setLive(true);
          // Changes made while disconnected were missed, so everything on screen reloads once.
          if (connectedBefore) announceJobsChanged();
          connectedBefore = true;
        },
        onActivity: heard,
        onEvent: (event) => {
          window.dispatchEvent(new CustomEvent<JobEvent>(JOB_EVENT, { detail: event }));
          // Progress alone changes no list or count.
          if (!event.progress) announceJobsChanged();
        },
        onClose: (err) => {
          // Refused, or an API without this stream: asking often will not help.
          if (err instanceof ApiClientError && err.status < 500) retryMs = MAX_RETRY_MS;
          retry();
        },
      });
    }

    function onVisibility() {
      if (document.hidden) disconnect();
      else if (!stop) connect();
    }

    connect();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("online", connect);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("online", connect);
      disconnect();
    };
  }, [token]);
}

/** Calls `onEvent` for every job event. The latest function is used, so it need not be stable. */
export function useJobEvents(onEvent: (event: JobEvent) => void) {
  const handler = useRef(onEvent);
  useEffect(() => {
    handler.current = onEvent;
  });
  useEffect(() => {
    const listener = (e: Event) => handler.current((e as CustomEvent<JobEvent>).detail);
    window.addEventListener(JOB_EVENT, listener);
    return () => window.removeEventListener(JOB_EVENT, listener);
  }, []);
}

/** Reloads job data when a job starts or ends, and on a timer in case an event is missed. */
export function useJobsRefresh(reload: () => void, hasRunning: boolean) {
  const connected = useLive();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = () => {
      clearTimeout(timer);
      timer = setTimeout(reload, RELOAD_DELAY_MS);
    };
    window.addEventListener(JOBS_CHANGED_EVENT, onChange);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(JOBS_CHANGED_EVENT, onChange);
    };
  }, [reload]);

  useEffect(() => {
    const timer = setInterval(
      () => {
        if (!document.hidden) reload();
      },
      hasRunning && !connected ? FAST_POLL_MS : SLOW_POLL_MS
    );
    return () => clearInterval(timer);
  }, [reload, hasRunning, connected]);
}
