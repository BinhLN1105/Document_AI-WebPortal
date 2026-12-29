import { motion } from "motion/react";
import { AlertDialog as AlertDialogPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { contentMotion, overlayMotion } from "@/components/ui/dialog";

/* Mounted and unmounted by <AnimatePresence>, like ui/dialog. */
const AlertDialog = AlertDialogPrimitive.Root;
const AlertDialogTitle = AlertDialogPrimitive.Title;
const AlertDialogDescription = AlertDialogPrimitive.Description;
const AlertDialogCancel = AlertDialogPrimitive.Cancel;

function AlertDialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Content>) {
  return (
    <AlertDialogPrimitive.Portal forceMount>
      <AlertDialogPrimitive.Overlay asChild forceMount>
        <motion.div {...overlayMotion} className="fixed inset-0 z-50 bg-black/70" />
      </AlertDialogPrimitive.Overlay>
      <AlertDialogPrimitive.Content asChild forceMount {...props}>
        <motion.div
          {...contentMotion}
          className={cn(
            "fixed inset-0 z-50 m-auto h-fit max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-md overflow-y-auto border border-input/60 bg-popover text-popover-foreground shadow-2xl outline-none",
            className
          )}
        >
          {children}
        </motion.div>
      </AlertDialogPrimitive.Content>
    </AlertDialogPrimitive.Portal>
  );
}

export {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
};
