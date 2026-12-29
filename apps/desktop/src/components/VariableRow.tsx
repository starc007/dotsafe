import { useLayoutEffect, useRef, useState, type FocusEvent } from "react";
import { motion } from "motion/react";
import { Braces, Check, Copy, Eye, EyeOff, KeyRound, Link2, Pencil, RotateCcw, Trash2, Unlink } from "lucide-react";
import type { SecretRef, VariableView } from "@/lib/api";
import { base } from "@/lib/motion";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { IconButton } from "@/components/IconButton";
import { OriginBadge } from "@/components/OriginBadge";
import { ActionSwapIcon, ActionSwapText } from "@/components/motion/action-swap";

const MASK = "••••••••••••";
/** Rows grow in and collapse out when a variable is added or deleted. While
 * filtering (`instant`), rows appear and disappear immediately: animating many
 * heights at once on every keystroke feels laggy. */
const rowVariants = {
  hidden: (instant: boolean) => ({ opacity: 0, height: 0, transition: instant ? { duration: 0 } : base }),
  shown: { opacity: 1, height: "auto", transition: base },
};

/**
 * One variable. Tooltips and animated icons are the expensive part of a row,
 * and mounting them for a whole project at once froze the window when
 * switching projects. A row starts with plain buttons that look and work the
 * same, and gets the rest the first time it's hovered or focused.
 */
