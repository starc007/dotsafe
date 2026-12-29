import { useSyncExternalStore } from "react";

/** A new recovery key the user hasn't confirmed saving. Kept outside the
 * screens, because the vault can lock while it's on show, and the old key
 * already stopped working. */
let unsaved: string | null = null;
const listeners = new Set<() => void>();

function set(key: string | null) {
  unsaved = key;
  for (const listener of listeners) listener();
}

/** Keeps a key the backend just made until `recoveryKeySaved`. */
export function keepRecoveryKey(key: string) {
  set(key);
  return key;
}

export const recoveryKeySaved = () => set(null);

export function useUnsavedRecoveryKey() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => unsaved,
  );
}
