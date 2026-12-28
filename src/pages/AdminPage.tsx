import { RefreshCw, ScrollText, ShieldCheck, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { portalApi } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import type { PortalAuditLog, PortalProfile, PortalUserRole } from "../types";

interface AdminPageProps {
  token: string;
  profile: PortalProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function AdminPage({ token, profile, onNotify }: AdminPageProps) {
  const { dateLocale, pick } = useLanguage();
  const isAdmin = profile.role === "admin";
  const [subTab, setSubTab] = useState<"users" | "audit">(isAdmin ? "users" : "audit");
  const [users, setUsers] = useState<PortalProfile[]>([]);
  const [logs, setLogs] = useState<PortalAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const tasks: Promise<void>[] = [];
      if (isAdmin) {
        tasks.push(
          portalApi.listUsers(token).then((res) => {
            setUsers(res.users);
          })
        );
      }
      tasks.push(
        portalApi.listAuditLogs(token, 80).then((res) => {
          setLogs(res.logs);
        })
      );
      await Promise.all(tasks);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("Failed to load governance data.", "Không tải được dữ liệu quản trị."),
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [token, isAdmin, onNotify, pick]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleRoleChange(target: PortalProfile, role: PortalUserRole) {
    setBusyUserId(target.user_id);
    try {
      await portalApi.updateUser(token, target.user_id, { role });
      onNotify(
        pick(
          `Updated role for ${target.email} to ${role}.`,
          `Đã đổi vai trò của ${target.email} sang ${role}.`
        )
      );
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : pick("Role update failed.", "Đổi vai trò thất bại."),
        "error"
      );
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleUserActive(target: PortalProfile) {
    setBusyUserId(target.user_id);
    try {
      await portalApi.updateUser(token, target.user_id, { is_active: !target.is_active });
      onNotify(
        target.is_active
          ? pick(`Locked account ${target.email}.`, `Đã khóa tài khoản ${target.email}.`)
          : pick(`Unlocked account ${target.email}.`, `Đã mở khóa tài khoản ${target.email}.`)
      );
      await loadData();
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("Status update failed.", "Cập nhật trạng thái thất bại."),
        "error"
      );
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {isAdmin
              ? pick("Access control and audit logs", "Quản trị RBAC và nhật ký Audit")
              : pick("Audit logs", "Nhật ký kiểm toán (Audit Logs)")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {isAdmin
              ? pick(
                  "Manage Admin, Developer, and Viewer roles and monitor every API key lifecycle event.",
                  "Phân quyền Admin, Developer, Viewer và giám sát mọi thao tác cấp, xoay, thu hồi API Key."
                )
              : pick(
                  "Review administrative and API key lifecycle events across the workspace.",
                  "Theo dõi lịch sử thao tác quản trị và cấp phát API Key trong hệ thống."
                )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-[#1E2534]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {pick("Refresh", "Làm mới")}
        </button>
      </div>

      {isAdmin && (
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-semibold shadow-2xs dark:border-white/[0.1] dark:bg-[#161B26]">
          <button
            type="button"
            onClick={() => setSubTab("users")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 transition-colors tabular-nums ${
              subTab === "users"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {pick("Users and roles", "Người dùng và Role")} ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("audit")}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3.5 py-1.5 transition-colors tabular-nums ${
              subTab === "audit"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            }`}
          >
            <ScrollText className="h-3.5 w-3.5" />
            Audit Logs ({logs.length})
          </button>
        </div>
      )}

      {/* Users RBAC Table */}
      {isAdmin && subTab === "users" && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-white/[0.08]">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-[#11151E] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{pick("Account", "Tài khoản")}</th>
                  <th className="px-4 py-3">{pick("Role", "Vai trò")}</th>
                  <th className="px-4 py-3">{pick("Status", "Trạng thái")}</th>
                  <th className="px-4 py-3">{pick("Created", "Ngày tạo")}</th>
                  <th className="px-4 py-3 text-right">{pick("Action", "Hành động")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {users.map((u) => {
                  const isSelf = u.user_id === profile.user_id;
                  const busy = busyUserId === u.user_id;
                  return (
                    <tr key={u.user_id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2 font-medium text-slate-900 dark:text-white">
                          {u.full_name || u.email}
                          {isSelf && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-white/[0.1] dark:text-slate-200">
                              {pick("You", "Bạn")}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{u.email}</div>
                      </td>

                      <td className="px-4 py-3.5">
                        <select
                          disabled={busy || isSelf}
                          value={u.role}
                          onChange={(e) =>
                            void handleRoleChange(u, e.target.value as PortalUserRole)
                          }
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 focus:border-slate-900 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.14] dark:bg-[#11151E] dark:text-slate-100 dark:focus:border-[#3ECF8E]"
                        >
                          <option value="admin">admin</option>
                          <option value="developer">developer</option>
                          <option value="viewer">viewer</option>
                        </select>
                      </td>

                      <td className="px-4 py-3.5">
                        {u.is_active ? (
                          <span className="inline-flex items-center rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                            {pick("Active", "Hoạt động")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                            {pick("Locked", "Đã khóa")}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {new Date(u.created_at).toLocaleDateString(dateLocale)}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        {!isSelf ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleUserActive(u)}
                            className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                              u.is_active
                                ? "border-rose-200 text-rose-700 hover:bg-rose-50 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/15"
                                : "border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-500/30 dark:text-emerald-300 dark:hover:bg-emerald-500/15"
                            }`}
                          >
                            {u.is_active ? pick("Lock", "Khóa") : pick("Unlock", "Mở khóa")}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400 dark:text-slate-500">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {pick("Current admin", "Admin hiện tại")}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Logs Table */}
      {(!isAdmin || subTab === "audit") && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-white/[0.08]">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-[#11151E] dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">{pick("Timestamp", "Thời gian")}</th>
                  <th className="px-4 py-3">{pick("Actor", "Người thực hiện")}</th>
                  <th className="px-4 py-3">{pick("Action", "Hành động")}</th>
                  <th className="px-4 py-3">{pick("Target", "Đối tượng")}</th>
                  <th className="px-4 py-3">{pick("Details", "Chi tiết")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-slate-400 dark:text-slate-500">
                      {pick("No audit records yet.", "Chưa có bản ghi audit nào.")}
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {new Date(log.created_at).toLocaleString(dateLocale)}
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-slate-800 dark:text-slate-200">
                        {log.actor_email}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-medium text-slate-700 dark:bg-white/[0.08] dark:text-slate-200">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {log.target_type}:{log.target_id.slice(0, 12)}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 font-mono text-xs text-slate-500 dark:text-slate-400">
                        {JSON.stringify(log.details)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
