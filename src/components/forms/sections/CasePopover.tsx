"use client"

import { useEffect, useRef, type ReactNode } from "react"

/**
 * A card that floats over the form under the control that opened it (10.9.0): it takes no room in the page, so opening it
 * never pushes the sections below it down. Escape or a press outside closes it.
 */
export function CasePopover({ onClose, children, testId, tone }: {
  onClose: () => void
  children: ReactNode
  testId: string
  tone: "start" | "end"
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose() }
    const onPointer = (event: PointerEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose()
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("pointerdown", onPointer)
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onPointer) }
  }, [onClose])
  const border = tone === "start" ? "border-blue-200 dark:border-blue-800" : "border-red-200 dark:border-red-800"
  return (
    <div
      ref={ref}
      role="dialog"
      data-testid={testId}
      className={`absolute left-0 top-full z-40 mt-1 w-72 max-w-[calc(100vw-2rem)] space-y-3 rounded-xl border bg-white p-3 shadow-xl dark:bg-[#1f1f1f] ${border}`}
    >
      {children}
    </div>
  )
}
