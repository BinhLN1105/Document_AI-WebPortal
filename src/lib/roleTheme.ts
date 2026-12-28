import type { Language } from "./i18n";
import type { PortalUserRole } from "../types";

export interface RoleThemeConfig {
  role: PortalUserRole;
  label: string;
  workspaceName: string;
  shortDesc: string;
  topStripe: string;
  sidebarAccentGlow: string;
  sidebarActiveNav: string;
  sidebarIconColor: string;
  sidebarRoleBadge: string;
  topbarPill: string;
  topbarDot: string;
  bannerWrap: string;
  bannerText: string;
  primaryButton: string;
  activeFilterTab: string;
  chartBarColor: string;
  iconAccentBox: string;
}

const ROLE_VISUALS: Record<
  PortalUserRole,
  Omit<RoleThemeConfig, "role" | "label" | "workspaceName" | "shortDesc">
> = {
  admin: {
    topStripe: "bg-indigo-600 dark:bg-indigo-500",
    sidebarAccentGlow: "from-indigo-500/[0.08] via-transparent to-transparent dark:from-indigo-500/[0.16]",
    sidebarActiveNav:
      "bg-indigo-50 text-indigo-700 font-semibold ring-1 ring-inset ring-indigo-200/90 dark:bg-indigo-500/18 dark:text-indigo-200 dark:ring-indigo-400/30",
    sidebarIconColor: "text-indigo-600 dark:text-indigo-400",
    sidebarRoleBadge:
      "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200",
    topbarPill:
      "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200",
    topbarDot: "bg-indigo-600 dark:bg-indigo-400",
    bannerWrap:
      "border-indigo-200/80 bg-indigo-50/70 dark:border-indigo-400/20 dark:bg-indigo-500/10",
    bannerText: "text-indigo-900 dark:text-indigo-200",
    primaryButton:
      "bg-indigo-600 text-white hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400",
    activeFilterTab:
      "bg-indigo-600 text-white shadow-2xs dark:bg-indigo-500 dark:text-white",
    chartBarColor: "bg-indigo-600 dark:bg-indigo-400",
    iconAccentBox:
      "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300",
  },
  developer: {
    topStripe: "bg-emerald-600 dark:bg-[#3ECF8E]",
    sidebarAccentGlow: "from-emerald-500/[0.08] via-transparent to-transparent dark:from-[#3ECF8E]/[0.14]",
    sidebarActiveNav:
      "bg-emerald-50 text-emerald-800 font-semibold ring-1 ring-inset ring-emerald-200/90 dark:bg-emerald-500/16 dark:text-emerald-200 dark:ring-emerald-400/30",
    sidebarIconColor: "text-emerald-600 dark:text-[#3ECF8E]",
    sidebarRoleBadge:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200",
    topbarPill:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200",
    topbarDot: "bg-emerald-600 dark:bg-[#3ECF8E]",
    bannerWrap:
      "border-emerald-200/80 bg-emerald-50/70 dark:border-emerald-400/20 dark:bg-emerald-500/10",
    bannerText: "text-emerald-900 dark:text-emerald-200",
    primaryButton:
      "bg-emerald-600 text-white hover:bg-emerald-500 dark:bg-[#3ECF8E] dark:text-[#07150E] dark:hover:bg-[#4ae29d]",
    activeFilterTab:
      "bg-emerald-600 text-white shadow-2xs dark:bg-[#3ECF8E] dark:text-[#07150E]",
    chartBarColor: "bg-emerald-600 dark:bg-[#3ECF8E]",
    iconAccentBox:
      "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-[#3ECF8E]",
  },
  viewer: {
    topStripe: "bg-amber-500 dark:bg-amber-400",
    sidebarAccentGlow: "from-amber-500/[0.09] via-transparent to-transparent dark:from-amber-500/[0.15]",
    sidebarActiveNav:
      "bg-amber-50 text-amber-800 font-semibold ring-1 ring-inset ring-amber-200/90 dark:bg-amber-500/16 dark:text-amber-200 dark:ring-amber-400/30",
    sidebarIconColor: "text-amber-600 dark:text-amber-400",
    sidebarRoleBadge:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200",
    topbarPill:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-500/15 dark:text-amber-200",
    topbarDot: "bg-amber-500 dark:bg-amber-400",
    bannerWrap:
      "border-amber-200 bg-amber-50/90 dark:border-amber-400/25 dark:bg-amber-500/10",
    bannerText: "text-amber-950 dark:text-amber-200",
    primaryButton:
      "bg-slate-800 text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white",
    activeFilterTab:
      "bg-amber-600 text-white shadow-2xs dark:bg-amber-500 dark:text-slate-950",
    chartBarColor: "bg-amber-500 dark:bg-amber-400",
    iconAccentBox:
      "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  },
};

const ROLE_COPY: Record<
  Language,
  Record<PortalUserRole, { label: string; workspaceName: string; shortDesc: string }>
> = {
  en: {
    admin: {
      label: "Admin",
      workspaceName: "Governance Console",
      shortDesc: "Full workspace control for service keys, user roles, quotas, and audit trails.",
    },
    developer: {
      label: "Developer",
      workspaceName: "Developer Workspace",
      shortDesc: "Manage sandbox and read-only keys, inspect generated docs, and run live requests.",
    },
    viewer: {
      label: "Viewer",
      workspaceName: "Read-only Workspace",
      shortDesc: "Read-only access to your personal runs. Ask an admin to upgrade your role to create keys.",
    },
  },
  vi: {
    admin: {
      label: "Admin",
      workspaceName: "Trung tâm quản trị",
      shortDesc: "Toàn quyền cấp Service Key, duyệt tài khoản, điều chỉnh hạn mức và xem Audit Logs.",
    },
    developer: {
      label: "Developer",
      workspaceName: "Không gian Developer",
      shortDesc: "Quản lý Sandbox / Read-only Key, đọc tài liệu đã sinh và thử nghiệm trên API Playground.",
    },
    viewer: {
      label: "Viewer",
      workspaceName: "Chế độ chỉ xem",
      shortDesc: "Chỉ xem dữ liệu cá nhân. Liên hệ Admin để nâng quyền lên Developer khi cần tạo API Key.",
    },
  },
};

export function getRoleTheme(role: PortalUserRole, lang: Language = "en"): RoleThemeConfig {
  return {
    role,
    ...ROLE_COPY[lang][role],
    ...ROLE_VISUALS[role],
  };
}
