import { parseClockZone, setDeploymentClockZone } from "@lospor/core/clinical-zone"

/**
 * The deployment's clinical time zone on the web (10.9.0): read once from /api/capabilities when the app starts, and kept
 * in this browser for the next start without a network. A zone does not go stale the way a clock offset does: it changes
 * only when the hospital changes it in Status, and the next answer replaces it. Serverless declares none.
 */
const KEY = "lospor.clockZone"

function remembered(): string | null {
  try { return globalThis.localStorage?.getItem(KEY) ?? null } catch { return null }
}

function remember(zone: string | null): void {
  try {
    if (zone) globalThis.localStorage?.setItem(KEY, zone)
    else globalThis.localStorage?.removeItem(KEY)
  } catch { /* private window: the zone is read again next time */ }
}

let started = false

export function initClockZone(fetcher: () => Promise<Response> = () => fetch("/api/capabilities", { cache: "no-store", credentials: "same-origin" })): Promise<void> {
  if (started) return Promise.resolve()
  started = true
  setDeploymentClockZone(remembered())
  return fetcher()
    .then(async response => {
      if (!response.ok) return
      const zone = parseClockZone(await response.json().catch(() => null))
      setDeploymentClockZone(zone)
      remember(zone)
    })
    .catch(() => { /* offline: the remembered zone stands */ })
}

/** For tests. */
export function resetClockZoneForTests(): void {
  started = false
  setDeploymentClockZone(null)
}
