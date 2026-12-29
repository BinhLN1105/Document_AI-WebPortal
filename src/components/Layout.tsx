import {
  Activity,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
  ShieldCheck,
  Terminal,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { API_BASE_URL } from "@/lib/api";
import { useLiveConnection } from "@/lib/live";
import { useLanguage } from "@/lib/i18n";
import { getRoleCopy } from "@/lib/roleTheme";
import type { PortalProfile } from "@/types";
import { AccountMenu } from "@/components/AccountMenu";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { StatusBar } from "@/components/StatusBar";
import { ThemeToggle } from "@/components/ThemeToggle";
import { CopyButton, IconButton, Logo, SideSheet } from "@/components/portal-kit";

export type PortalTab = "overview" | "keys" | "jobs" | "playground" | "admin";

interface LayoutProps {
  token: string;
  profile: PortalProfile;
  activeTab: PortalTab;
  onSignOut: () => void;
  children: ReactNode;
}

export function Layout({ token, profile, activeTab, onSignOut, children }: LayoutProps) {
  const { lang, pick } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const role = getRoleCopy(profile.role, lang);
  useLiveConnection(token);

  // The drawer only exists on small screens; drop it when the sidebar appears.
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const onChange = () => {
      if (wide.matches) setMenuOpen(false);
    };
    wide.addEventListener("change", onChange);
    return () => wide.removeEventListener("change", onChange);
  }, []);

  const navItems: Array<{ id: PortalTab; label: string; icon: LucideIcon; locked?: boolean }> = [
    { id: "overview", label: pick("Overview", "Tổng quan"), icon: LayoutDashboard },
    { id: "jobs", label: pick("Jobs", "Jobs phân tích"), icon: Activity },
    { id: "keys", label: "API Keys", icon: KeyRound, locked: profile.role === "viewer" },
    { id: "playground", label: "Playground", icon: Terminal },
  ];
  if (profile.role === "admin") {
    navItems.push({
      id: "admin",
      label: pick("Users and audit", "Người dùng và nhật ký"),
      icon: ShieldCheck,
    });
  }

  const sidebar = (indicatorId: string) => (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 py-4">
        <Link
          to="/overview"
          onClick={() => setMenuOpen(false)}
          className="flex items-center gap-3 rounded-md"
        >
          <Logo />
          <span className="font-display text-lg font-semibold tracking-tight">CodeDoc</span>
        </Link>
        {menuOpen && (
          <IconButton
            label={pick("Close menu", "Đóng menu")}
            icon={X}
            onClick={() => setMenuOpen(false)}
          />
        )}
      </div>

      <nav
        aria-label={pick("Console", "Bảng điều khiển")}
        className="flex-1 space-y-1 overflow-y-auto px-3 py-2"
      >
        {navItems.map(({ id, label, icon: Icon, locked }) => {
          const active = activeTab === id;
          return (
            <Link
              key={id}
              to={`/${id}`}
              aria-current={active ? "page" : undefined}
              onClick={() => setMenuOpen(false)}
              className={`relative flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150 ${
                active ? "text-accent" : "text-soft hover:text-ink"
              }`}
            >
              {active && (
                <motion.span
                  layoutId={indicatorId}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-r-lg border-l-2 border-accent bg-accent-soft"
                />
              )}
              <Icon className="relative h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="relative flex-1">{label}</span>
              {locked && (
                <>
                  <Lock className="relative h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="sr-only">{pick("(read only)", "(chỉ xem)")}</span>
                </>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-line px-4 pt-3 pb-2">
        <p className="text-[13px] text-faint">API Address</p>
        <div className="-mr-2 flex items-center gap-1">
          <p className="min-w-0 flex-1 truncate font-mono text-[13px] text-soft" title={API_BASE_URL}>
            {API_BASE_URL}
          </p>
          <CopyButton
            iconOnly
            text={API_BASE_URL}
            label={pick("Copy API address", "Chép địa chỉ API")}
            className="cursor-pointer text-soft hover:bg-sunken hover:text-ink"
          />
        </div>
      </div>
    </div>
  );

  return (
    // The window itself never scrolls: only <main> does, between the header and the status bar.
    <div className="flex h-dvh flex-col overflow-hidden">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only z-50 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-on-accent focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {pick("Skip to content", "Tới nội dung chính")}
      </a>

      <motion.aside
        layoutRoot
        className="fixed top-0 bottom-8 left-0 hidden w-64 border-r border-line bg-surface lg:block"
      >
        {sidebar("nav-sidebar")}
      </motion.aside>

      <AnimatePresence>
        {menuOpen && (
          <SideSheet title={pick("Menu", "Menu")} onClose={() => setMenuOpen(false)}>
            {sidebar("nav-sheet")}
          </SideSheet>
        )}
      </AnimatePresence>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:pl-64">
        <header className="z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <IconButton
              label={pick("Open menu", "Mở menu")}
              icon={Menu}
              onClick={() => setMenuOpen(true)}
              className="lg:hidden"
            />
            <span className="hidden truncate text-sm text-soft sm:inline">{role.workspaceName}</span>
          </div>
          <div className="flex items-center gap-1">
            <LanguageSwitcher />
            <ThemeToggle />
            <AccountMenu profile={profile} onSignOut={onSignOut} />
          </div>
        </header>

        <main
          id="main"
          tabIndex={-1}
          className="relative min-h-0 flex-1 overflow-y-auto bg-ground outline-none [scrollbar-gutter:stable]"
        >
          <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.1 } }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      <StatusBar token={token} profile={profile} />
    </div>
  );
}
