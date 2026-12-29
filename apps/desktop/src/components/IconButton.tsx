import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/** An icon-only ghost button. `label` is both its accessible name and tooltip.
 * `plain` leaves the tooltip out, for long lists that add it on hover. */
export function IconButton({
  label,
  plain = false,
  ...props
}: ComponentProps<typeof Button> & { label: string; plain?: boolean }) {
  const button = <Button variant="ghost" size="icon-sm" aria-label={label} {...props} />;
  if (plain) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
