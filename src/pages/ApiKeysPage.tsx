import {
  Ban,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Pause,
  Play,
  Plus,
  RotateCw,
  Trash2,
} from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  Badge,
  Button,
  Cell,
  ConfirmDialog,
  CopyButton,
  DataTable,
  Dialog,
  EmptyState,
  Field,
  IconButton,
  Loading,
  Notice,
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
import type { ApiKeyItem, ApiKeyType, PortalProfile } from "@/types";

interface ApiKeysPageProps {
  token: string;
  profile: PortalProfile;
  onNotify: (msg: string, type?: "success" | "error") => void;
}

/** Created by the server for the Playground; the API rejects changes to it. */
function isDefaultKey(item: ApiKeyItem): boolean {
  return item.name === "Default" && item.key_type === "sandbox";
}

/** An email that wraps before the @ first, and anywhere else only when it still does not fit. */
function EmailText({ email }: { email: string }) {
  const at = email.lastIndexOf("@");
  return (
    <div className="min-w-24 [overflow-wrap:anywhere]">
      {email.slice(0, at)}
      <wbr />
      {email.slice(at)}
    </div>
  );
}

export function ApiKeysPage({ token, profile, onNotify }: ApiKeysPageProps) {
  const { dateLocale, pick } = useLanguage();
  const isAdmin = profile.role === "admin";
  const isViewer = profile.role === "viewer";
  const canViewAll = isAdmin;

  const keyTypeMeta: Record<
    ApiKeyType,
    { label: string; desc: string; defaultRpm: number; defaultQuota: number }
  > = {
    service: {
      label: pick("Service", "Service"),
      desc: pick(
        "For servers in production. Can start jobs and read results, with high limits.",
        "Dành cho server chạy thật. Tạo job và đọc kết quả, hạn mức cao."
      ),
      defaultRpm: 120,
      defaultQuota: 200,
    },
    sandbox: {
      label: pick("Sandbox", "Sandbox"),
      desc: pick(
        "For development and testing, with moderate limits.",
        "Dành cho phát triển và thử nghiệm, hạn mức vừa phải."
      ),
      defaultRpm: 30,
      defaultQuota: 25,
    },
    readonly: {
      label: pick("Read-only", "Chỉ đọc"),
      desc: pick(
        "Can read finished documentation but cannot start jobs.",
        "Đọc được tài liệu đã xong, không tạo được job mới."
      ),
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
  const [secretShown, setSecretShown] = useState(false);
  const [closeWarning, setCloseWarning] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<{
    kind: "rotate" | "revoke";
    item: ApiKeyItem;
  } | null>(null);

  /** Only the newest request may update the list; an older one can answer later. */
  const requestRef = useRef(0);

  const loadKeys = useCallback(async (silent = false) => {
    const requestId = ++requestRef.current;
    if (!silent) setLoading(true);
    try {
      const res = await portalApi.listKeys(token, scope);
      if (requestId === requestRef.current) setKeys(res.keys);
    } catch (err) {
      if (requestId !== requestRef.current) return;
      onNotify(
        describeError(err, pick, pick("Failed to load API keys.", "Không tải được danh sách API Key.")),
        "error"
      );
    } finally {
      if (requestId === requestRef.current) setLoading(false);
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

  function revealSecret(secret: { title: string; keyName: string; rawKey: string }) {
    setSecretShown(false);
    setCloseWarning(false);
    setRevealedSecret(secret);
  }

  // The secret cannot be shown again, so the first attempt to leave without copying only warns.
  function closeSecret() {
    if (!closeWarning) {
      setCloseWarning(true);
      return;
    }
    setRevealedSecret(null);
  }

  async function handleCreateKey(e: FormEvent) {
    e.preventDefault();
    if (!keyName.trim()) return;
    setCreating(true);
    setCreateError(null);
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
      revealSecret({
        title: pick("API key created", "Đã tạo API key"),
        keyName: res.key.name,
        rawKey: res.raw_key,
      });
      await loadKeys(true);
    } catch (err) {
      setCreateError(describeError(err, pick, pick("Unable to create API key.", "Không thể tạo API Key.")));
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
          : pick(`Resumed key "${item.name}".`, `Đã bật lại key "${item.name}".`)
      );
      await loadKeys(true);
    } catch (err) {
      onNotify(
        describeError(err, pick, pick("Status update failed.", "Cập nhật trạng thái thất bại.")),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRotate(item: ApiKeyItem) {
    setBusyId(item.id);
    try {
      const res = await portalApi.rotateKey(token, item.id);
      setPendingAction(null);
      revealSecret({
        title: pick("API key rotated", "Đã xoay API key"),
        keyName: res.key.name,
        rawKey: res.raw_key,
      });
      await loadKeys(true);
    } catch (err) {
      onNotify(
        describeError(err, pick, pick("Rotate failed.", "Xoay key thất bại.")),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleRevoke(item: ApiKeyItem) {
    setBusyId(item.id);
    try {
      await portalApi.revokeKey(token, item.id);
      setPendingAction(null);
      onNotify(pick(`Revoked key "${item.name}".`, `Đã thu hồi vĩnh viễn key "${item.name}".`));
      await loadKeys(true);
    } catch (err) {
      onNotify(
        describeError(err, pick, pick("Revoke failed.", "Thu hồi key thất bại.")),
        "error"
      );
    } finally {
      setBusyId(null);
    }
  }

  function statusBadge(item: ApiKeyItem) {
    if (item.revoked_at) {
      return (
        <Badge tone="bad" icon={Ban}>
          {pick("Revoked", "Đã thu hồi")}
        </Badge>
      );
    }
    if (item.expires_at && new Date(item.expires_at).getTime() < Date.now()) {
      return (
        <Badge tone="warn" icon={Clock}>
          {pick("Expired", "Hết hạn")}
        </Badge>
      );
    }
    return item.is_active ? (
      <Badge tone="ok" icon={CheckCircle2}>
        {pick("Active", "Hoạt động")}
      </Badge>
    ) : (
      <Badge icon={Pause}>{pick("Paused", "Tạm dừng")}</Badge>
    );
  }

  /** Names repeat, so a dialog also shows what sets this key apart. */
  function keyDetails(item: ApiKeyItem) {
    return [
      { label: "Key", value: <span className="font-mono">{item.key_prefix}••••</span> },
      { label: pick("Type", "Loại"), value: keyTypeMeta[item.key_type].label },
      ...(item.owner_email
        ? [{ label: pick("User", "Người dùng"), value: item.owner_email }]
        : []),
      {
        label: pick("Last used", "Dùng lần cuối"),
        value: item.last_used_at
          ? new Date(item.last_used_at).toLocaleString(dateLocale)
          : pick("Never", "Chưa dùng"),
      },
    ];
  }

  const createButton = (
    <Button variant="primary" icon={Plus} onClick={() => setCreateOpen(true)}>
      {pick("Create API key", "Tạo API key")}
    </Button>
  );

  const columns = {
    name: pick("Name", "Tên"),
    ...(scope === "all" ? { owner: pick("User", "Người dùng") } : {}),
    type: pick("Type", "Loại"),
    status: pick("Status", "Trạng thái"),
    limits: pick("Limits", "Hạn mức"),
    lastUsed: pick("Last used", "Dùng lần cuối"),
    ...(isViewer ? {} : { actions: pick("Actions", "Thao tác") }),
  };

  return (
    <div className={TABLE_PAGE}>
      <PageHeader
        title="API Keys"
        description={pick(
          "Give each app its own key, so you can limit, pause, or revoke one without affecting the others.",
          "Cấp cho mỗi ứng dụng một key riêng, để giới hạn, tạm dừng hoặc thu hồi mà không ảnh hưởng ứng dụng khác."
        )}
        actions={
          <>
            {canViewAll && (
              <Segmented
                label={pick("Keys shown", "Phạm vi key")}
                value={scope}
                onChange={setScope}
                options={[
                  { id: "all", label: pick("Everyone", "Tất cả") },
                  { id: "mine", label: pick("Mine", "Của tôi") },
                ]}
              />
            )}
            <RefreshButton loading={loading} onClick={() => void loadKeys()} />
            {!isViewer && createButton}
          </>
        }
      />

      {isViewer && (
        <Notice tone="warn" title={pick("Your account is view-only", "Tài khoản của bạn chỉ được xem")}>
          {pick(
            "Ask an admin to change your role to Developer to create keys.",
            "Hãy nhờ Admin đổi vai trò sang Developer để tạo key."
          )}
        </Notice>
      )}

      <Panel className={TABLE_PANEL}>
        {loading ? (
          <Loading>{pick("Loading API keys...", "Đang tải API key...")}</Loading>
        ) : keys.length === 0 ? (
          <EmptyState
            title={pick("No API keys yet", "Chưa có API key nào")}
            body={
              isViewer
                ? undefined
                : pick(
                    "Create a key to call the API from your app or try it in the Playground.",
                    "Tạo một key để gọi API từ ứng dụng hoặc thử trong Playground."
                  )
            }
            action={!isViewer && createButton}
          />
        ) : (
          <DataTable label="API Keys" columns={Object.values(columns)}>
            {keys.map((item, i) => {
              const isBusy = busyId === item.id;
              return (
                <Row key={item.id} index={i}>
                  <Cell>
                    <div className="font-medium break-words">{item.name}</div>
                    <div className="mt-0.5 font-mono text-[13px] text-faint">
                      {item.key_prefix}••••
                    </div>
                  </Cell>
                  {scope === "all" && (
                    <Cell label={columns.owner}>
                      {item.owner_email ? (
                        <EmailText email={item.owner_email} />
                      ) : (
                        <span className="text-faint">{pick("Unknown user", "Không rõ")}</span>
                      )}
                    </Cell>
                  )}
                  <Cell label={columns.type}>
                    <div>{keyTypeMeta[item.key_type].label}</div>
                    <div className="mt-0.5 text-[13px] text-faint">
                      {item.scopes
                        .map((scopeId) =>
                          scopeId === "docs:analyze"
                            ? pick("start jobs", "tạo job")
                            : pick("read docs", "đọc tài liệu")
                        )
                        .join(", ")}
                    </div>
                  </Cell>
                  <Cell label={columns.status}>
                    {statusBadge(item)}
                    {item.expires_at && !item.revoked_at && (
                      <div className="mt-1 font-mono text-[13px] text-faint tabular-nums">
                        {pick("Until", "Đến")} {new Date(item.expires_at).toLocaleDateString(dateLocale)}
                      </div>
                    )}
                  </Cell>
                  <Cell label={columns.limits}>
                    <div className="font-mono text-[13px] tabular-nums">
                      {item.rate_limit_per_min} {pick("requests/min", "request/phút")}
                    </div>
                    <div className="mt-0.5 font-mono text-[13px] text-faint tabular-nums">
                      {item.daily_job_quota > 0
                        ? `${item.daily_job_quota} ${pick("jobs/day", "job/ngày")}`
                        : item.scopes.includes("docs:analyze")
                          ? pick("No daily job limit", "Không giới hạn job/ngày")
                          : pick("Cannot start jobs", "Không tạo được job")}
                    </div>
                  </Cell>
                  <Cell label={columns.lastUsed}>
                    <span className="font-mono text-[13px] text-soft tabular-nums">
                      {item.last_used_at
                        ? new Date(item.last_used_at).toLocaleString(dateLocale)
                        : pick("Never", "Chưa dùng")}
                    </span>
                  </Cell>
                  {!isViewer && (
                    <Cell label={columns.actions}>
                      {item.revoked_at ? (
                        <span className="text-faint">{pick("None", "Không có")}</span>
                      ) : (
                        <div className="-my-2 -ml-3 flex">
                          <IconButton
                            label={
                              item.is_active
                                ? pick(`Pause ${item.name}`, `Tạm dừng ${item.name}`)
                                : pick(`Resume ${item.name}`, `Bật lại ${item.name}`)
                            }
                            tooltip={item.is_active ? pick("Pause", "Tạm dừng") : pick("Resume", "Bật lại")}
                            icon={item.is_active ? Pause : Play}
                            disabled={isBusy || isDefaultKey(item)}
                            onClick={() => void handleToggleActive(item)}
                          />
                          <IconButton
                            label={pick(`Rotate ${item.name}`, `Xoay ${item.name}`)}
                            tooltip={pick("Rotate", "Xoay")}
                            icon={RotateCw}
                            disabled={isBusy || isDefaultKey(item)}
                            onClick={() => setPendingAction({ kind: "rotate", item })}
                          />
                          <IconButton
                            label={pick(`Revoke ${item.name}`, `Thu hồi ${item.name}`)}
                            tooltip={pick("Revoke", "Thu hồi")}
                            icon={Trash2}
                            tone="danger"
                            disabled={isBusy || isDefaultKey(item)}
                            onClick={() => setPendingAction({ kind: "revoke", item })}
                          />
                        </div>
                      )}
                    </Cell>
                  )}
                </Row>
              );
            })}
          </DataTable>
        )}
      </Panel>

      <AnimatePresence>
        {pendingAction?.kind === "rotate" && (
          <ConfirmDialog
            key="rotate"
            icon={RotateCw}
            title={pick(`Rotate "${pendingAction.item.name}"?`, `Xoay key "${pendingAction.item.name}"?`)}
            body={pick(
              "The current key stops working immediately. You get a new one, shown only once, to put in your app.",
              "Key hiện tại ngừng hoạt động ngay. Bạn sẽ nhận key mới, chỉ hiện một lần, để thay vào ứng dụng."
            )}
            details={keyDetails(pendingAction.item)}
            confirmLabel={pick("Rotate key", "Xoay key")}
            busy={busyId === pendingAction.item.id}
            onCancel={() => setPendingAction(null)}
            onConfirm={() => void handleRotate(pendingAction.item)}
          />
        )}
        {pendingAction?.kind === "revoke" && (
          <ConfirmDialog
            key="revoke"
            danger
            icon={Trash2}
            title={pick(`Revoke "${pendingAction.item.name}"?`, `Thu hồi key "${pendingAction.item.name}"?`)}
            body={pick(
              "Every app using this key loses access immediately. This cannot be undone.",
              "Mọi ứng dụng đang dùng key này mất quyền truy cập ngay. Không thể hoàn tác."
            )}
            details={keyDetails(pendingAction.item)}
            confirmLabel={pick("Revoke key", "Thu hồi key")}
            busy={busyId === pendingAction.item.id}
            onCancel={() => setPendingAction(null)}
            onConfirm={() => void handleRevoke(pendingAction.item)}
          />
        )}

        {createOpen && (
          <Dialog
            key="create"
            title={pick("Create API key", "Tạo API key")}
            onClose={() => {
              setCreateOpen(false);
              setCreateError(null);
            }}
          >
            <form onSubmit={handleCreateKey} className="space-y-5">
              <Field
                label={pick("Name", "Tên")}
                hint={pick(
                  "Name the app that will use it, for example “Search service”.",
                  "Đặt theo ứng dụng sẽ dùng, ví dụ “Dịch vụ tìm kiếm”."
                )}
              >
                {({ id, describedBy }) => (
                  <input
                    id={id}
                    aria-describedby={describedBy}
                    data-autofocus
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    className="field"
                  />
                )}
              </Field>

              <fieldset>
                <legend className="mb-1.5 text-sm font-medium">{pick("Type", "Loại")}</legend>
                <div className="overflow-hidden border border-line">
                  {(["service", "sandbox", "readonly"] as ApiKeyType[]).map((t) => {
                    const locked = t === "service" && !isAdmin;
                    return (
                      <label
                        key={t}
                        className={`flex items-start gap-3 border-t border-line p-3 first:border-t-0 ${
                          locked
                            ? "cursor-not-allowed bg-sunken text-faint"
                            : keyType === t
                              ? "bg-accent-soft"
                              : "cursor-pointer hover:bg-sunken"
                        }`}
                      >
                        <input
                          type="radio"
                          name="keyType"
                          disabled={locked}
                          checked={keyType === t}
                          onChange={() => handleSelectType(t)}
                          className="mt-1 h-4 w-4 accent-accent"
                        />
                        <span className="text-sm">
                          <span className="font-medium">
                            {keyTypeMeta[t].label}
                            {locked && ` (${pick("admins only", "chỉ Admin")})`}
                          </span>
                          <span className="mt-0.5 block text-[13px] leading-relaxed text-soft">
                            {keyTypeMeta[t].desc}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {isAdmin && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={pick("Requests per minute", "Request mỗi phút")}>
                    {({ id }) => (
                      <input
                        id={id}
                        type="number"
                        min={1}
                        max={1000}
                        value={rateLimit}
                        onChange={(e) => setRateLimit(Number(e.target.value))}
                        className="field tabular-nums"
                      />
                    )}
                  </Field>
                  <Field label={pick("Jobs per day", "Job mỗi ngày")}>
                    {({ id }) => (
                      <input
                        id={id}
                        type="number"
                        min={0}
                        max={10000}
                        value={dailyQuota}
                        onChange={(e) => setDailyQuota(Number(e.target.value))}
                        className="field tabular-nums"
                      />
                    )}
                  </Field>
                </div>
              )}

              <Field
                label={pick("Expires after (days)", "Hết hạn sau (ngày)")}
                hint={pick("Leave empty for no expiry.", "Để trống nếu không giới hạn thời gian.")}
              >
                {({ id, describedBy }) => (
                  <input
                    id={id}
                    aria-describedby={describedBy}
                    type="number"
                    min={1}
                    max={3650}
                    value={expiresDays}
                    onChange={(e) => setExpiresDays(e.target.value)}
                    className="field tabular-nums"
                  />
                )}
              </Field>

              <AnimatePresence>
                {createError && <Notice tone="bad">{createError}</Notice>}
              </AnimatePresence>

              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  onClick={() => {
                    setCreateOpen(false);
                    setCreateError(null);
                  }}
                >
                  {pick("Cancel", "Hủy")}
                </Button>
                <Button type="submit" variant="primary" busy={creating}>
                  {pick("Create API key", "Tạo API key")}
                </Button>
              </div>
            </form>
          </Dialog>
        )}

        {revealedSecret && (
          <Dialog
            key="secret"
            title={revealedSecret.title}
            onClose={closeSecret}
            // The first click outside only warns; a stray second one must not lose the key.
            dismissOnBackdrop={!closeWarning}
            className="max-w-2xl"
          >
            <div className="space-y-5">
              <p className="text-sm leading-relaxed text-soft">
                {pick(
                  `Copy the key "${revealedSecret.keyName}" now and store it somewhere safe. It is shown only once.`,
                  `Hãy chép key "${revealedSecret.keyName}" ngay và lưu ở nơi an toàn. Key chỉ hiện một lần.`
                )}
              </p>

              <div className="flex items-center gap-3 border border-line bg-code py-2 pr-2 pl-4 text-code-ink">
                <code className="min-w-0 flex-1 font-mono text-[13px] break-all">
                  {secretShown
                    ? revealedSecret.rawKey
                    : // Same length as the key, so showing it does not move anything.
                      revealedSecret.rawKey.slice(0, 11) + "•".repeat(revealedSecret.rawKey.length - 11)}
                </code>
                <div className="flex shrink-0">
                  <button
                    type="button"
                    aria-label={secretShown ? pick("Hide key", "Ẩn key") : pick("Show key", "Hiện key")}
                    title={secretShown ? pick("Hide key", "Ẩn key") : pick("Show key", "Hiện key")}
                    onClick={() => setSecretShown((shown) => !shown)}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md hover:bg-white/10"
                  >
                    {secretShown ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                  <CopyButton
                    iconOnly
                    text={revealedSecret.rawKey}
                    label={pick("Copy key", "Chép key")}
                    onCopied={() => {
                      setRevealedSecret(null);
                      onNotify(pick("Key copied.", "Đã chép key."));
                    }}
                    className="cursor-pointer hover:bg-white/10"
                  />
                </div>
              </div>

              <AnimatePresence>
                {closeWarning && (
                  <Notice tone="warn" title={pick("You have not copied the key", "Bạn chưa chép key")}>
                    {pick(
                      "Once closed, it cannot be shown again. Close again to continue anyway.",
                      "Sau khi đóng sẽ không xem lại được. Bấm đóng lần nữa nếu vẫn muốn tiếp tục."
                    )}
                  </Notice>
                )}
              </AnimatePresence>
            </div>
          </Dialog>
        )}
      </AnimatePresence>
    </div>
  );
}
