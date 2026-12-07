import * as React from "react";
import { cn } from "../../utils";

function Select({ className, children, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "border-input flex h-9 w-full min-w-0 rounded-md border bg-transparent px-3 py-1 text-sm shadow-xs outline-none transition-[color,border-color,box-shadow] duration-150 ease-out hover:border-ring/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-ring disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-input",
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export { Select };
