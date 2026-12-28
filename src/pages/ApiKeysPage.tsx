import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { API_BASE_URL, portalApi } from "../lib/api";
import { useLanguage } from "../lib/i18n";
import { getRoleTheme } from "../lib/roleTheme";
import type { ApiKeyItem, ApiKeyType, PortalProfile } from "../types";

interface ApiKeysPageProps {
  token: string;
  profile: PortalProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

export function ApiKeysPage({ token, profile, onNotify }: ApiKeysPageProps) {
  const { lang, dateLocale, pick } = useLanguage();
  const isAdmin = profile.role === "admin";
  const isViewer = profile.role === "viewer";
  const canViewAll = isAdmin;
  const theme = getRoleTheme(profile.role, lang);

  const keyTypeMeta: Record<
    ApiKeyType,
    { label: string; desc: string; badge: string; defaultRpm: number; defaultQuota: number }
  > = {
    service: {
      label: pick("Service key (Production)", "Service Key (Production)"),
      desc: pick(
        "For backend integrations such as Team 2.2 RAG with analyze and read scopes and high quotas.",
        "Dành cho server tích hợp (vd: Nhóm 2.2 RAG) với đầy đủ quyền analyze và read, hạn mức cao."
      ),
      badge:
        "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-200 dark:border-indigo-400/30",
      defaultRpm: 120,
      defaultQuota: 200,
    },
    sandbox: {
      label: pick("Sandbox key (Dev / Test)", "Sandbox Key (Dev / Test)"),
      desc: pick(
        "For developer testing with moderate request rate limits and daily job quotas.",
        "Dành cho lập trình viên thử nghiệm API với rate limit và quota ngày vừa phải."
      ),
      badge:
        "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-400/30",
      defaultRpm: 30,
      defaultQuota: 25,
    },
    readonly: {
      label: pick("Read-only key", "Read-Only Key"),
      desc: pick(
        "Allows GET requests to read completed documentation while blocking POST analyze jobs.",
        "Chỉ cho phép gọi GET xem kết quả tài liệu, chặn POST tạo job mới."
      ),
      badge:
        "bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/[0.08] dark:text-slate-300 dark:border-white/[0.12]",
      defaultRpm: 60,
      defaultQuota: 0,
    },
  };

  const [scope, setScope] = useState<"mine" | "all">(canViewAll ? "all" : "mine");
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [keyType, setKeyType] = useState<ApiKeyType>(isAdmin ? "service" : "sandbox");
  const [rateLimit, setRateLimit] = useState<number>(isAdmin ? 120 : 30);
  const [dailyQuota, setDailyQuota] = useState<number>(isAdmin ? 200 : 25);
  const [expiresDays, setExpiresDays] = useState<string>("");
  const [creating, setCreating] = useState(false);

  const [revealedSecret, setRevealedSecret] = useState<{
    title: string;
    keyName: string;
    rawKey: string;
  } | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    type: "rotate" | "revoke";
    item: ApiKeyItem;
  } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const loadKeys = useCallback(async () => {
    setLoading(true);
    try {
      const res = await portalApi.listKeys(token, scope);
      setKeys(res.keys);
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("Failed to load API keys.", "Không tải được danh sách API Key."),
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [token, scope, onNotify, pick]);

  useEffect(() => {
    void loadKeys();
  }, [loadKeys]);

  function handleSelectType(nextType: ApiKeyType) {
    setKeyType(nextType);
    setRateLimit(keyTypeMeta[nextType].defaultRpm);
    setDailyQuota(keyTypeMeta[nextType].defaultQuota);
  }

  async function handleCreateKey(e: FormEvent) {
    e.preventDefault();
    if (!keyName.trim()) return;
    setCreating(true);
    try {
      const expiresAt =
        expiresDays && Number(expiresDays) > 0
          ? new Date(Date.now() + Number(expiresDays) * 86_400_000).toISOString()
          : null;

      const res = await portalApi.createKey(token, {
        name: keyName.trim(),
        key_type: keyType,
        ...(isAdmin
          ? { rate_limit_per_min: rateLimit, daily_job_quota: dailyQuota }
          : {}),
        expires_at: expiresAt,
      });

      setCreateOpen(false);
      setKeyName("");
      setExpiresDays("");
      setRevealedSecret({
        title: pick("New API key created", "API Key mới đã được khởi tạo"),
        keyName: res.key.name,
        rawKey: res.raw_key,
      });
      await loadKeys();
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("Unable to create API key.", "Không thể tạo API Key."),
        "error"
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(item: ApiKeyItem) {
    setBusyId(item.id);
    try {
      await portalApi.updateKey(token, item.id, { is_active: !item.is_active });
      onNotify(
        item.is_active
          ? pick(`Paused key "${item.name}".`, `Đã tạm dừng key "${item.name}".`)
          : pick(`Resumed key "${item.name}".`, `Đã kích hoạt lại key "${item.name}".`)
      );
      await loadKeys();
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : pick("Status update failed.", "Cập nhật trạng thái thất bại."),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  function requestRotate(item: ApiKeyItem) {
    setPendingAction({ type: "rotate", item });
  }

  function requestRevoke(item: ApiKeyItem) {
    setPendingAction({ type: "revoke", item });
  }

  async function handleConfirmPendingAction() {
    if (!pendingAction) return;
    const { type, item } = pendingAction;
    setConfirming(true);
    setBusyId(item.id);
    try {
      if (type === "rotate") {
        const res = await portalApi.rotateKey(token, item.id);
        setPendingAction(null);
        setRevealedSecret({
          title: pick("API key rotated successfully", "API Key đã được xoay thành công"),
          keyName: res.key.name,
          rawKey: res.raw_key,
        });
        await loadKeys();
      } else {
        await portalApi.revokeKey(token, item.id);
        setPendingAction(null);
        onNotify(pick(`Revoked key "${item.name}".`, `Đã thu hồi vĩnh viễn key "${item.name}".`));
        await loadKeys();
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : type === "rotate"
            ? pick("Rotate failed.", "Xoay key thất bại.")
            : pick("Revoke failed.", "Thu hồi key thất bại."),
        "error"
      );
    } finally {
      setConfirming(false);
      setBusyId(null);
    }
  }

  function copyText(text: string, which: "key" | "curl") {
    void navigator.clipboard.writeText(text);
    if (which === "key") {
      setCopiedKey(true);
      setTimeout(() => setCopiedKey(false), 2000);
    } else {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 2000);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            {pick("API keys", "Quản lý API Keys")}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {pick(
              "Issue X-API-Key credentials with per-client scopes, request rate limits, and daily job quotas.",
              "Cấp phát khóa xác thực X-API-Key với phạm vi quyền, giới hạn tốc độ và hạn mức job riêng cho từng client."
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canViewAll && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium shadow-2xs dark:border-white/[0.1] dark:bg-[#161B26]">
              <button
                type="button"
                onClick={() => setScope("all")}
                className={`cursor-pointer rounded-md px-3 py-1.5 transition-colors ${
                  scope === "all"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {pick("All keys", "Tất cả keys")}
              </button>
              <button
                type="button"
                onClick={() => setScope("mine")}
                className={`cursor-pointer rounded-md px-3 py-1.5 transition-colors ${
                  scope === "mine"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                {pick("Mine", "Của tôi")}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadKeys()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.1] dark:bg-[#161B26] dark:text-slate-200 dark:hover:bg-[#1E2534]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {pick("Refresh", "Làm mới")}
          </button>

          {!isViewer && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold shadow-xs transition-colors ${theme.primaryButton}`}
            >
              <Plus className="h-4 w-4" />
              {isAdmin
                ? pick("Create API key", "Cấp API Key mới")
                : pick("New sandbox key", "Tạo Sandbox / Read-only Key")}
            </button>
          )}
        </div>
      </div>

      {isViewer && (
        <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            {pick(
              "New accounts start as Viewer (read-only) to protect LLM quotas. Ask an Admin to promote your role to Developer to create keys.",
              "Tài khoản mới mặc định có vai trò Viewer (chỉ xem, chưa tạo được API Key để bảo vệ quota LLM). Liên hệ Admin để nâng quyền lên Developer."
            )}
          </span>
        </div>
      )}

      {/* Keys Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs dark:border-white/[0.08] dark:bg-[#161B26]">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-white/[0.08]">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 dark:bg-[#11151E] dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">{pick("Name and prefix", "Tên và Prefix")}</th>
                <th className="px-4 py-3">{pick("Type and scopes", "Loại và Scopes")}</th>
                <th className="px-4 py-3">{pick("Limits", "Giới hạn")}</th>
                <th className="px-4 py-3">{pick("Status", "Trạng thái")}</th>
                <th className="px-4 py-3">{pick("Last used", "Lần dùng cuối")}</th>
                {!isViewer && <th className="px-4 py-3 text-right">{pick("Actions", "Thao tác")}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {loading && keys.length === 0 ? (
                <tr>
                  <td colSpan={isViewer ? 5 : 6} className="px-4 py-10 text-center text-slate-400 dark:text-slate-500">
                    {pick("Loading API keys...", "Đang tải danh sách API Key...")}
                  </td>
                </tr>
              ) : keys.length === 0 ? (
                <tr>
                  <td colSpan={isViewer ? 5 : 6} className="px-4 py-12 text-center">
                    <KeyRound className="mx-auto mb-2 h-8 w-8 text-slate-300 dark:text-slate-600" />
                    <div className="text-sm font-medium text-slate-700 dark:text-slate-200">
                      {pick("No API keys yet", "Chưa có API Key nào")}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {pick(
                        "Create a key to integrate Team 2.2 RAG or test in the Playground.",
                        "Nhấn nút tạo khóa ở góc trên để cấp key tích hợp hoặc thử nghiệm."
                      )}
                    </p>
                  </td>
                </tr>
              ) : (
                keys.map((item) => {
                  const isRevoked = Boolean(item.revoked_at);
                  const isExpired =
                    Boolean(item.expires_at) && new Date(item.expires_at!).getTime() < Date.now();
                  const isBusy = busyId === item.id;
                  const meta = keyTypeMeta[item.key_type];

                  return (
                    <tr
                      key={item.id}
                      className={
                        isRevoked
                          ? "bg-slate-50/70 opacity-65 dark:bg-white/[0.02]"
                          : "hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                      }
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-900 dark:text-white">{item.name}</div>
                        <div className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                          {item.key_prefix}••••••••
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${meta.badge}`}
                        >
                          {item.key_type}
                        </span>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {item.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-white/[0.07] dark:text-slate-300"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums dark:text-slate-300">
                        <div>
                          <strong>{item.rate_limit_per_min}</strong> {pick("req/min", "req/phút")}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          {item.daily_job_quota > 0
                            ? `${item.daily_job_quota} ${pick("jobs/day", "jobs/ngày")}`
                            : pick("Unlimited / Read-only", "Không giới hạn / Chỉ đọc")}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {isRevoked ? (
                          <span className="inline-flex items-center rounded-md bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                            {pick("Revoked", "Đã thu hồi")}
                          </span>
                        ) : isExpired ? (
                          <span className="inline-flex items-center rounded-md bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                            {pick("Expired", "Hết hạn")}
                          </span>
                        ) : item.is_active ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-[#3ECF8E]" />
                            {pick("Active", "Hoạt động")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-white/[0.1] dark:text-slate-300">
                            {pick("Paused", "Tạm dừng")}
                          </span>
                        )}
                        {item.expires_at && !isRevoked && (
                          <div className="mt-1 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                            {pick("Expires", "HSD")}:{" "}
                            {new Date(item.expires_at).toLocaleDateString(dateLocale)}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                        {item.last_used_at
                          ? new Date(item.last_used_at).toLocaleString(dateLocale)
                          : pick("Never used", "Chưa sử dụng")}
                      </td>

                      {!isViewer && (
                        <td className="px-4 py-3.5 text-right">
                          {!isRevoked ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleActive(item)}
                                title={
                                  item.is_active
                                    ? pick("Pause key", "Tạm dừng key")
                                    : pick("Resume key", "Kích hoạt lại key")
                                }
                                className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-white/[0.08]"
                              >
                                {item.is_active ? (
                                  <Pause className="h-3.5 w-3.5" />
                                ) : (
                                  <Play className="h-3.5 w-3.5 text-emerald-600 dark:text-[#3ECF8E]" />
                                )}
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => requestRotate(item)}
                                title={pick("Rotate secret", "Xoay mã bí mật mới")}
                                className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-blue-50 hover:text-blue-600 disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-blue-500/15 dark:hover:text-blue-300"
                              >
                                <RotateCw className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => requestRevoke(item)}
                                title={pick("Revoke permanently", "Thu hồi vĩnh viễn")}
                                className="cursor-pointer rounded-lg border border-slate-200 p-1.5 text-slate-600 transition-colors hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40 dark:border-white/[0.1] dark:text-slate-300 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">-</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Key Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#161B26]">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {pick("Create API key", "Tạo API Key mới")}
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateKey} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {pick("Key name", "Tên định danh Key")}
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={keyName}
                  onChange={(e) => setKeyName(e.target.value)}
                  placeholder={pick(
                    "e.g. Team 2.2 RAG Production Server",
                    "VD: Team 2.2 RAG Production Server"
                  )}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E] dark:focus:ring-[#3ECF8E]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {pick("Key type", "Loại API Key")}
                </label>
                <div className="space-y-2">
                  {(["service", "sandbox", "readonly"] as ApiKeyType[]).map((t) => {
                    const locked = t === "service" && !isAdmin;
                    return (
                      <label
                        key={t}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition-colors ${
                          locked
                            ? "cursor-not-allowed border-slate-200 bg-slate-50 opacity-55 dark:border-white/[0.06] dark:bg-white/[0.02]"
                            : keyType === t
                              ? "border-slate-900 bg-slate-50 dark:border-[#3ECF8E] dark:bg-[#3ECF8E]/10"
                              : "border-slate-200 hover:border-slate-300 dark:border-white/[0.1] dark:hover:border-white/[0.2]"
                        }`}
                      >
                        <input
                          type="radio"
                          name="keyType"
                          disabled={locked}
                          checked={keyType === t}
                          onChange={() => handleSelectType(t)}
                          className="mt-1"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                            {keyTypeMeta[t].label}
                            {locked && (
                              <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-white/[0.1] dark:text-slate-300">
                                {pick("Admin only", "Chỉ Admin")}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                            {keyTypeMeta[t].desc}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {isAdmin && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {pick("Rate limit (req/min)", "Rate limit (req/phút)")}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={1000}
                      value={rateLimit}
                      onChange={(e) => setRateLimit(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {pick("Daily quota (jobs/day)", "Quota tối đa (jobs/ngày)")}
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={dailyQuota}
                      onChange={(e) => setDailyQuota(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:focus:border-[#3ECF8E]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {pick(
                    "Expiration (days, leave empty for no expiry)",
                    "Hạn sử dụng (số ngày, để trống = vô thời hạn)"
                  )}
                </label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={expiresDays}
                  onChange={(e) => setExpiresDays(e.target.value)}
                  placeholder="90"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none dark:border-white/[0.14] dark:bg-[#11151E] dark:text-white dark:placeholder-slate-500 dark:focus:border-[#3ECF8E]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="cursor-pointer rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-white/[0.12] dark:text-slate-200 dark:hover:bg-white/[0.06]"
                >
                  {pick("Cancel", "Hủy")}
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-50 ${theme.primaryButton}`}
                >
                  {creating
                    ? pick("Creating...", "Đang khởi tạo...")
                    : pick("Create API key", "Khởi tạo API Key")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Rotate / Revoke Dialog */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        tone={pendingAction?.type === "rotate" ? "warning" : "danger"}
        title={
          pendingAction?.type === "rotate"
            ? pick("Rotate API key secret?", "Xoay (Rotate) mã bí mật API Key?")
            : pick("Permanently revoke API key?", "Thu hồi vĩnh viễn API Key?")
        }
        description={
          pendingAction?.type === "rotate"
            ? pick(
                "The previous secret will be invalidated immediately and replaced with a new one. Keep the same name, scopes, and quotas.",
                "Mã bí mật cũ sẽ bị vô hiệu hóa ngay lập tức và thay bằng mã mới. Tên key, scopes và hạn mức vẫn được giữ nguyên."
              )
            : pick(
                "This action cannot be undone. Any service or client currently using this key will immediately receive 401 Unauthorized.",
                "Hành động này không thể hoàn tác. Mọi dịch vụ hoặc client đang dùng key này sẽ lập tức nhận lỗi 401 Unauthorized."
              )
        }
        details={
          pendingAction && (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                  {pendingAction.item.name}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {pendingAction.item.key_prefix}••••••••
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-medium ${keyTypeMeta[pendingAction.item.key_type].badge}`}
              >
                {pendingAction.item.key_type}
              </span>
            </div>
          )
        }
        confirmLabel={
          pendingAction?.type === "rotate"
            ? confirming
              ? pick("Rotating...", "Đang xoay key...")
              : pick("Rotate secret", "Xác nhận xoay key")
            : confirming
              ? pick("Revoking...", "Đang thu hồi...")
              : pick("Revoke permanently", "Thu hồi vĩnh viễn")
        }
        cancelLabel={pick("Cancel", "Hủy")}
        loading={confirming}
        onConfirm={handleConfirmPendingAction}
        onCancel={() => {
          if (!confirming) setPendingAction(null);
        }}
      />

      {/* Show-Once Secret Reveal Modal */}
      {revealedSecret && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/[0.1] dark:bg-[#161B26]">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-amber-100 p-2.5 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {revealedSecret.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {pick(
                    `Copy and store "${revealedSecret.keyName}" now. Only the SHA-256 hash is stored in the database, so this secret cannot be viewed again after closing.`,
                    `Hãy sao chép và lưu trữ key "${revealedSecret.keyName}" ngay bây giờ. Vì chỉ lưu hash SHA-256 trên DB, bạn không thể xem lại chuỗi bí mật này sau khi đóng cửa sổ.`
                  )}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-950 p-3 dark:border-white/[0.1]">
              <code className="flex-1 overflow-x-auto font-mono text-xs text-emerald-300">
                {revealedSecret.rawKey}
              </code>
              <button
                type="button"
                onClick={() => copyText(revealedSecret.rawKey, "key")}
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-700"
              >
                {copiedKey ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey ? pick("Copied", "Đã chép") : "Copy"}
              </button>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>{pick("Quick cURL example", "Ví dụ gọi nhanh bằng cURL")}</span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      `curl -X POST "${API_BASE_URL}/api/v1/docs/analyze" \\\n  -H "Content-Type: application/json" \\\n  -H "X-API-Key: ${revealedSecret.rawKey}" \\\n  -d '{"repo_url":"https://github.com/octocat/Hello-World","branch":"master","commit_sha":null,"changed_files":[]}'`,
                      "curl"
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 text-slate-700 hover:underline dark:text-slate-300"
                >
                  {copiedCurl ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  {copiedCurl ? pick("Copied cURL", "Đã chép cURL") : pick("Copy cURL", "Chép cURL")}
                </button>
              </div>
              <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs leading-relaxed text-slate-200 dark:bg-[#0B0E14]">
{`curl -X POST "${API_BASE_URL}/api/v1/docs/analyze" \\
  -H "Content-Type: application/json" \\
  -H "X-API-Key: ${revealedSecret.rawKey}" \\
  -d '{"repo_url":"https://github.com/octocat/Hello-World","branch":"master","commit_sha":null,"changed_files":[]}'`}
              </pre>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setRevealedSecret(null)}
                className="cursor-pointer rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
              >
                {pick("I saved this key, close", "Tôi đã lưu lại, đóng cửa sổ")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
