import { ToggleGroup as ToggleGroupPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

function ToggleGroup({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn("inline-flex max-w-full overflow-x-auto", className)}
      {...props}
    />
  );
}

function ToggleGroupItem({ className, ...props }: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "relative min-h-8 shrink-0 rounded-md px-3 text-[13px] font-medium max-sm:px-2.5 transition-colors duration-150 focus-visible:-outline-offset-2",
        className
      )}
      {...props}
    />
  );
}

export { ToggleGroup, ToggleGroupItem };
