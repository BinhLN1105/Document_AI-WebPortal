import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Cell, CopyButton, DataTable, IconButton, Panel, Row, TABLE_PANEL } from "@/components/portal-kit";
import { useLanguage } from "@/lib/i18n";
import type { PortalAuditLog } from "@/types";

/** Same width at which index.css turns table rows into cards. */
const SIDE_PANEL_MIN_WIDTH = 900;
const SIDE_PANEL_WIDTH = 340;
/** The corner marks sit just outside the frame; this keeps the sliding panel from cutting them. */
const MARK_ROOM = 3;
const SLIDE = { duration: 0.28, ease: [0.22, 1, 0.36, 1] } as const;

type Pick = ReturnType<typeof useLanguage>["pick"];

function fieldName(key: string, pick: Pick): string {
  const names: Record<string, string> = {
    name: pick("Key name", "Tên key"),
    key_type: pick("Key type", "Loại key"),
    source: pick("Created from", "Tạo từ"),
    previous_key_id: pick("Replaced key", "Key bị thay"),
    is_active: pick("Active", "Hoạt động"),
    expires_at: pick("Expires", "Hết hạn"),
    role: pick("Role", "Vai trò"),
  };
  return names[key] ?? key;
}

function fieldValue(key: string, value: unknown, pick: Pick, dateLocale: string): string {
  if (value === null || value === undefined || value === "") return pick("Not set", "Không đặt");
  if (typeof value === "boolean") return value ? pick("Yes", "Có") : pick("No", "Không");
  if (key.endsWith("_at") && typeof value === "string" && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toLocaleString(dateLocale);
  }
  return typeof value === "object" ? JSON.stringify(value, null, 2) : String(value);
}

function LogDetails({ log }: { log: PortalAuditLog }) {
  const { dateLocale, pick } = useLanguage();
  const entries = Object.entries(log.details ?? {});

  return (
    <div className="space-y-4 text-sm">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] text-faint">
            {pick("Target ID", "ID đối tượng")} ({log.target_type})
          </span>
          <CopyButton text={log.target_id} />
        </div>
        <p className="mt-1 font-mono text-[13px] break-all">{log.target_id}</p>
      </div>
      {entries.length > 0 ? (
        <dl className="space-y-3 border-t border-line pt-4">
          {entries.map(([key, value]) => (
            <div key={key}>
              <dt className="text-[13px] text-faint">{fieldName(key, pick)}</dt>
              <dd className="mt-0.5 break-words whitespace-pre-wrap">
                {fieldValue(key, value, pick, dateLocale)}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="border-t border-line pt-4 text-soft">
          {pick("Nothing else was recorded.", "Không ghi thêm thông tin nào.")}
        </p>
      )}
    </div>
  );
}

export function AuditLogTable({ logs }: { logs: PortalAuditLog[] }) {
  const { dateLocale, pick } = useLanguage();
  const detailId = useId();
  const hostRef = useRef<HTMLDivElement>(null);
  const [wide, setWide] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = logs.find((log) => log.id === selectedId) ?? null;
  const isOpen = selected !== null;

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => setWide(host.clientWidth > SIDE_PANEL_MIN_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  function close() {
    // The close button is about to disappear: hand focus back to the row.
    hostRef.current
      ?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')
      ?.focus({ preventScroll: true });
    setSelectedId(null);
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Menus and dialogs above the page handle their own Escape first.
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return;
      close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const columns = {
    action: pick("Action", "Hành động"),
    actor: pick("Who", "Người thực hiện"),
    target: pick("Target", "Đối tượng"),
    time: pick("When", "Thời gian"),
  };

  return (
    <div ref={hostRef} className="data-table-host lg:flex lg:min-h-0 lg:flex-col">
      {/* Two columns of one height; in each, the frame is as tall as its content up to that. */}
      <div className="flex lg:min-h-0">
        <div className="min-w-0 flex-1 lg:flex lg:min-h-0 lg:flex-col">
          <Panel className={TABLE_PANEL}>
            <DataTable label={pick("Audit log", "Nhật ký")} columns={Object.values(columns)}>
              {logs.map((log, i) => {
                const active = log.id === selectedId;
                return (
                  <Row key={log.id} index={i} selected={active}>
                    <Cell>
                      <button
                        type="button"
                        aria-expanded={active}
                        aria-controls={active ? detailId : undefined}
                        onClick={() => setSelectedId(active ? null : log.id)}
                        className="rounded text-left font-mono text-[13px] font-medium break-all after:absolute after:inset-0"
                      >
                        {log.action}
                      </button>
                    </Cell>
                    <Cell label={columns.actor}>
                      <span className="break-all">{log.actor_email}</span>
                    </Cell>
                    <Cell label={columns.target}>
                      <span className="font-mono text-[13px] break-all text-soft">
                        {log.target_type}:{log.target_id.slice(0, 12)}
                      </span>
                    </Cell>
                    <Cell label={columns.time}>
                      <span className="font-mono text-[13px] text-soft tabular-nums">
                        {new Date(log.created_at).toLocaleString(dateLocale)}
                      </span>
                    </Cell>
                    {!wide && (
                      <td role="cell" className="audit-inline">
                        <AnimatePresence initial={false}>
                          {active && (
                            <motion.div
                              id={detailId}
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              transition={SLIDE}
                              className="relative z-[1] overflow-hidden"
                            >
                              <div className="framed mx-4 my-2 border border-line bg-surface p-4">
                                <LogDetails log={log} />
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </td>
                    )}
                  </Row>
                );
              })}
            </DataTable>
          </Panel>
        </div>

        <AnimatePresence initial={false}>
          {wide && selected && (
            <motion.aside
              key="detail"
              id={detailId}
              aria-label={pick("Entry details", "Chi tiết bản ghi")}
              initial={{ width: 0, marginRight: 0, opacity: 0 }}
              animate={{ width: SIDE_PANEL_WIDTH + MARK_ROOM, marginRight: -MARK_ROOM, opacity: 1 }}
              exit={{ width: 0, marginRight: 0, opacity: 0 }}
              transition={SLIDE}
              style={{ marginBlock: -MARK_ROOM }}
              className="flex shrink-0 flex-col overflow-hidden"
            >
              <div
                style={{ width: SIDE_PANEL_WIDTH + MARK_ROOM, padding: MARK_ROOM, paddingLeft: 16 }}
                className="flex min-h-0 flex-col"
              >
                <div className="framed flex min-h-0 flex-col border border-line bg-surface">
                  <div className="min-h-0 overflow-y-auto">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={selected.id}
                        initial={{ opacity: 0, x: 16 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -8 }}
                        transition={{ duration: 0.14 }}
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-line py-2 pr-2 pl-4">
                          <h2 className="py-1.5 font-mono text-sm font-semibold break-all">
                            {selected.action}
                          </h2>
                          <IconButton label={pick("Close", "Đóng")} icon={X} onClick={close} />
                        </div>
                        <div className="p-4">
                          <LogDetails log={selected} />
                        </div>
                      </motion.div>
                    </AnimatePresence>
                </div>
                </div>
              </div>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