export function VariableRow({
  name,
  view,
  secret,
  environmentName,
  instant,
  value,
  copied,
  onToggleReveal,
  onCopy,
  onEdit,
  onShare,
  onUnlink,
  onDelete,
  onSetRemoved,
}: {
  name: string;
  view?: VariableView;
  /** The shared secret it's linked to. */
  secret?: SecretRef;
  environmentName: string;
  /** The list is changing because of the filter, so don't animate. */
  instant: boolean;
  /** The value while revealed. */
  value?: string;
  copied: boolean;
  onToggleReveal: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onShare: () => void;
  onUnlink: () => void;
  onDelete: () => void;
  onSetRemoved: (removed: boolean) => void;
}) {
  // Stays on once set, so buttons are replaced at most once.
  const [touched, setTouched] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const refocus = useRef(-1);
  const revealed = value !== undefined;
  const rich = touched || revealed || copied;
  const from = view?.inheritedFrom;

  // Adding tooltips replaces the buttons, so a button reached with Tab hands
  // its focus to its replacement.
  function onFocus(e: FocusEvent) {
    if (rich) return;
    refocus.current = [...e.currentTarget.querySelectorAll("button")].indexOf(e.target as HTMLButtonElement);
    setTouched(true);
  }
  useLayoutEffect(() => {
    if (!rich || refocus.current < 0) return;
    actions.current?.querySelectorAll("button")[refocus.current]?.focus();
    refocus.current = -1;
  }, [rich]);

  const row = {
    custom: instant,
    variants: rowVariants,
    initial: instant ? false : "hidden",
    animate: "shown",
    exit: "hidden",
    onPointerEnter: () => setTouched(true),
    className: "group flex min-h-11 items-center gap-3 overflow-hidden px-4 py-1.5",
  } as const;

  if (view?.removed)
    return (
      <motion.li {...row}>
        <span className="w-2/5 max-w-56 shrink-0 truncate font-mono text-[12.5px] text-muted-foreground line-through" title={name}>
          {name}
        </span>
        <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">Removed here; {from} has it</span>
        <div ref={actions} onFocus={onFocus} className="flex shrink-0">
          <IconButton plain={!rich} label={`Inherit ${name} from ${from} again`} onClick={() => onSetRemoved(false)}>
            <RotateCcw aria-hidden />
          </IconButton>
        </div>
      </motion.li>
    );

  const text = (
    <span className={revealed ? "selectable" : "tracking-widest text-muted-foreground"} title={value}>
      {revealed ? value || <em className="font-sans text-muted-foreground">empty</em> : MASK}
    </span>
  );
  const revealIcon = revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />;
  const copyIcon = copied ? <Check aria-hidden /> : <Copy aria-hidden />;

  return (
    <motion.li {...row}>
      <span
        className={`selectable flex w-2/5 max-w-56 shrink-0 items-center gap-1.5 truncate font-mono text-[12.5px] font-medium ${from ? "text-muted-foreground" : ""}`}
        title={name}
      >
        <span className="truncate">{name}</span>
        {view?.references && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Braces aria-label="Uses references" className="size-3.5 shrink-0 text-muted-foreground" />
            </TooltipTrigger>
            <TooltipContent>Includes other variables with {"${{ NAME }}"}; revealing shows the result.</TooltipContent>
          </Tooltip>
        )}
      </span>
      {/* Revealing rolls the mask away and the value up into place. */}
      <span className="min-w-28 flex-1">
        {rich ? (
          <ActionSwapText value={revealed ? "value" : "mask"} animation="roll" className="font-mono text-[12.5px]">
            {text}
          </ActionSwapText>
        ) : (
          // The same box as ActionSwapText, so nothing moves when it takes over.
          <span className="-my-[0.08em] inline-block max-w-full whitespace-nowrap py-[0.08em] align-bottom font-mono text-[12.5px]">
            {text}
          </span>
        )}
      </span>
      {from ? (
        <OriginBadge kind="inherited" parent={from} env={environmentName} />
      ) : (
        view?.overrides && <OriginBadge kind="own" parent={view.overrides} env={environmentName} />
      )}
      {secret && (
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent("dotsafe:open-secret", { detail: secret.id }))}
              className="flex max-w-40 shrink-0 items-center gap-1 rounded-full bg-primary/20 px-2 py-0.5 text-[11px] font-medium text-primary-ink outline-none hover:bg-primary/30 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Link2 aria-hidden className="size-3 shrink-0" />
              <span className="truncate">{secret.name}</span>
            </button>
          </TooltipTrigger>
          <TooltipContent>Secret. Open it to rotate or see where it's used.</TooltipContent>
        </Tooltip>
      )}
      {/* Kept on its own compositing layer (will-change) once it has animated
          icons: WebKit otherwise fails to repaint plain icons when the fade
          ends next to them, leaving stale buttons visible. */}
      <div
        ref={actions}
        onFocus={onFocus}
        className={`flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${rich ? "will-change-[opacity]" : ""}`}
      >
        <IconButton plain={!rich} label={revealed ? `Hide ${name}` : `Reveal ${name}`} onClick={onToggleReveal}>
          {rich ? (
            <ActionSwapIcon value={revealed ? "hide" : "reveal"} animation="blur" className="size-4">
              {revealIcon}
            </ActionSwapIcon>
          ) : (
            revealIcon
          )}
        </IconButton>
        <IconButton plain={!rich} label={`Copy ${name}`} onClick={onCopy}>
          {rich ? (
            <ActionSwapIcon value={copied ? "copied" : "copy"} animation="blur" className="size-4">
              {copyIcon}
            </ActionSwapIcon>
          ) : (
            copyIcon
          )}
        </IconButton>
        {from ? (
          <>
            <IconButton plain={!rich} label={`Override ${name} here`} onClick={onEdit}>
              <Pencil aria-hidden />
            </IconButton>
            <IconButton
              plain={!rich}
              label={`Remove ${name} here`}
              onClick={() => onSetRemoved(true)}
              className="hover:text-destructive"
            >
              <Trash2 aria-hidden />
            </IconButton>
          </>
        ) : secret ? (
          <IconButton plain={!rich} label={`Unlink ${name} from ${secret.name}`} onClick={onUnlink}>
            <Unlink aria-hidden />
          </IconButton>
        ) : (
          <>
            <IconButton plain={!rich} label={`Make ${name} a secret`} onClick={onShare}>
              <KeyRound aria-hidden />
            </IconButton>
            <IconButton plain={!rich} label={`Edit ${name}`} onClick={onEdit}>
              <Pencil aria-hidden />
            </IconButton>
          </>
        )}
        {!from && (
          <IconButton plain={!rich} label={`Delete ${name}`} onClick={onDelete} className="hover:text-destructive">
            <Trash2 aria-hidden />
          </IconButton>
        )}
      </div>
    </motion.li>
  );
}
