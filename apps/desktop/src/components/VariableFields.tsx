import type { ClipboardEvent, KeyboardEvent } from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { IconButton } from "@/components/IconButton";

/** One name and value row in the add-variables form. */
export function VariableFields({
  number,
  name,
  value,
  error,
  autoFocus,
  onName,
  onValue,
  onPaste,
  onRemove,
}: {
  /** Its place in the list, from 1, for screen readers. */
  number: number;
  name: string;
  value: string;
  error?: string;
  autoFocus?: "name" | "value";
  onName: (name: string) => void;
  onValue: (value: string) => void;
  onPaste: (e: ClipboardEvent<HTMLElement>, field: "name" | "value") => void;
  /** Left out for the only row. */
  onRemove?: () => void;
}) {
  const errorId = `var-error-${number}`;

  // Return moves on to the value; saving is ⌘↵, since a value can span lines.
  function onNameKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter" || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    e.currentTarget.parentElement?.querySelector("textarea")?.focus();
  }

  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-start gap-2">
        <Input
          data-variable-name
          aria-label={`Name of variable ${number}`}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          placeholder="API_KEY"
          autoFocus={autoFocus === "name"}
          autoComplete="off"
          value={name}
          onPaste={(e) => onPaste(e, "name")}
          onKeyDown={onNameKeyDown}
          onChange={(e) => onName(e.target.value.replace(/\s/g, "_"))}
          className="h-9 w-2/5 shrink-0 font-mono text-[12.5px] md:text-[12.5px]"
        />
        <Textarea
          aria-label={`Value of variable ${number}`}
          placeholder="Value"
          autoFocus={autoFocus === "value"}
          autoComplete="off"
          // Grows with its lines where field-sizing isn't supported (older WebKit).
          rows={Math.min(value.split("\n").length, 7)}
          value={value}
          onPaste={(e) => onPaste(e, "value")}
          onChange={(e) => onValue(e.target.value)}
          className="max-h-36 min-h-9 min-w-0 flex-1 resize-none rounded-[18px] font-mono text-[12.5px] leading-[18px] break-all md:text-[12.5px] md:leading-[18px]"
        />
        <IconButton
          type="button"
          label={name ? `Remove ${name}` : `Remove variable ${number}`}
          disabled={!onRemove}
          onClick={onRemove}
          className="mt-1 text-muted-foreground disabled:opacity-0"
        >
          <X aria-hidden />
        </IconButton>
      </div>
      {error && (
        <p id={errorId} role="alert" className="pl-3 text-xs text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
