import { useEffect, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { KeyRound, ListPlus, Pencil } from "lucide-react";
import { api, message, type ImportResult } from "@/lib/api";
import { splitAssignment } from "@/lib/envText";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { AddVariablesForm } from "@/components/AddVariablesForm";
import { Field } from "@/components/Field";
import { ImportForm } from "@/components/ImportDialog";
import { SurfaceFooter } from "@/components/Surface";
import { SurfaceDialog } from "@/components/SurfaceDialog";

/** Adds variables, or edits (and renames) one when `initial` is given.
 * Pasting several `KEY=value` lines switches to previewing them first. */
export function VariableDialog({
  open,
  onOpenChange,
  environmentId,
  environmentLabel,
  initial,
  defaultKey,
  onSaved,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  environmentId: string;
  environmentLabel: string;
  initial?: { key: string; value: string };
  /** A name to start a new variable with, e.g. one missing from another environment. */
  defaultKey?: string;
  /** The names added, or the one edited along with its name before. */
  onSaved: (keys: string[], previousKey?: string) => void;
  onImported: (result: ImportResult) => void;
}) {
  const [bulkText, setBulkText] = useState<string | null>(null);

  // Each opening starts with the rows.
  useEffect(() => {
    if (open) setBulkText(null);
  }, [open]);

  if (bulkText !== null) {
    return (
      <SurfaceDialog
        open={open}
        onOpenChange={onOpenChange}
        icon={<ListPlus aria-hidden />}
        title="Add variables"
        description={`Pasted into ${environmentLabel}`}
        className="sm:max-w-xl"
      >
        <div className="flex flex-col gap-3">
          <p className="text-xs text-muted-foreground">
            That looked like several variables, so they'll be added together.{" "}
            <button
              type="button"
              onClick={() => setBulkText(null)}
              className="font-medium text-foreground underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              Type them instead
            </button>
          </p>
          <ImportForm environmentId={environmentId} initialText={bulkText} pasteOnly verb="Add" onImported={onImported} />
        </div>
      </SurfaceDialog>
    );
  }

  return (
    <SurfaceDialog
      open={open}
      onOpenChange={onOpenChange}
      icon={initial ? <Pencil aria-hidden /> : <KeyRound aria-hidden />}
      title={initial ? `Edit ${initial.key}` : "Add variables"}
      description={`In ${environmentLabel}`}
      className={initial ? undefined : "sm:max-w-xl"}
    >
      {/* Keyed so each opening starts from fresh state. */}
      {initial ? (
        <EditForm key={initial.key} environmentId={environmentId} initial={initial} onSaved={onSaved} />
      ) : (
        <AddVariablesForm
          key={`new:${defaultKey ?? ""}`}
          environmentId={environmentId}
          defaultKey={defaultKey}
          onAdded={onSaved}
          onBulkPaste={setBulkText}
        />
      )}
    </SurfaceDialog>
  );
}

function EditForm({
  environmentId,
  initial,
  onSaved,
}: {
  environmentId: string;
  initial: { key: string; value: string };
  onSaved: (keys: string[], previousKey?: string) => void;
}) {
  const [key, setKey] = useState(initial.key);
  const [value, setValue] = useState(initial.value);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!key.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.setVariable(environmentId, key, value, initial.key);
      onSaved([key.trim()], initial.key);
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  // A KEY=value pasted into Name fills both fields.
  function onNamePaste(e: ClipboardEvent<HTMLInputElement>) {
    const pair = splitAssignment(e.clipboardData.getData("text"));
    if (!pair) return;
    e.preventDefault();
    setKey(pair.key);
    if (pair.value) setValue(pair.value);
  }

  // Values can span lines (certificates, keys), so ⌘↵ saves from the value box.
  function onValueKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      submit();
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field label="Name" htmlFor="var-name" error={error}>
        <Input
          id="var-name"
          placeholder="API_KEY"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={key}
          aria-invalid={!!error}
          onPaste={onNamePaste}
          onChange={(e) => setKey(e.target.value.replace(/\s/g, "_"))}
          className="h-9 font-mono text-[12.5px] md:text-[12.5px]"
        />
      </Field>
      <Field
        label="Value"
        htmlFor="var-value"
        hint={
          <span className="flex flex-wrap items-center gap-1">
            Encrypted before it's saved. Include another variable with <code className="font-mono">{"${{ NAME }}"}</code>.{" "}
            <Kbd>⌘</Kbd>
            <Kbd>↵</Kbd> to save.
          </span>
        }
      >
        <Textarea
          id="var-value"
          placeholder="Paste or type the value"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          onKeyDown={onValueKeyDown}
          onChange={(e) => setValue(e.target.value)}
          className="max-h-60 min-h-24 resize-none font-mono text-[12.5px] md:text-[12.5px]"
        />
      </Field>
      <SurfaceFooter className="pt-1">
        <DialogClose asChild>
          <Button type="button" variant="ghost">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy || !key.trim()}>
          {busy && <Spinner />}
          Save
        </Button>
      </SurfaceFooter>
    </form>
  );
}
