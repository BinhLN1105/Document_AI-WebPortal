import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Loader2, RotateCw, Trash2, X } from "lucide-react";
import { useEffect, type ReactNode } from "react";

export type ConfirmDialogTone = "danger" | "warning" | "info";

interface ConfirmDialogProps {
  open: boolean;
  tone?: ConfirmDialogTone;
  icon?: ReactNode;
  title: string;
  description: ReactNode;
  details?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const TONE_STYLES: Record<
  ConfirmDialogTone,
  {
    iconWrap: string;
    confirmBtn: string;
    borderAccent: string;
  }
> = {
  danger: {
    iconWrap:
      "bg-rose-100 text-rose-600 ring-1 ring-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30",
    confirmBtn:
      "bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-500/40 dark:bg-rose-500 dark:hover:bg-rose-600",
    borderAccent: "border-rose-200/70 dark:border-rose-500/25",
  },
  warning: {
    iconWrap:
      "bg-amber-100 text-amber-700 ring-1 ring-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30",
    confirmBtn:
      "bg-amber-600 text-white hover:bg-amber-700 focus-visible:ring-amber-500/40 dark:bg-amber-500 dark:text-slate-950 dark:hover:bg-amber-400",
    borderAccent: "border-amber-200/70 dark:border-amber-500/25",
  },
  info: {
    iconWrap:
      "bg-indigo-100 text-indigo-600 ring-1 ring-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30",
    confirmBtn:
      "bg-slate-900 text-white hover:bg-slate-800 focus-visible:ring-slate-500/40 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200",
    borderAccent: "border-slate-200 dark:border-white/[0.1]",
  },
};

export function ConfirmDialog({
  open,
  tone = "danger",
  icon,
  title,
  description,
  details,
  confirmLabel,
  cancelLabel,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !loading) {
        onCancel();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onCancel]);

  const styles = TONE_STYLES[tone];

  const defaultIcon =
    tone === "danger" ? (
      <Trash2 className="h-5 w-5" />
    ) : tone === "warning" ? (
      <RotateCw className="h-5 w-5" />
    ) : (
      <AlertTriangle className="h-5 w-5" />
    );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={() => {
            if (!loading) onCancel();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border bg-white p-6 shadow-2xl dark:bg-[#161B26] ${styles.borderAccent}`}
          >
            <div className="flex items-start gap-3.5">
              <div className={`shrink-0 rounded-xl p-2.5 ${styles.iconWrap}`}>
                {icon ?? defaultIcon}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h2
                    id="confirm-dialog-title"
                    className="text-base font-bold leading-snug text-slate-900 dark:text-white"
                  >
                    {title}
                  </h2>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={onCancel}
                    aria-label={cancelLabel}
                    className="-mr-1 -mt-1 shrink-0 cursor-pointer rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40 dark:hover:bg-white/[0.08] dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                  {description}
                </div>
              </div>
            </div>

            {details && (
              <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-white/[0.08] dark:bg-[#11151E]">
                {details}
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={onCancel}
                className="cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-white/[0.12] dark:bg-transparent dark:text-slate-200 dark:hover:bg-white/[0.06]"
              >
                {cancelLabel}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void onConfirm()}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs transition-colors focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60 ${styles.confirmBtn}`}
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
