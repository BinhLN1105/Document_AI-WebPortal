import type { Session } from "@supabase/supabase-js";
import { RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useLocation, useNavigate, useNavigationType } from "react-router";
import { toast } from "sonner";
import { Layout, type PortalTab } from "@/components/Layout";
import { Button, Loading, Notice, Panel } from "@/components/portal-kit";
import { Toaster } from "@/components/ui/sonner";
import { ApiClientError, portalApi, forgetJobKeys } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/lib/supabase";
import { AdminPage } from "@/pages/AdminPage";
import { ApiKeysPage } from "@/pages/ApiKeysPage";
import { AuthPage } from "@/pages/AuthPage";
import { JobsPage } from "@/pages/JobsPage";
import { LandingPage } from "@/pages/LandingPage";
import { OverviewPage } from "@/pages/OverviewPage";
import { PlaygroundPage } from "@/pages/PlaygroundPage";
import type { PortalProfile } from "@/types";

const TABS: PortalTab[] = ["overview", "jobs", "keys", "playground", "admin"];

/** Links saved before the portal had real paths, such as /#overview. */
function legacyHashPath(hash: string): string | null {
  const name = hash.replace(/^#\/?/, "").toLowerCase();
  if (name === "login") return "/signin";
  if (name === "register") return "/signup";
  return [...TABS, "signin", "signup"].includes(name) ? `/${name}` : null;
}

export default function App() {
  const { pick } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const section = location.pathname.split("/")[1]?.toLowerCase() ?? "";
  const activeTab = TABS.find((tab) => tab === section) ?? "overview";

  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(!supabase);
  // Signing out on purpose goes home; an expired session goes to sign-in.
  const signedOutRef = useRef(false);
  const [profile, setProfile] = useState<PortalProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const showToast = useCallback((message: string, type: "success" | "error" = "success") => {
    toast[type](message);
  }, []);

  // A new page starts at the top. On public pages Back and Forward keep the browser's position;
  // signed in, the page scrolls inside <main>, whose position the browser does not remember.
  useEffect(() => {
    if (navigationType === "PUSH") window.scrollTo({ top: 0 });
    document.getElementById("main")?.scrollTo({ top: 0 });
    // Only a change of section counts as a new page, not opening a job.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);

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
        forgetJobKeys();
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
          describeError(err, pick, pick(
                "Could not connect to Backend API (/api/v1/portal/me).",
                "Không thể kết nối tới Backend API (/api/v1/portal/me)."
              ))
        );
      } finally {
        setLoadingProfile(false);
      }
    },
    [pick]
  );

  useEffect(() => {
    if (session?.access_token) {
      signedOutRef.current = false;
      void loadProfile(session.access_token);
    }
  }, [session?.access_token, loadProfile]);

  async function handleSignOut() {
    if (!supabase) return;
    signedOutRef.current = true;
    await supabase.auth.signOut();
    setProfile(null);
  }

  const legacyPath = location.pathname === "/" ? legacyHashPath(location.hash) : null;
  if (legacyPath) return <Navigate to={legacyPath} replace />;

  if (!authReady || (session && loadingProfile && !profile)) {
    return (
      <Loading className="min-h-dvh">
        {pick("Loading your account...", "Đang tải tài khoản...")}
      </Loading>
    );
  }

  if (!session) {
    const auth = (mode: "signin" | "signup") => (
      <AuthPage
        initialMode={mode}
        onModeChange={(next) => navigate(`/${next}`, { replace: true, state: location.state })}
        onBackToLanding={() => navigate("/")}
      />
    );
    return (
      <Routes>
        <Route index element={<LandingPage onOpenAuth={(mode) => navigate(`/${mode}`)} />} />
        <Route path="signin" element={auth("signin")} />
        <Route path="signup" element={auth("signup")} />
        <Route path="login" element={<Navigate to="/signin" replace />} />
        <Route path="register" element={<Navigate to="/signup" replace />} />
        {TABS.map((tab) => (
          <Route
            key={tab}
            path={`${tab}/*`}
            element={
              signedOutRef.current ? (
                <Navigate to="/" replace />
              ) : (
                <Navigate to="/signin" replace state={{ from: location.pathname }} />
              )
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  if (!profile) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <Panel className="w-full max-w-md p-6">
          <h1 className="text-xl font-semibold tracking-tight">
            {pick("Could not load your account", "Không tải được tài khoản")}
          </h1>
          <div className="mt-4">
            <Notice tone="bad">
              {profileError ??
                pick(
                  "Check that the backend is running and the database has been set up.",
                  "Hãy kiểm tra backend đang chạy và cơ sở dữ liệu đã được khởi tạo."
                )}
            </Notice>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              variant="primary"
              icon={RefreshCw}
              onClick={() => void loadProfile(session.access_token)}
            >
              {pick("Try again", "Thử lại")}
            </Button>
            <Button onClick={() => void handleSignOut()}>{pick("Sign out", "Đăng xuất")}</Button>
          </div>
        </Panel>
      </main>
    );
  }

  const token = session.access_token;
  const openJob = (jobId: string) => navigate(`/jobs/${encodeURIComponent(jobId)}`);
  // Set when a signed-out visitor opened a console link and had to sign in first.
  const from: unknown = location.state?.from;
  const home = typeof from === "string" && from.startsWith("/") ? from : "/overview";

  return (
    <>
      <Layout token={token} profile={profile} activeTab={activeTab} onSignOut={() => void handleSignOut()}>
        {/* The explicit location keeps the leaving page on its own route while it fades out. */}
        <Routes location={location}>
          <Route
            path="overview"
            element={
              <OverviewPage
                token={token}
                profile={profile}
                onOpenJob={openJob}
                onNavigateToJobs={() => navigate("/jobs")}
                onNavigateToKeys={() => navigate("/keys")}
                onNavigateToPlayground={() => navigate("/playground")}
              />
            }
          />
          <Route
            path="jobs/:jobId?"
            element={<JobsPage token={token} profile={profile} onNotify={showToast} />}
          />
          <Route
            path="keys"
            element={<ApiKeysPage token={token} profile={profile} onNotify={showToast} />}
          />
          <Route
            path="playground"
            element={
              <PlaygroundPage
                token={token}
                userId={profile.user_id}
                canRun={profile.role !== "viewer"}
                onNotify={showToast}
                onOpenJob={openJob}
              />
            }
          />
          {profile.role === "admin" && (
            <Route
              path="admin"
              element={<AdminPage token={token} profile={profile} onNotify={showToast} />}
            />
          )}
          <Route path="*" element={<Navigate to={home} replace />} />
        </Routes>
      </Layout>

      <Toaster />
    </>
  );
}
