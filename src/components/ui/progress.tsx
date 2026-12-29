import { motion } from "motion/react";
import { Progress as ProgressPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { useMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";

function Progress({
  className,
  value,
  ...props
}: Omit<ComponentProps<typeof ProgressPrimitive.Root>, "value"> & { value: number }) {
  const moving = useMotion();
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={value}
      className={cn("h-1.5 w-full overflow-hidden bg-border", className)}
      {...props}
    >
      <ProgressPrimitive.Indicator asChild>
        <motion.div
          className="h-full overflow-hidden bg-primary"
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(value, 3)}%` }}
          transition={{ duration: 0.6 }}
        >
          {moving && value < 100 && (
            <motion.div
              className="h-full w-1/4 bg-white/50"
              initial={{ x: "-100%" }}
              animate={{ x: "400%" }}
              transition={{ duration: 1.8, ease: "easeInOut", repeat: Infinity }}
            />
          )}
        </motion.div>
      </ProgressPrimitive.Indicator>
    </ProgressPrimitive.Root>
  );
}

export { Progress };
