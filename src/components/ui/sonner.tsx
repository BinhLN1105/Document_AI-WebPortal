import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { Toaster as Sonner } from "sonner";
import { useLanguage } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";

export function Toaster() {
  const { isDark } = useTheme();
  const { pick } = useLanguage();
  return (
    <Sonner
      theme={isDark ? "dark" : "light"}
      position="bottom-right"
      // Clear of the status bar.
      offset={{ bottom: 48, right: 24 }}
      mobileOffset={{ bottom: 48 }}
      duration={4500}
      closeButton
      containerAriaLabel={pick("Notifications", "Thông báo")}
      icons={{
        success: <CheckCircle2 className="h-4 w-4 text-ok" aria-hidden="true" />,
        error: <AlertCircle className="h-4 w-4 text-bad" aria-hidden="true" />,
        close: <X className="h-4 w-4" aria-hidden="true" />,
      }}
      toastOptions={{
        unstyled: true,
        closeButtonAriaLabel: pick("Dismiss", "Đóng thông báo"),
        classNames: {
          toast:
            "flex w-(--width) items-center gap-3 rounded-lg border border-border bg-popover py-1.5 pr-1.5 pl-4 font-sans text-sm text-popover-foreground shadow-lg",
          content: "min-w-0 flex-1 break-words",
          closeButton:
            "order-last inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg !bg-transparent !text-muted-foreground transition-colors hover:!bg-muted hover:!text-foreground",
        },
      }}
    />
  );
}
