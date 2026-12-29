import type { Language } from "@/lib/i18n";
import type { PortalUserRole } from "@/types";

export interface RoleCopy {
  label: string;
  workspaceName: string;
  shortDesc: string;
}

const ROLE_COPY: Record<Language, Record<PortalUserRole, RoleCopy>> = {
  en: {
    admin: {
      label: "Admin",
      workspaceName: "Console",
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
      workspaceName: "Console",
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

export function getRoleCopy(role: PortalUserRole, lang: Language = "en"): RoleCopy {
  return ROLE_COPY[lang][role];
}
