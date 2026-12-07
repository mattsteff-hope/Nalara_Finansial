import * as React from "react";
import { cn } from "../../utils";

function Badge({
  className,
  style,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="badge"
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium",
        className,
      )}
      style={style}
      {...props}
    />
  );
}

export { Badge };
