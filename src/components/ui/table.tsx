import { motion } from "motion/react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/*
 * Explicit roles: below 900px of container width index.css lays rows out as
 * cards with display: block, which would drop the built-in table semantics.
 */
function Table({ className, ...props }: ComponentProps<"table">) {
  return (
    <div data-slot="table-container" className="data-table-wrap">
      <table role="table" className={cn("data-table", className)} {...props} />
    </div>
  );
}

function TableHeader(props: ComponentProps<"thead">) {
  return <thead role="rowgroup" {...props} />;
}

function TableBody(props: ComponentProps<"tbody">) {
  return <tbody role="rowgroup" {...props} />;
}

function TableRow(props: ComponentProps<typeof motion.tr>) {
  return <motion.tr role="row" {...props} />;
}

function TableHead(props: ComponentProps<"th">) {
  return <th role="columnheader" scope="col" {...props} />;
}

function TableCell(props: ComponentProps<"td">) {
  return <td role="cell" {...props} />;
}

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
