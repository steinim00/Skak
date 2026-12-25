import { useEffect } from "react";

/** Keeps a phone's screen on while the engine works; a sleeping phone would pause it. */
export function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let ended = false;
    // The browser drops the lock whenever the tab is hidden, and may refuse it on low battery.
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (ended) await next.release();
        else lock = next;
      } catch {
        lock = null;
      }
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, [active]);
}
