import {
  Activity,
  ChevronRight,
  Eye,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { API_BASE_URL } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import { getRoleTheme } from "../lib/roleTheme";
import type { PortalProfile } from "../types";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ThemeToggle } from "./ThemeToggle";

export type PortalTab = "overview" | "keys" | "jobs" | "playground" | "admin";

interface LayoutProps {
  profile: PortalProfile;
  activeTab: PortalTab;
  onSelectTab: (tab: PortalTab) => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function Layout({
  profile,
  activeTab,
  onSelectTab,
  onSignOut,
  children,
}: LayoutProps) {
  const { lang, pick } = useLanguage();
  const [mobileOpen, setMobileOpen] = useState(false);
  const theme = getRoleTheme(profile.role, lang);

  const RoleIcon =
    profile.role === "admin" ? ShieldCheck : profile.role === "developer" ? Terminal : Eye;

  const tabTitles: Record<PortalTab, string> = {
    overview: pick("Overview", "Tổng quan"),
    keys: pick("API Keys", "Quản lý API Keys"),
    jobs: pick("Job History", "Lịch sử Jobs"),
    playground: "API Playground",
    admin: pick("Access & Audit", "Quản trị & Audit"),
  };

  const navItems: Array<{
    id: PortalTab;
    label: string;
    icon: typeof LayoutDashboard;
    visible: boolean;
    locked?: boolean;
  }> = [
    { id: "overview", label: pick("Overview", "Tổng quan"), icon: LayoutDashboard, visible: true },
    {
      id: "keys",
      label: "API Keys",
      icon: KeyRound,
      visible: true,
      locked: profile.role === "viewer",
    },
    { id: "jobs", label: pick("Job History", "Lịch sử Jobs"), icon: Activity, visible: true },
    { id: "playground", label: "API Playground", icon: Terminal, visible: true },
    {
      id: "admin",
      label: pick("Access & Audit", "Quản trị & Audit"),
      icon: ShieldCheck,
      visible: profile.role === "admin",
    },
  ];

  const handleSelect = (tab: PortalTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="relative flex h-full flex-col overflow-hidden bg-white text-slate-900 dark:bg-[#11151E] dark:text-slate-100">
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${theme.sidebarAccentGlow}`}
        aria-hidden="true"
      />

      <div className="relative flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-white/[0.08]">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            handleSelect("overview");
          }}
          className="flex items-center gap-2.5"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-900 text-white shadow-2xs dark:border-white/[0.14] dark:bg-[#161B26]">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M9 7L4 12L9 17"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M15 7L20 12L15 17"
                stroke="#3ECF8E"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
              CodeDoc
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{theme.workspaceName}</div>
          </div>
        </a>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 lg:hidden dark:hover:bg-white/[0.08] dark:hover:text-white"
          aria-label={pick("Close menu", "Đóng menu")}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Role Summary Strip */}
      <div className="relative border-b border-slate-200/70 px-5 py-3.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
          <RoleIcon className={`h-3.5 w-3.5 shrink-0 ${theme.sidebarIconColor}`} />
          <span>{theme.label}</span>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {profile.role === "admin"
            ? pick(
                "Full governance for users, quotas, and service keys.",
                "Toàn quyền quản trị tài khoản, hạn mức và service key."
              )
            : profile.role === "developer"
              ? pick(
                  "Manage sandbox keys and test endpoints live.",
                  "Quản lý sandbox key và kiểm thử trực tiếp trên Playground."
                )
              : pick(
                  "Read-only access. Request an upgrade to create keys.",
                  "Chế độ chỉ xem. Chờ Admin duyệt nâng quyền để tạo key."
                )}
        </p>
      </div>

      <nav className="relative flex-1 space-y-1 px-3 py-4" aria-label="Console navigation">
        {navItems
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.id);
                }}
                aria-current={active ? "page" : undefined}
                className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors duration-150 ${
                  active
                    ? theme.sidebarActiveNav
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.locked && (
                  <Lock
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? "opacity-80" : "text-amber-500/80 dark:text-amber-400/80"
                    }`}
                  />
                )}
              </a>
            );
          })}
      </nav>

      <div className="relative space-y-3 border-t border-slate-200/80 p-4 dark:border-white/[0.08]">
        <div className="rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-xs dark:border-white/[0.06] dark:bg-white/[0.03]">
          <div className="font-medium text-slate-600 dark:text-slate-300">
            {pick("API endpoint", "Địa chỉ API")}
          </div>
          <div
            className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400"
            title={API_BASE_URL}
          >
            {API_BASE_URL}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900 dark:text-white">
              {profile.full_name || profile.email}
            </div>
            <div className="truncate text-xs text-slate-500 dark:text-slate-400">
              {profile.email}
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title={pick("Sign out", "Đăng xuất")}
            aria-label={pick("Sign out", "Đăng xuất")}
            className="cursor-pointer rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] text-slate-900 dark:bg-[#0B0E14] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200/90 lg:fixed lg:inset-y-0 lg:block dark:border-white/[0.08]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-50 w-64 max-w-[85vw] border-r border-slate-200 dark:border-white/[0.08]">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Role Accent Hairline */}
        <div className={`h-[3px] w-full ${theme.topStripe}`} />

        {/* Sticky Topbar */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/92 px-4 backdrop-blur-md sm:px-6 lg:px-8 dark:border-white/[0.08] dark:bg-[#11151E]/90">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="cursor-pointer rounded-lg p-1.5 text-slate-600 transition-colors hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-white/[0.08]"
              aria-label={pick("Open menu", "Mở menu")}
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
              <span className="hidden font-medium text-slate-400 sm:inline dark:text-slate-500">
                Console
              </span>
              <ChevronRight className="hidden h-3.5 w-3.5 text-slate-300 sm:inline dark:text-slate-600" />
              <span className="truncate font-semibold text-slate-900 dark:text-white">
                {tabTitles[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LanguageSwitcher variant="auto" />

            <div
              className={`hidden items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold sm:inline-flex ${theme.topbarPill}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${theme.topbarDot}`} />
              <span>{theme.label}</span>
            </div>

            {profile.role === "admin" && activeTab !== "admin" && (
              <a
                href="#admin"
                onClick={(e) => {
                  e.preventDefault();
                  onSelectTab("admin");
                }}
                className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition-colors hover:bg-indigo-100 md:inline-flex dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200 dark:hover:bg-indigo-500/25"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {pick("Manage users", "Duyệt User")}
              </a>
            )}
            {profile.role === "developer" && activeTab !== "playground" && (
              <a
                href="#playground"
                onClick={(e) => {
                  e.preventDefault();
                  onSelectTab("playground");
                }}
                className="hidden cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 md:inline-flex dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200 dark:hover:bg-emerald-500/25"
              >
                <Terminal className="h-3.5 w-3.5" />
                {pick("Open Playground", "Mở Playground")}
              </a>
            )}
          </div>
        </header>

        {/* Viewer Role Notice */}
        {profile.role === "viewer" && (
          <div className={`border-b px-4 py-2.5 sm:px-6 lg:px-8 ${theme.bannerWrap}`}>
            <div
              className={`mx-auto flex max-w-7xl items-center gap-2 text-xs font-medium ${theme.bannerText}`}
            >
              <Eye className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>
                {pick(
                  "You are in Viewer (read-only) mode. Contact an Admin to upgrade your account to Developer when you need to issue API keys.",
                  "Bạn đang ở chế độ Viewer (chỉ xem). Hãy liên hệ Admin để nâng tài khoản lên Developer khi cần khởi tạo API Key."
                )}
              </span>
            </div>
          </div>
        )}

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
