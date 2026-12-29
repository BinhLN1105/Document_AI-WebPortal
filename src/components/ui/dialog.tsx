import { motion } from "motion/react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/*
 * Mounted and unmounted by <AnimatePresence> at the call site, so every part
 * is force-mounted and stays in the DOM until its exit animation ends.
 */
const Dialog = DialogPrimitive.Root;
const DialogTitle = DialogPrimitive.Title;

const overlayMotion = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: { duration: 0.12 } },
};

const contentMotion = {
  initial: { opacity: 0, y: 12, scale: 0.98 },
  animate: { opacity: 1, y: 0, scale: 1 },
  exit: { opacity: 0, y: 6, scale: 0.99, transition: { duration: 0.12 } },
};

function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal forceMount>
      <DialogPrimitive.Overlay asChild forceMount>
        <motion.div {...overlayMotion} className="fixed inset-0 z-50 bg-black/70" />
      </DialogPrimitive.Overlay>
      <DialogPrimitive.Content asChild forceMount {...props}>
        <motion.div
          {...contentMotion}
          layoutRoot
          className={cn(
            "fixed inset-0 z-50 m-auto h-fit max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-lg overflow-y-auto border border-input/60 bg-popover text-popover-foreground shadow-2xl outline-none",
            className
          )}
        >
          {children}
        </motion.div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export { contentMotion, Dialog, DialogContent, DialogTitle, overlayMotion };
