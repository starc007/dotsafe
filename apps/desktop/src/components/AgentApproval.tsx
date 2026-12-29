import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { toast } from "sonner";
import { ArrowLeftRight, Bot, Fingerprint, Server, Sparkles } from "lucide-react";
import { api, message, type ApprovalRequest, type GrantLifetime } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { ApprovalFiles } from "@/components/ApprovalFiles";
import { SurfaceDialog } from "@/components/SurfaceDialog";
import { SurfaceFooter } from "@/components/Surface";

const LIFETIMES: { value: GrantLifetime; label: string }[] = [
  { value: "once", label: "Once" },
  { value: "15m", label: "15 min" },
  { value: "1h", label: "1 hour" },
  { value: "lock", label: "Until lock" },
];

/** How long the buttons wait after one request replaces another. */
const SETTLE_MS = 700;

/** Asks before an agent's command gets secrets. Requests queue up and are
 * shown one at a time; closing the dialog denies. */
export function AgentApproval() {
  const [queue, setQueue] = useState<ApprovalRequest[]>([]);
  // How long to allow, for the request it was picked for only.
  const [picked, setPicked] = useState<{ id: string; lifetime: GrantLifetime } | null>(null);
  // The answer being sent. Its request stays up until that's done, even if it
  // expires meanwhile, so Touch ID never shows over another request.
  const [answering, setAnswering] = useState<{ request: ApprovalRequest; allow: boolean } | null>(null);
  // True just after one request replaced another: a click meant for the last
  // one mustn't answer this one.
  const [settling, setSettling] = useState(false);
  // Whether allowing asks for Touch ID (or the login password).
  const [needsAuth, setNeedsAuth] = useState(false);
  const current = answering?.request ?? queue[0] ?? null;
  const currentId = current?.id ?? null;
  const lifetime = picked && picked.id === currentId ? picked.lifetime : "once";
  // "allow" while Touch ID is up, so the button can say so.
  const busy = answering ? (answering.allow ? "allow" : "deny") : null;
  const blocked = busy !== null || settling;

  const previousId = useRef<string | null>(null);
  // Before paint, so the new request never shows with live buttons.
  useLayoutEffect(() => {
    const replaced = previousId.current !== null && currentId !== null;
    previousId.current = currentId;
    setSettling(replaced);
    if (!replaced) return;
    const timer = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [currentId]);

  // Keep showing the last request while the dialog animates closed.
  const [shown, setShown] = useState<ApprovalRequest | null>(null);
  useEffect(() => {
    if (current) setShown(current);
  }, [current]);

  useEffect(() => {
    if (!current) return;
    api
      .agentActivity()
      .then((a) => setNeedsAuth(a.approvalAuth))
      .catch(() => setNeedsAuth(false));
  }, [current]);

  useEffect(() => {
    const unlisteners = [
      listen<ApprovalRequest>("agent-request", (e) => setQueue((q) => [...q, e.payload])),
      // A machine's answer couldn't be written back to the share bucket.
      listen<string>("share-approval-failed", (e) => toast.error(e.payload)),
      // Timed out on the broker's side: drop it.
      listen<string>("agent-request-closed", (e) => setQueue((q) => q.filter((r) => r.id !== e.payload))),
    ];
    return () => unlisteners.forEach((u) => u.then((f) => f()));
  }, []);

  async function answer(allow: boolean) {
    if (!current || blocked) return;
    const { id } = current;
    // By id: the broker's "closed" event may have dropped it already.
    const drop = () => setQueue((q) => q.filter((r) => r.id !== id));
    setAnswering({ request: current, allow });
    try {
      await api.answerAgentRequest(id, allow ? lifetime : null);
      drop();
    } catch (e) {
      // Touch ID cancelled: the request stays open to try again or deny.
      // Anything else (it expired) drops it.
      const text = message(e);
      if (text.startsWith("Not approved")) toast(text);
      else {
        toast.error(text);
        drop();
      }
    } finally {
      setAnswering(null);
    }
  }

  // The label stays put while Touch ID is up: a wider button would push Deny
  // sideways under the cursor. Only the icon changes, at the same size.
  const allowLabel = (label: string) => (
    <>
      {busy === "allow" ? <Spinner /> : needsAuth && <Fingerprint aria-hidden />}
      {label}
    </>
  );
  // Shown in the footer's empty left side, so nothing else moves.
  const authHint =
    busy === "allow" && needsAuth ? (
      <p role="status" className="mr-auto text-xs text-muted-foreground">
        Confirm with Touch ID
      </p>
    ) : null;

  const request = current ?? shown;
  const machine = request?.machine;
  const count = request ? `${request.variables.length} ${request.variables.length === 1 ? "variable" : "variables"}` : "";
  // A machine can't keep a grant until this Mac locks.
  const lifetimes = machine ? LIFETIMES.filter((l) => l.value !== "lock") : LIFETIMES;
  return (
    <SurfaceDialog
      open={current !== null}
      onOpenChange={(open) => !open && answer(false)}
      icon={request?.kind === "generate" ? <Sparkles aria-hidden /> : machine ? <Server aria-hidden /> : <Bot aria-hidden />}
      title={
        !request
          ? "Allow this?"
          : request.kind === "generate"
            ? `Let ${request.client} add ${request.variables[0]}?`
            : machine
              ? `Allow ${machine.host} to run this?`
              : `Allow ${request.client} to run this?`
      }
      description={
        !request
          ? undefined
          : request.kind === "generate"
            ? `To ${request.project}/${request.environment}`
            : machine
              ? `${request.client}, through share ${machine.share}, with ${count} from ${request.environment}`
              : `With ${count} from ${request.project}/${request.environment}`
      }
      className="sm:max-w-lg"
    >
      {request?.kind === "generate" && (
        <div className="flex flex-col gap-4">
          <p className="text-muted-foreground">
            dotsafe will create <span className="font-mono text-foreground">{request.variables[0]}</span> with{" "}
            {request.generated}. The value is made here and never shown to {request.client}; commands you allow later
            can use it.
          </p>
          <SurfaceFooter className="pt-1">
            {authHint}
            <Button variant="ghost" onClick={() => answer(false)} disabled={blocked}>
              Deny
            </Button>
            <Button onClick={() => answer(true)} disabled={blocked}>
              {allowLabel("Add it")}
            </Button>
          </SurfaceFooter>
        </div>
      )}
      {request?.kind === "run" && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <pre className="selectable overflow-x-auto rounded-2xl bg-muted/60 px-3.5 py-2.5 font-mono text-[12.5px] whitespace-pre-wrap">
              {request.command.join(" ")}
            </pre>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 px-1 text-xs text-muted-foreground">
              <dt>Program</dt>
              <dd className="selectable truncate font-mono" title={request.programPath}>
                {request.programPath}
              </dd>
              <dt>In</dt>
              <dd className="selectable truncate font-mono" title={request.cwd}>
                {request.cwd}
              </dd>
            </dl>
          </div>

          <ApprovalFiles files={request.files} cwd={request.cwd} />

          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">It will get these variables</p>
            <ul className="flex max-h-28 flex-wrap gap-1 overflow-y-auto">
              {request.variables.map((v) =>
                request.proxied.includes(v) ? (
                  <li
                    key={v}
                    title="Goes through dotsafe's proxy: the process gets a placeholder, never the key."
                    className="flex items-center gap-1 rounded-full bg-primary/20 px-2 py-0.5 font-mono text-[11.5px] text-primary-ink"
                  >
                    <ArrowLeftRight aria-hidden className="size-3" />
                    {v}
                  </li>
                ) : (
                  <li key={v} className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11.5px]">
                    {v}
                  </li>
                ),
              )}
              {request.variables.length === 0 && <li className="text-muted-foreground">None</li>}
            </ul>
            <p className="text-xs text-muted-foreground">
              {machine
                ? `The values go to ${machine.host} for this command${machine.scrubbed ? ", and are scrubbed from what its agent reads back" : ", and its output isn't scrubbed"}.`
                : "The agent never sees the values, and they're scrubbed from what it reads back."}
              {request.proxied.length > 0 &&
                ` ${request.proxied.join(" and ")} ${request.proxied.length === 1 ? "goes" : "go"} through dotsafe's proxy, so the command never holds ${request.proxied.length === 1 ? "that key" : "those keys"}.`}{" "}
              The command can use the rest however it's written, so only allow commands you'd run yourself.
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="text-xs font-medium text-muted-foreground">Allow this exact command</p>
            <Tabs value={lifetime} onValueChange={(v) => setPicked({ id: request.id, lifetime: v as GrantLifetime })}>
              <TabsList aria-label="How long to allow it" className="w-full bg-muted p-0.5">
                {lifetimes.map((l) => (
                  <TabsTrigger key={l.value} value={l.value} className="flex-1 py-1 text-[13px]">
                    {l.label}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          <SurfaceFooter className="pt-1">
            {authHint}
            <Button variant="ghost" onClick={() => answer(false)} disabled={blocked}>
              Deny
            </Button>
            <Button onClick={() => answer(true)} disabled={blocked}>
              {allowLabel("Allow")}
            </Button>
          </SurfaceFooter>
        </div>
      )}
    </SurfaceDialog>
  );
}
