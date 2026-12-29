import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap transition-[color,background-color,border-color,scale] duration-150 disabled:opacity-55",
  {
    // Two heights only: 40px (default, icon, Segmented, .field) and 36px (sm). Phones use 36px for all.
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-accent-hover",
        outline: "border border-input/60 bg-card text-foreground hover:bg-muted",
        destructive: "border border-destructive/50 bg-card text-destructive hover:bg-bad-soft",
        "destructive-solid": "bg-destructive text-card hover:opacity-90",
        ghost: "text-muted-foreground hover:bg-muted hover:text-foreground",
        "ghost-destructive": "text-destructive hover:bg-bad-soft",
      },
      size: {
        default: "min-h-10 px-4 text-sm max-sm:min-h-9 max-sm:gap-1.5 max-sm:px-3 max-sm:text-[13px] active:scale-[0.97]",
        sm: "min-h-9 px-3 text-[13px] active:scale-[0.97]",
        icon: "h-10 w-10 max-sm:h-9 max-sm:w-9 active:scale-90",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  }
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
