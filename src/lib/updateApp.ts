/**
 * Fetch the newest version of the app and restart it.
 * The browser normally looks for a new version only when the app is freshly
 * opened, so a phone that keeps the app alive never saw updates until the
 * user logged out. This asks for the update on demand, waits for the new
 * version to take over, then reloads. Unsent offline data lives in the
 * phone's database, so a reload never loses it.
 */
export type UpdateResult = "offline" | "reloading";

export async function updateApp(): Promise<UpdateResult> {
  if (!navigator.onLine) return "offline";
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        const taken = new Promise<void>((resolve) => {
          navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
          window.setTimeout(resolve, 15000); // never hang
        });
        await reg.update();
        if (reg.waiting) reg.waiting.postMessage({ type: "SKIP_WAITING" });
        // a new version is downloading: give it time to take over before reloading
        if (reg.installing || reg.waiting) await taken;
      }
    }
  } catch {
    /* fall through to a plain reload */
  }
  window.location.reload();
  return "reloading";
}
