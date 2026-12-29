import {
  AlertCircle,
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Info,
  Loader2,
  RefreshCw,
  X,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useIsPresent } from "motion/react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type TdHTMLAttributes,
} from "react";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import type { JobStatus } from "@/types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge as UiBadge } from "@/components/ui/badge";
import { Button as UiButton } from "@/components/ui/button";
import { Dialog as UiDialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** Product-level components built on the shadcn/ui parts in ./ui. Pages import from here. */

const BUTTON_VARIANTS = {
  primary: "default",
  secondary: "outline",
  danger: "destructive",
  "danger-solid": "destructive-solid",
  ghost: "ghost",
} as const;

interface ButtonProps extends ComponentProps<"button"> {
  variant?: keyof typeof BUTTON_VARIANTS;
  size?: "sm" | "md";
  icon?: LucideIcon;
  busy?: boolean;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon: Icon,
  busy = false,
  children,
  disabled,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <UiButton
      type={type}
      disabled={disabled || busy}
      variant={BUTTON_VARIANTS[variant]}
      size={size === "sm" ? "sm" : "default"}
      {...rest}
    >
      {busy ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        Icon && <Icon className="h-4 w-4" aria-hidden="true" />
      )}
      {children}
    </UiButton>
  );
}

interface IconButtonProps extends ComponentProps<"button"> {
  label: string;
  /** Shorter text for the tooltip, where the row already shows what the button acts on. */
  tooltip?: string;
  icon: LucideIcon;
  tone?: "default" | "danger";
}

