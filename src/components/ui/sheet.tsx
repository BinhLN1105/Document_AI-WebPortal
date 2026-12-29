import { motion } from "motion/react";
import { Dialog as SheetPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { overlayMotion } from "@/components/ui/dialog";

/* Panel sliding in from the left. Mounted and unmounted by <AnimatePresence>, like ui/dialog. */
const Sheet = SheetPrimitive.Root;
const SheetTitle = SheetPrimitive.Title;

function SheetContent({ className, children, ...props }: ComponentProps<typeof SheetPrimitive.Content>) {
  return (
    <SheetPrimitive.Portal forceMount>
      <SheetPrimitive.Overlay asChild forceMount>
        <motion.div {...overlayMotion} className="fixed inset-0 z-50 bg-black/70" />
      </SheetPrimitive.Overlay>
      <SheetPrimitive.Content asChild forceMount {...props}>
        <motion.div
          initial={{ x: "-100%" }}
          animate={{ x: 0 }}
          exit={{ x: "-100%", transition: { duration: 0.16, ease: "easeIn" } }}
          layoutRoot
          className={cn(
            "fixed inset-y-0 left-0 z-50 w-72 max-w-[calc(100vw-3rem)] overflow-y-auto border-r border-border bg-popover text-popover-foreground outline-none",
            className
          )}
        >
          {children}
        </motion.div>
      </SheetPrimitive.Content>
    </SheetPrimitive.Portal>
  );
}

export { Sheet, SheetContent, SheetTitle };
