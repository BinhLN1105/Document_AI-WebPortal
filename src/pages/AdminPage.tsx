import { CheckCircle2, Lock } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { AuditLogTable } from "@/components/AuditLogTable";
import {
  Badge,
  Button,
  Cell,
  ConfirmDialog,
  DataTable,
  EmptyState,
  Loading,
  PageHeader,
  Panel,
  RefreshButton,
  Row,
  Segmented,
  TABLE_PAGE,
  TABLE_PANEL,
} from "@/components/portal-kit";
import { portalApi } from "@/lib/api";
import { describeError } from "@/lib/errors";
import { useLanguage } from "@/lib/i18n";
import { getRoleCopy } from "@/lib/roleTheme";
import type { PortalAuditLog, PortalProfile, PortalUserRole } from "@/types";

interface AdminPageProps {
  token: string;
  profile: PortalProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function AdminPage({ token, profile, onNotify }: AdminPageProps) {
  const { lang, dateLocale, pick } = useLanguage();
  const isAdmin = profile.role === "admin";
  const [subTab, setSubTab] = useState<"users" | "audit">(isAdmin ? "users" : "audit");
  const [users, setUsers] = useState<PortalProfile[]>([]);
  const [logs, setLogs] = useState<PortalAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const [lockTarget, setLockTarget] = useState<PortalProfile | null>(null);

  const loadData = useCallback(async (silent = false) => {
    // After an action the row itself shows it is busy, so the list stays on screen.
    if (!silent) setLoading(true);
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
        describeError(err, pick, pick("Failed to load governance data.", "Không tải được dữ liệu quản trị.")),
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
      await loadData(true);
    } catch (err) {
      onNotify(
        describeError(err, pick, pick("Role update failed.", "Đổi vai trò thất bại.")),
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
      setLockTarget(null);
      onNotify(
        target.is_active
          ? pick(`Locked account ${target.email}.`, `Đã khóa tài khoản ${target.email}.`)
          : pick(`Unlocked account ${target.email}.`, `Đã mở khóa tài khoản ${target.email}.`)
      );
      await loadData(true);
    } catch (err) {
      onNotify(
        describeError(err, pick, pick("Status update failed.", "Cập nhật trạng thái thất bại.")),
        "error"
      );
    } finally {
      setBusyUserId(null);
    }
  }

  const userColumns = {
    account: pick("Account", "Tài khoản"),
    role: pick("Role", "Vai trò"),
    status: pick("Status", "Trạng thái"),
    created: pick("Joined", "Ngày tham gia"),
    actions: pick("Actions", "Thao tác"),
  };

  const loadingRow = <Loading>{pick("Loading...", "Đang tải...")}</Loading>;

  return (
    <div className={TABLE_PAGE}>
      <PageHeader
        title={
          isAdmin ? pick("Users and audit", "Người dùng và nhật ký") : pick("Audit log", "Nhật ký")
        }
        description={pick(
          "Decide who can create keys, and see every change made to accounts and keys.",
          "Quyết định ai được tạo key, và xem lại mọi thay đổi với tài khoản và key."
        )}
        actions={<RefreshButton loading={loading} onClick={() => void loadData()} />}
      />

      {isAdmin && (
        <div className="shrink-0">
          <Segmented
            label={pick("Section", "Mục")}
            value={subTab}
            onChange={setSubTab}
            options={[
              { id: "users", label: `${pick("Users", "Người dùng")} (${users.length})` },
              { id: "audit", label: `${pick("Audit log", "Nhật ký")} (${logs.length})` },
            ]}
          />
        </div>
      )}

      {isAdmin && subTab === "users" && (
        <Panel className={TABLE_PANEL}>
          {loading ? (
            loadingRow
          ) : (
            <DataTable label={pick("Users", "Người dùng")} columns={Object.values(userColumns)}>
              {users.map((u, i) => {
                const isSelf = u.user_id === profile.user_id;
                const busy = busyUserId === u.user_id;
                return (
                  <Row key={u.user_id} index={i}>
                    <Cell>
                      <div className="font-medium break-words">
                        {u.full_name || u.email}
                        {isSelf && (
                          <span className="font-normal text-faint"> ({pick("you", "bạn")})</span>
                        )}
                      </div>
                      <div className="text-[13px] break-all text-faint">{u.email}</div>
                    </Cell>
                    <Cell label={userColumns.role}>
                      <select
                        aria-label={pick(`Role of ${u.email}`, `Vai trò của ${u.email}`)}
                        disabled={busy || isSelf}
                        value={u.role}
                        onChange={(e) => void handleRoleChange(u, e.target.value as PortalUserRole)}
                        className="field max-w-40"
                      >
                        <option value="admin">Admin</option>
                        <option value="developer">Developer</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    </Cell>
                    <Cell label={userColumns.status}>
                      {u.is_active ? (
                        <Badge tone="ok" icon={CheckCircle2}>
                          {pick("Active", "Hoạt động")}
                        </Badge>
                      ) : (
                        <Badge tone="bad" icon={Lock}>
                          {pick("Locked", "Đã khóa")}
                        </Badge>
                      )}
                    </Cell>
                    <Cell label={userColumns.created}>
                      <span className="font-mono text-[13px] text-soft tabular-nums">
                        {new Date(u.created_at).toLocaleDateString(dateLocale)}
                      </span>
                    </Cell>
                    <Cell label={userColumns.actions}>
                      {isSelf ? (
                        <span className="text-[13px] text-faint">
                          {pick("You cannot change your own access", "Không thể tự đổi quyền của mình")}
                        </span>
                      ) : u.is_active ? (
                        <Button
                          variant="danger"
                          disabled={busy}
                          onClick={() => setLockTarget(u)}
                        >
                          {pick("Lock account", "Khóa tài khoản")}
                        </Button>
                      ) : (
                        <Button
                          disabled={busy}
                          onClick={() => void handleToggleUserActive(u)}
                        >
                          {pick("Unlock account", "Mở khóa")}
                        </Button>
                      )}
                    </Cell>
                  </Row>
                );
              })}
            </DataTable>
          )}
        </Panel>
      )}

      {(!isAdmin || subTab === "audit") &&
        (!loading && logs.length > 0 ? (
          <AuditLogTable logs={logs} />
        ) : (
          <Panel>
            {loading ? (
              loadingRow
            ) : (
              <EmptyState
                title={pick("Nothing recorded yet", "Chưa có bản ghi nào")}
                body={pick(
                  "Creating, pausing, or revoking a key will appear here.",
                  "Việc tạo, tạm dừng hoặc thu hồi key sẽ xuất hiện ở đây."
                )}
              />
            )}
          </Panel>
        ))}

      <AnimatePresence>
        {lockTarget && (
          <ConfirmDialog
            danger
            icon={Lock}
            title={pick("Lock this account?", "Khóa tài khoản này?")}
            body={pick(
              "This person cannot use the portal until you unlock the account.",
              "Người này không dùng được portal cho tới khi bạn mở khóa."
            )}
            details={[
              { label: "Email", value: lockTarget.email },
              { label: userColumns.role, value: getRoleCopy(lockTarget.role, lang).label },
              { label: pick("Active keys", "Key đang bật"), value: lockTarget.active_keys_count ?? 0 },
            ]}
            busy={busyUserId === lockTarget.user_id}
            confirmLabel={pick("Lock account", "Khóa tài khoản")}
            onCancel={() => setLockTarget(null)}
            onConfirm={() => void handleToggleUserActive(lockTarget)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
