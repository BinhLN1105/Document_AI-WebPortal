import type { Session } from "@supabase/supabase-js";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Layout, type PortalTab } from "./components/Layout";
import { ApiClientError, portalApi } from "./lib/api";
import { useLanguage } from "./lib/i18n";
import { supabase } from "./lib/supabase";
import { AdminPage } from "./pages/AdminPage";
import { ApiKeysPage } from "./pages/ApiKeysPage";
import { AuthPage } from "./pages/AuthPage";
import { JobsPage } from "./pages/JobsPage";
import { LandingPage } from "./pages/LandingPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PlaygroundPage } from "./pages/PlaygroundPage";
import type { PortalProfile } from "./types";

interface ToastState {
  id: number;
  message: string;
  type: "success" | "error";
}

const VALID_TABS = new Set<PortalTab>(["overview", "keys", "jobs", "playground", "admin"]);

type ParsedHashRoute =
  | { kind: "tab"; tab: PortalTab }
  | { kind: "auth"; mode: "signin" | "signup" }
  | { kind: "landing" };

function parseHashRoute(rawHash: string): ParsedHashRoute {
  const cleaned = rawHash.replace(/^#\/?/, "").trim().toLowerCase();
  if (VALID_TABS.has(cleaned as PortalTab)) {
    return { kind: "tab", tab: cleaned as PortalTab };
  }
  if (cleaned === "signin" || cleaned === "login") {
    return { kind: "auth", mode: "signin" };
  }
  if (cleaned === "signup" || cleaned === "register") {
    return { kind: "auth", mode: "signup" };
  }
  return { kind: "landing" };
}

function setUrlHash(nextHash: string, replace = false): void {
  if (typeof window === "undefined") return;
  const target = nextHash ? (nextHash.startsWith("#") ? nextHash : `#${nextHash}`) : "";
  if (window.location.hash === target) return;
  if (replace) {
    const base = `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, "", `${base}${target}`);
  } else if (target) {
    window.location.hash = target;
  } else {
    const base = `${window.location.pathname}${window.location.search}`;
    window.history.pushState(null, "", base);
  }
}

export default function App() {
  const { pick } = useLanguage();
  const initialRoute =
    typeof window !== "undefined" ? parseHashRoute(window.location.hash) : { kind: "landing" as const };

  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  const [publicView, setPublicView] = useState<"landing" | "auth">(
    initialRoute.kind === "auth" ? "auth" : "landing"
  );
  const [authInitialMode, setAuthInitialMode] = useState<"signin" | "signup">(
    initialRoute.kind === "auth" ? initialRoute.mode : "signin"
  );
  const [profile, setProfile] = useState<PortalProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [activeTab, setActiveTab] = useState<PortalTab>(
    initialRoute.kind === "tab" ? initialRoute.tab : "overview"
  );
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, type: "success" | "error" = "success") => {
    const id = Date.now();
    setToast({ id, message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4500);
  }, []);

  // Keep state synced with browser Back/Forward & direct hash edits
  useEffect(() => {
    function handleHashChange() {
      const parsed = parseHashRoute(window.location.hash);
      if (parsed.kind === "tab") {
        setActiveTab(parsed.tab);
      } else if (parsed.kind === "auth") {
        setAuthInitialMode(parsed.mode);
        setPublicView("auth");
      } else {
        setPublicView("landing");
      }
    }
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  const navigateToTab = useCallback((tab: PortalTab) => {
    setActiveTab(tab);
    setUrlHash(tab, false);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setProfileError(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const loadProfile = useCallback(
    async (accessToken: string) => {
      setLoadingProfile(true);
      setProfileError(null);
      try {
        const res = await portalApi.getMe(accessToken);
        setProfile(res.profile);
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401 && supabase) {
          await supabase.auth.signOut();
          return;
        }
        setProfileError(
          err instanceof Error
            ? err.message
            : pick(
                "Could not connect to Backend API (/api/v1/portal/me).",
                "Không thể kết nối tới Backend API (/api/v1/portal/me)."
              )
        );
      } finally {
        setLoadingProfile(false);
      }
    },
    [pick]
  );

  useEffect(() => {
    if (session?.access_token) {
      void loadProfile(session.access_token);
    }
  }, [session?.access_token, loadProfile]);

  // Normalize console hash once authenticated & profile is loaded
  useEffect(() => {
    if (!session || !profile) return;
    const parsed = parseHashRoute(window.location.hash);
    if (parsed.kind === "tab") {
      if (parsed.tab === "admin" && profile.role !== "admin") {
        setActiveTab("overview");
        setUrlHash("overview", true);
      } else {
        setActiveTab(parsed.tab);
      }
    } else {
      setActiveTab("overview");
      setUrlHash("overview", true);
    }
  }, [session, profile]);

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setActiveTab("overview");
    setPublicView("landing");
    setUrlHash("", true);
  }

  function openAuth(mode: "signin" | "signup") {
    setAuthInitialMode(mode);
    setPublicView("auth");
    setUrlHash(mode, false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <MotionConfig reducedMotion="user">
      {!authReady ? (
        <div className="flex min-h-screen items-center justify-center bg-[#0F1117] text-sm text-slate-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#3ECF8E]" />
          {pick("Initializing session...", "Đang khởi tạo phiên đăng nhập...")}
        </div>
      ) : !session ? (
        <AnimatePresence mode="wait">
          {publicView === "landing" ? (
            <motion.div
              key="landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <LandingPage onOpenAuth={openAuth} />
            </motion.div>
          ) : (
            <motion.div
              key={`auth-${authInitialMode}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              <AuthPage
                initialMode={authInitialMode}
                onModeChange={(next) => {
                  setAuthInitialMode(next);
                  setUrlHash(next, true);
                }}
                onBackToLanding={() => {
                  setPublicView("landing");
                  setUrlHash("", false);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      ) : loadingProfile && !profile ? (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm text-slate-600 dark:bg-[#0B0E14] dark:text-slate-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-emerald-600 dark:text-[#3ECF8E]" />
          {pick(
            "Loading account from Backend Portal API...",
            "Đang tải thông tin tài khoản từ Backend Portal API..."
          )}
        </div>
      ) : profileError || !profile ? (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] px-4 dark:bg-[#0B0E14]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-white/[0.1] dark:bg-[#161B26]">
            <AlertCircle className="mx-auto mb-3 h-10 w-10 text-rose-500" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {pick("Unable to reach Backend Portal", "Không thể kết nối Backend Portal")}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {profileError ??
                pick(
                  "Verify that the backend server is running and supabase/portal_schema.sql has been applied.",
                  "Kiểm tra lại Backend đã chạy và đã áp dụng supabase/portal_schema.sql chưa."
                )}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => void loadProfile(session.access_token)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {pick("Retry", "Thử lại")}
              </button>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                {pick("Sign out", "Đăng xuất")}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <Layout
            profile={profile}
            activeTab={activeTab}
            onSelectTab={navigateToTab}
            onSignOut={() => void handleSignOut()}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {activeTab === "overview" && (
                  <OverviewPage
                    token={session.access_token}
                    profile={profile}
                    onNavigateToJobs={() => navigateToTab("jobs")}
                    onNavigateToKeys={() => navigateToTab("keys")}
                  />
                )}
                {activeTab === "keys" && (
                  <ApiKeysPage
                    token={session.access_token}
                    profile={profile}
                    onNotify={showToast}
                  />
                )}
                {activeTab === "jobs" && (
                  <JobsPage
                    token={session.access_token}
                    profile={profile}
                    onNotify={showToast}
                  />
                )}
                {activeTab === "playground" && (
                  <PlaygroundPage token={session.access_token} onNotify={showToast} />
                )}
                {activeTab === "admin" && profile.role === "admin" && (
                  <AdminPage
                    token={session.access_token}
                    profile={profile}
                    onNotify={showToast}
                  />
                )}
              </motion.div>
            </AnimatePresence>
          </Layout>

          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.96 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm shadow-lg dark:border-white/[0.12] dark:bg-[#161B26]"
              >
                {toast.type === "error" ? (
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 dark:text-[#3ECF8E]" />
                )}
                <span className="text-slate-800 dark:text-slate-100">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => setToast(null)}
                  aria-label={pick("Dismiss notification", "Đóng thông báo")}
                  className="ml-1 cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </MotionConfig>
  );
}