/** Icon-only button; the label names it for screen readers and, unless `tooltip` is set, on hover. */
export function IconButton({ label, tooltip = label, icon: Icon, tone = "default", ...rest }: IconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <UiButton
          type="button"
          aria-label={label}
          variant={tone === "danger" ? "ghost-destructive" : "ghost"}
          size="icon"
          {...rest}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </UiButton>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function RefreshButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  const { pick } = useLanguage();
  return (
    <Button onClick={onClick} disabled={loading}>
      <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
      {pick("Refresh", "Làm mới")}
    </Button>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ id: T; label: ReactNode }>;
  onChange: (next: T) => void;
}) {
  const thumbId = useId();
  return (
    <ToggleGroup
      type="single"
      aria-label={label}
      value={value}
      // Radix reports "" when the pressed item is pressed again; one option always stays on.
      onValueChange={(next) => next && onChange(next as T)}
      className="rounded-lg border border-line bg-surface p-[3px]"
    >
      {options.map((opt) => (
        <ToggleGroupItem
          key={opt.id}
          value={opt.id}
          className={value === opt.id ? "text-accent" : "text-soft hover:text-ink"}
        >
          {value === opt.id && (
            <motion.span
              layoutId={thumbId}
              aria-hidden="true"
              className="absolute inset-0 rounded-md bg-accent-soft"
            />
          )}
          <span className="relative">{opt.label}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export type Tone = "ok" | "bad" | "warn" | "info" | "neutral";

/** Order in which the outer dots of a 3×3 grid light up; the centre stays dim. */
const LOADER_RING = [0, 1, 2, 5, 8, 7, 6, 3];

/** Dot-matrix activity mark for work that is still running. */
export function PixelLoader({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" fill="currentColor" aria-hidden="true" className="shrink-0">
      <rect x="5" y="5" width="4" height="4" opacity="0.3" />
      {LOADER_RING.map((cell, i) => (
        <rect
          key={cell}
          x={(cell % 3) * 5}
          y={Math.floor(cell / 3) * 5}
          width="4"
          height="4"
          className="pixel"
          style={{ animationDuration: "1.1s", animationDelay: `${(i / LOADER_RING.length) * 1.1 - 1.1}s` }}
        />
      ))}
    </svg>
  );
}

export function Badge({
  tone = "neutral",
  icon: Icon,
  running = false,
  children,
}: {
  tone?: Tone;
  icon?: LucideIcon;
  running?: boolean;
  children: ReactNode;
}) {
  return (
    <UiBadge variant={tone}>
      {running && <PixelLoader />}
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
      {children}
    </UiBadge>
  );
}

export function JobStatusBadge({ status }: { status: JobStatus }) {
  const { pick } = useLanguage();
  if (status === "done") {
    return (
      <Badge tone="ok" icon={CheckCircle2}>
        {pick("Completed", "Hoàn tất")}
      </Badge>
    );
  }
  if (status === "failed") {
    return (
      <Badge tone="bad" icon={XCircle}>
        {pick("Failed", "Thất bại")}
      </Badge>
    );
  }
  return (
    <Badge tone="info" running>
      {pick("Running", "Đang chạy")}
    </Badge>
  );
}

export function ProgressBar({ percent, label }: { percent: number; label: string }) {
  const value = Math.min(100, Math.max(0, Math.round(percent)));
  return <Progress value={value} aria-label={label} />;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    // Stays in place on wide screens while the content below scrolls under it. The negative
    // margins cover the page padding and the corner marks that stick out of each panel.
    <div className="flex flex-col gap-4 lg:sticky lg:top-0 lg:z-10 lg:-mx-1 lg:-mt-8 lg:mb-1 lg:bg-ground lg:px-1 lg:pt-8 lg:pb-5 xl:flex-row xl:items-end xl:justify-between">
      <div className="max-w-2xl">
        <h1 className="text-[32px] leading-tight font-medium tracking-tight">{title}</h1>
        <p className="mt-1.5 text-[15px] leading-relaxed text-soft">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * For a page that is mostly one table. On wide screens the page is as tall as the space it has
 * (the window less the header, the status bar, and the page padding), so the rows scroll inside
 * a TABLE_PANEL while everything around them stays in place.
 */
export const TABLE_PAGE = "space-y-6 lg:flex lg:h-[calc(100dvh-10rem)] lg:min-h-[24rem] lg:flex-col";
export const TABLE_PANEL = "lg:flex lg:min-h-0 lg:flex-col";

export function Panel({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("framed border border-line bg-surface", className)}
    >
      {children}
    </motion.section>
  );
}

/** Spinning circle with a short line saying what is on its way. */
export function Loading({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center justify-center gap-2.5 px-6 py-16 text-sm text-soft",
        className
      )}
    >
      <Loader2 className="h-5 w-5 shrink-0 animate-spin text-accent" aria-hidden="true" />
      {children}
    </div>
  );
}

/** Grey bar standing where a value will be, so the page keeps its shape while it loads. */
export function Placeholder({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("block animate-pulse rounded-sm bg-line-strong/30 motion-reduce:animate-none", className)}
    />
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <p className="text-base font-semibold">{title}</p>
      {body && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-soft">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const NOTICE_TONES: Record<Tone, string> = {
  ok: "bg-ok-soft text-ok",
  bad: "bg-bad-soft text-bad",
  warn: "bg-warn-soft text-warn",
  info: "bg-accent-soft text-accent",
  neutral: "bg-sunken text-soft",
};

const NOTICE_ICONS: Record<Tone, LucideIcon> = {
  ok: CheckCircle2,
  bad: AlertCircle,
  warn: AlertTriangle,
  info: Info,
  neutral: Info,
};

export function Notice({
  tone,
  title,
  children,
  action,
}: {
  tone: Tone;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = NOTICE_ICONS[tone];
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      role={tone === "bad" ? "alert" : "status"}
      className={`flex items-start gap-3 border-l-2 border-current px-4 py-3 text-sm leading-relaxed ${NOTICE_TONES[tone]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="break-words text-ink">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </motion.div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({ id, describedBy: hint ? hintId : undefined })}
      {hint && (
        <p id={hintId} className="mt-1.5 text-[13px] leading-relaxed text-faint">
          {hint}
        </p>
      )}
    </div>
  );
}

export function CopyButton({
  text,
  label,
  onCopied,
  iconOnly = false,
  className = "",
}: {
  text: string;
  label?: string;
  onCopied?: () => void;
  /** Hides the label visually; screen readers and the tooltip still have it. */
  iconOnly?: boolean;
  className?: string;
}) {
  const { pick } = useLanguage();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
      onCopied?.();
    } catch {
      setState("failed");
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }

  const Icon = state === "copied" ? Check : state === "failed" ? Ban : Copy;
  return (
    <button
      type="button"
      title={iconOnly ? (label ?? pick("Copy", "Chép")) : undefined}
      onClick={() => void copy()}
      className={`inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-md ${iconOnly ? "min-w-9 justify-center" : "px-3"} text-[13px] font-medium transition-[color,background-color,transform] duration-150 active:scale-[0.97] ${className}`}
    >
      <Icon className={iconOnly ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden="true" />
      <span aria-live="polite" className={iconOnly ? "sr-only" : undefined}>
        {state === "copied"
          ? pick("Copied", "Đã chép")
          : state === "failed"
            ? pick("Copy blocked", "Không chép được")
            : (label ?? pick("Copy", "Chép"))}
      </span>
    </button>
  );
}

export function CodeBlock({
  title,
  code,
  copyText,
  wrap = false,
}: {
  title: ReactNode;
  code: string;
  copyText?: string;
  wrap?: boolean;
}) {
  return (
    <div className="min-w-0 overflow-hidden border border-line bg-code text-code-ink">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-code-raised px-3 py-1.5">
        <div className="min-w-0 text-[13px] font-medium">{title}</div>
        <CopyButton text={copyText ?? code} className="hover:bg-white/10" />
      </div>
      <pre
        tabIndex={0}
        className={`overflow-x-auto p-4 font-mono text-[13px] leading-6 ${
          wrap ? "break-all whitespace-pre-wrap" : ""
        }`}
      >
        {code}
      </pre>
    </div>
  );
}

/** Remembers what had focus before a dialog opened and hands it back once the dialog is gone. */
function useReturnFocus() {
  const [opener] = useState(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null
  );
  return (event: Event) => {
    event.preventDefault();
    // Another dialog may have opened while this one was closing.
    if (!document.querySelector('[role$="dialog"][data-state="open"]')) opener?.focus();
  };
}

/** Focuses the control marked data-autofocus, or the dialog itself. */
function focusInitial(event: Event) {
  event.preventDefault();
  const content = event.currentTarget;
  if (!(content instanceof HTMLElement)) return;
  (content.querySelector<HTMLElement>("[data-autofocus]") ?? content).focus();
}

/** Render inside <AnimatePresence> so closing can animate. */
export function Dialog({
  title,
  onClose,
  children,
  className,
  hideHeader = false,
  dismissOnBackdrop = true,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
  hideHeader?: boolean;
  dismissOnBackdrop?: boolean;
}) {
  const { pick } = useLanguage();
  const open = useIsPresent();
  const returnFocus = useReturnFocus();

  return (
    <UiDialog open={open} onOpenChange={(next) => !next && open && onClose()}>
      <DialogContent
        aria-describedby={undefined}
        onOpenAutoFocus={focusInitial}
        onCloseAutoFocus={returnFocus}
        onInteractOutside={(e) => {
          const onToast = e.target instanceof Element && e.target.closest("[data-sonner-toaster]");
          if (!dismissOnBackdrop || onToast) e.preventDefault();
        }}
        className={className}
      >
        {hideHeader ? (
          <>
            <DialogTitle className="sr-only">{title}</DialogTitle>
            {children}
          </>
        ) : (
          <div className="p-5 sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-4">
              <DialogTitle className="pt-1.5 text-xl font-semibold tracking-tight">{title}</DialogTitle>
              <IconButton label={pick("Close", "Đóng")} icon={X} onClick={onClose} />
            </div>
            {children}
          </div>
        )}
      </DialogContent>
    </UiDialog>
  );
}

/** Menu panel from the left edge. Render inside <AnimatePresence>. */
export function SideSheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const open = useIsPresent();
  const returnFocus = useReturnFocus();
  return (
    <Sheet open={open} onOpenChange={(next) => !next && open && onClose()}>
      <SheetContent
        aria-describedby={undefined}
        onOpenAutoFocus={focusInitial}
        onCloseAutoFocus={returnFocus}
      >
        <SheetTitle className="sr-only">{title}</SheetTitle>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/** Render inside <AnimatePresence>. Closes with a button or Esc, not by clicking outside. */
export function ConfirmDialog({
  title,
  body,
  icon: Icon,
  details,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  icon: LucideIcon;
  /** Facts that tell the item apart from others with the same name. */
  details: Array<{ label: string; value: ReactNode }>;
  confirmLabel: string;
  danger?: boolean;
  /** While the action runs, the dialog stays open and cannot be dismissed. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { pick } = useLanguage();
  const open = useIsPresent();
  const returnFocus = useReturnFocus();
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && open && !busy && onCancel()}>
      <AlertDialogContent onCloseAutoFocus={returnFocus}>
        <div className="p-5 sm:p-6">
          <div className="flex items-start gap-4">
            <span
              aria-hidden="true"
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                danger ? "bg-bad-soft text-bad" : "bg-accent-soft text-accent"
              )}
            >
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <AlertDialogTitle className="text-lg leading-snug font-semibold tracking-tight [overflow-wrap:anywhere]">
                {title}
              </AlertDialogTitle>
              <AlertDialogDescription className="mt-1.5 text-sm leading-relaxed text-soft">
                {body}
              </AlertDialogDescription>
            </div>
          </div>
          <dl className="mt-5 border border-line bg-sunken px-4 text-[13px]">
            {details.map((item) => (
              <div
                key={item.label}
                className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3 border-t border-line py-2.5 first:border-t-0"
              >
                <dt className="text-soft">{item.label}</dt>
                <dd className="[overflow-wrap:anywhere]">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t border-line px-5 py-4 sm:flex sm:justify-end sm:px-6">
          <AlertDialogCancel asChild>
            <Button disabled={busy}>{pick("Cancel", "Hủy")}</Button>
          </AlertDialogCancel>
          <Button variant={danger ? "danger-solid" : "primary"} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Rows come in from above: from below they would briefly make their table scroll.
const rowMotion = (index: number) => ({
  initial: { opacity: 0, y: -8 },
  animate: { opacity: 1, y: 0, transition: { delay: Math.min(index, 6) * 0.04 } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
});

/**
 * Table that turns each row into a labelled card when its container is
 * narrower than 900px. Children are keyed <Row>s: only rows that are new or
 * gone animate, so a background refresh stays still.
 */
export function DataTable({
  label,
  columns,
  children,
}: {
  label: string;
  columns: string[];
  children: ReactNode;
}) {
  return (
    <Table aria-label={label}>
      <TableHeader>
        <tr role="row">
          {columns.map((col) => (
            <TableHead key={col}>{col}</TableHead>
          ))}
        </tr>
      </TableHeader>
      <TableBody>
        <AnimatePresence>{children}</AnimatePresence>
      </TableBody>
    </Table>
  );
}

export function Row({
  index,
  running = false,
  selected = false,
  children,
}: {
  index: number;
  running?: boolean;
  selected?: boolean;
  children: ReactNode;
}) {
  return (
    <TableRow
      {...rowMotion(index)}
      className={cn(
        "transition-colors duration-150 hover:bg-sunken",
        running && "job-running",
        selected && "bg-sunken shadow-[inset_2px_0_0_var(--accent)]"
      )}
    >
      {children}
    </TableRow>
  );
}

/** List item with the same entrance and exit as a table row. */
export function ListRow({
  index,
  className,
  children,
}: {
  index: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.li {...rowMotion(index)} className={className}>
      {children}
    </motion.li>
  );
}

export function Cell({
  label,
  children,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { label?: string }) {
  return (
    <TableCell data-label={label} {...rest}>
      <div className="min-w-0">{children}</div>
    </TableCell>
  );
}

/** First, last, and the pages around the current one; null marks a gap. */
function pageNumbers(page: number, totalPages: number): Array<number | null> {
  const shown = [1, page - 1, page, page + 1, totalPages].filter((p) => p >= 1 && p <= totalPages);
  const out: Array<number | null> = [];
  for (const p of [...new Set(shown)].sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && p - last === 2) out.push(p - 1);
    else if (last && p - last > 2) out.push(null);
    out.push(p);
  }
  return out;
}

const PAGE_SIZES = [10, 20, 50];

export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPage,
  onPageSize,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPage: (next: number) => void;
  onPageSize: (next: number) => void;
}) {
  const { pick } = useLanguage();
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-soft">
      <div className="flex flex-wrap items-center gap-4">
        <span role="status" className="tabular-nums">
          {pick(`${first}–${last} of ${total}`, `${first}–${last} trong ${total}`)}
        </span>
        <label className="flex items-center gap-2">
          {pick("Per page", "Mỗi trang")}
          <select
            value={pageSize}
            onChange={(e) => onPageSize(Number(e.target.value))}
            className="h-9 rounded-lg border border-line bg-surface px-2 text-ink"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>
      {totalPages > 1 && (
        <nav aria-label={pick("Pages", "Các trang")} className="flex items-center gap-1">
          <IconButton
            label={pick("Previous page", "Trang trước")}
            icon={ChevronLeft}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          />
          {pageNumbers(page, totalPages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} aria-hidden="true" className="px-1">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-label={pick(`Page ${p}`, `Trang ${p}`)}
                aria-current={p === page ? "page" : undefined}
                onClick={() => onPage(p)}
                className={`h-9 min-w-9 rounded-md px-2 font-medium tabular-nums ${
                  p === page ? "bg-accent-soft text-accent" : "hover:bg-sunken hover:text-ink"
                }`}
              >
                {p}
              </button>
            )
          )}
          <IconButton
            label={pick("Next page", "Trang sau")}
            icon={ChevronRight}
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          />
        </nav>
      )}
    </div>
  );
}

export function Logo({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
      <rect width="32" height="32" rx="4" fill="var(--accent)" />
      <path
        d="M12 10 7 16l5 6"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 11h9M16 16h9M16 21h6"
        fill="none"
        stroke="var(--on-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
