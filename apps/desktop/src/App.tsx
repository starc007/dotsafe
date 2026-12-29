import { useCallback, useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, MotionConfig } from "motion/react";
import { api, message, type Status } from "@/lib/api";
import { useUnsavedRecoveryKey } from "@/lib/recoveryKey";
import { Activate } from "@/screens/Activate";
import { Setup } from "@/screens/Setup";
import { Recovery } from "@/screens/Recovery";
import { Unlock } from "@/screens/Unlock";
import { NewPassword } from "@/screens/NewPassword";
import { VaultScreen } from "@/screens/Vault";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AgentApproval } from "@/components/AgentApproval";
import { DragRegion } from "@/components/DragRegion";
import { OnboardingBackdrop } from "@/components/OnboardingBackdrop";

type Screen =
  | { name: "loading" }
  | { name: "error"; message: string }
  | { name: "activate" }
  | { name: "setup"; status: Status }
  | { name: "recovery"; recoveryKey: string }
  | { name: "locked"; status: Status }
  | { name: "new-password" }
  | { name: "vault" };

/** Screens shown before the vault opens, which sit on the dithered backdrop. */
const ONBOARDING = new Set<Screen["name"]>(["activate", "setup", "recovery", "locked", "new-password"]);

export default function App() {
  const [current, setScreen] = useState<Screen>({ name: "loading" });
  // Locking doesn't take away a recovery key that isn't saved yet.
  const unsavedKey = useUnsavedRecoveryKey();
  const screen: Screen =
    current.name === "locked" && unsavedKey ? { name: "recovery", recoveryKey: unsavedKey } : current;

  const refresh = useCallback(async () => {
    try {
      const status = await api.status();
      if (!status.licensed) setScreen({ name: "activate" });
      else if (!status.configured) setScreen({ name: "setup", status });
      else if (!status.unlocked) setScreen({ name: "locked", status });
      else if (status.mustChangePassword) setScreen({ name: "new-password" });
      else setScreen({ name: "vault" });
    } catch (e) {
      setScreen({ name: "error", message: message(e) });
    }
  }, []);

  useEffect(() => {
    refresh();
    // Locked by idle timeout in Rust, or a command found the vault locked.
    const onLocked = () => refresh();
    window.addEventListener("dotsafe:locked", onLocked);
    // The license was removed in Settings.
    window.addEventListener("dotsafe:unlicensed", onLocked);
    const unlisten = listen("vault-locked", onLocked);
    return () => {
      window.removeEventListener("dotsafe:locked", onLocked);
      window.removeEventListener("dotsafe:unlicensed", onLocked);
      unlisten.then((f) => f());
    };
  }, [refresh]);

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={500}>
        <AnimatePresence>{ONBOARDING.has(screen.name) && <OnboardingBackdrop key="backdrop" />}</AnimatePresence>
        <CurrentScreen screen={screen} setScreen={setScreen} refresh={refresh} />
        <AgentApproval />
        <Toaster position="bottom-center" />
      </TooltipProvider>
    </MotionConfig>
  );
}

function CurrentScreen({
  screen,
  setScreen,
  refresh,
}: {
  screen: Screen;
  setScreen: (s: Screen) => void;
  refresh: () => void;
}) {
  switch (screen.name) {
    case "loading":
      return <DragRegion className="h-full" />;
    case "error":
      return (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
          <DragRegion className="fixed inset-x-0 top-0 h-12" />
          <p className="text-sm font-medium">dotsafe couldn't start</p>
          <p className="selectable max-w-sm text-muted-foreground">{screen.message}</p>
          <Button variant="outline" onClick={refresh}>
            Try again
          </Button>
        </div>
      );
    case "activate":
      return <Activate onActivated={refresh} />;
    case "setup":
      return (
        <Setup
          defaultPath={screen.status.defaultVaultPath ?? ""}
          canJoinWithCode={screen.status.canJoinWithCode}
          onCreated={(recoveryKey) => setScreen({ name: "recovery", recoveryKey })}
          onConnected={() => setScreen({ name: "vault" })}
        />
      );
    case "recovery":
      return <Recovery recoveryKey={screen.recoveryKey} onDone={refresh} />;
    case "locked":
      // Re-check status: a recovery-key unlock must set a new password first.
      return (
        <Unlock
          vaultPath={screen.status.vaultPath}
          touchId={screen.status.touchIdUnlock}
          passwordDue={screen.status.passwordDue}
          onUnlocked={refresh}
        />
      );
    case "new-password":
      return (
        <NewPassword
          onDone={() => {
            toast.success("New master password set");
            refresh();
          }}
          onLock={() => api.lock().then(refresh)}
        />
      );
    case "vault":
      return <VaultScreen onLocked={refresh} />;
  }
}
