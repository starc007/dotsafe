import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from "react";
import { Plus } from "lucide-react";
import { api, message } from "@/lib/api";
import { countAssignments, splitAssignment, splitAssignments } from "@/lib/envText";
import { Button } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { Spinner } from "@/components/ui/spinner";
import { SurfaceFooter } from "@/components/Surface";
import { VariableFields } from "@/components/VariableFields";

type Row = { id: number; key: string; value: string; error?: string };

const isBlank = (row: Row) => !row.key.trim() && !row.value;

/** Adds one or more variables, a row each, saved together. */
export function AddVariablesForm({
  environmentId,
  defaultKey,
  onAdded,
  onBulkPaste,
}: {
  environmentId: string;
  /** A name to start the first row with. */
  defaultKey?: string;
  onAdded: (keys: string[]) => void;
  /** Several `KEY=value` lines were pasted into the empty form. */
  onBulkPaste: (text: string) => void;
}) {
  const nextId = useRef(1);
  const newRow = (key = "", value = ""): Row => ({ id: nextId.current++, key, value });
  const [rows, setRows] = useState<Row[]>(() => [{ id: 0, key: defaultKey ?? "", value: "" }]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const count = rows.filter((r) => r.key.trim()).length;

  function update(id: number, change: Partial<Row>) {
    setError(null);
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, error: undefined, ...change } : r)));
  }

  function remove(id: number) {
    const at = rows.findIndex((r) => r.id === id);
    setError(null);
    setRows(rows.filter((r) => r.id !== id));
    // Keep the keyboard in the list, on the row that takes its place.
    requestAnimationFrame(() => {
      const names = list.current?.querySelectorAll<HTMLInputElement>("[data-variable-name]");
      names?.[Math.min(at, names.length - 1)]?.focus();
    });
  }

  /** Marks rows that can't be saved. Rust checks again, and against existing names. */
  function check(): boolean {
    const seen = new Set<string>();
    const checked = rows.map((r) => {
      const key = r.key.trim();
      let problem: string | undefined;
      if (isBlank(r)) problem = undefined;
      else if (!key) problem = "Give this value a name.";
      else if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key))
        problem = "Use letters, numbers and underscores, not starting with a number.";
      else if (seen.has(key)) problem = `${key} is already in this list.`;
      seen.add(key);
      return { ...r, error: problem };
    });
    setRows(checked);
    const ok = checked.every((r) => !r.error);
    // The first problem may be scrolled out of view.
    if (!ok) requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus());
    return ok;
  }

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (busy || !count || !check()) return;
    const variables = rows.filter((r) => !isBlank(r)).map((r) => ({ key: r.key.trim(), value: r.value }));
    setBusy(true);
    setError(null);
    try {
      await api.addVariables(environmentId, variables);
      onAdded(variables.map((v) => v.key));
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey)) return;
    e.preventDefault();
    submit();
  }

  // A pasted .env snippet is handled for you. A single KEY=value fills its
  // row. Several lines open the paste view, which previews them, or become
  // rows when there's something typed here already.
  function onPaste(e: ClipboardEvent<HTMLElement>, row: Row, field: "name" | "value") {
    const text = e.clipboardData.getData("text");
    if (countAssignments(text) >= 2 && (field === "name" || !row.key.trim())) {
      e.preventDefault();
      if (rows.every(isBlank)) return onBulkPaste(text);
      const pairs = splitAssignments(text);
      if (!pairs) return update(row.id, { error: "Save these first, then paste those lines on their own." });
      const pasted = pairs.map((p) => newRow(p.key, p.value));
      setError(null);
      setRows(rows.flatMap((r) => (r.id !== row.id ? [r] : row.value ? [r, ...pasted] : pasted)));
      return;
    }
    if (field === "name") {
      const pair = splitAssignment(text);
      if (!pair) return;
      e.preventDefault();
      update(row.id, { key: pair.key, value: pair.value || row.value });
    }
  }

  return (
    <form onSubmit={submit} onKeyDown={onKeyDown} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <div aria-hidden className="flex gap-2 text-xs font-medium text-muted-foreground">
          <span className="w-2/5 shrink-0">Name</span>
          <span>Value</span>
        </div>
        {/* Padded so focus rings aren't cut off where the list scrolls. Short
            enough that the dialog (80vh) doesn't scroll as well. */}
        <ul ref={list} aria-label="New variables" className="-m-1 flex max-h-[calc(80vh-17.5rem)] min-h-11 flex-col gap-2 overflow-y-auto p-1">
          {rows.map((row, i) => (
            <VariableFields
              key={row.id}
              number={i + 1}
              name={row.key}
              value={row.value}
              error={row.error}
              // Only matters as a row appears. With the name given, start in the value.
              autoFocus={row.id === 0 && defaultKey ? "value" : "name"}
              onName={(key) => update(row.id, { key })}
              onValue={(value) => update(row.id, { value })}
              onPaste={(e, field) => onPaste(e, row, field)}
              onRemove={rows.length > 1 ? () => remove(row.id) : undefined}
            />
          ))}
        </ul>
        <Button type="button" variant="ghost" size="sm" onClick={() => setRows([...rows, newRow()])} className="self-start">
          <Plus aria-hidden />
          Add another
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Paste <code className="font-mono">KEY=value</code> lines to add many. Include another variable with{" "}
          <code className="font-mono">{"${{ NAME }}"}</code>.
        </p>
      )}
      <SurfaceFooter className="pt-1">
        <span className="mr-auto flex items-center gap-1 text-xs text-muted-foreground">
          <Kbd>⌘</Kbd>
          <Kbd>↵</Kbd> to save
        </span>
        <DialogClose asChild>
          <Button type="button" variant="ghost">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={busy || !count}>
          {busy && <Spinner />}
          {count > 1 ? `Add ${count} variables` : "Add variable"}
        </Button>
      </SurfaceFooter>
    </form>
  );
}
