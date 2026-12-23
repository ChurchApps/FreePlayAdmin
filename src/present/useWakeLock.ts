import React from "react";

/** Keeps the computer awake while presenting. The browser drops the lock whenever the tab is hidden, so take it again when it is back. */
export const useWakeLock = () => {
  React.useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let stopped = false;
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      if (stopped || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      try {
        const taken = await navigator.wakeLock.request("screen");
        if (stopped) taken.release().catch(() => {});
        else {
          lock?.release().catch(() => {});
          lock = taken;
        }
      } catch {
        // Refused, for example on low battery. The next return to the tab tries again.
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", request);
      lock?.release().catch(() => {});
    };
  }, []);
};
