"use client"

import { useEffect } from "react"
import { usePathname } from "next/navigation"
import { installFieldCentring } from "@/lib/centre-field"

/**
 * Two rules for the whole web app (10.8.0).
 *
 * - No browser context menu (right click, or a long press on a tablet), except
 *   on the sign-in screen (a password manager or paste may be needed there),
 *   and inside anything marked `data-allow-context-menu`. The two-factor code
 *   field is marked `data-no-context-menu` and never has one, sign-in or not.
 * - The field being typed in goes to the middle of what is visible above the
 *   on-screen keyboard as soon as it is touched, not once typing starts.
 */
const CONTEXT_MENU_PATHS = ["/login"]

export function GlobalInteractionGuards() {
  const pathname = usePathname()

  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if ((event.target as Element | null)?.closest?.("[data-no-context-menu]")) { event.preventDefault(); return }
      if (CONTEXT_MENU_PATHS.some(path => pathname?.startsWith(path))) return
      if ((event.target as Element | null)?.closest?.("[data-allow-context-menu]")) return
      event.preventDefault()
    }
    document.addEventListener("contextmenu", onContextMenu)
    return () => document.removeEventListener("contextmenu", onContextMenu)
  }, [pathname])

  useEffect(() => installFieldCentring(), [])

  return null
}
