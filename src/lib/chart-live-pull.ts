"use client"

import { portalHost } from "@/lib/portal-host"

/**
 * When the web chart may take in a colleague's entries (10.15.0, with editing cues on): only while the person at
 * this screen is not in the middle of something. Replacing the log under a drag, an open dose popup or a menu
 * could close it or point it at another entry, so the pull waits until the screen is quiet.
 */

/** Dispatched on window after the chart took in entries made on another screen. */
export const INTRAOP_REMOTE_LOG_EVENT = "lospor:intraop-remote-log"

/** How long after the last tap, click or key the screen still counts as in use. */
export const CHART_QUIET_MS = 3_000

let installed = false
let pressed = false
let dragging = false
let lastActive = 0

function install() {
  if (installed || typeof window === "undefined") return
  installed = true
  const touch = () => { lastActive = Date.now() }
  window.addEventListener("pointerdown", () => { pressed = true; touch() }, true)
  window.addEventListener("pointerup", () => { pressed = false; touch() }, true)
  window.addEventListener("pointercancel", () => { pressed = false; touch() }, true)
  window.addEventListener("keydown", touch, true)
  window.addEventListener("dragstart", () => { dragging = true; touch() }, true)
  window.addEventListener("dragend", () => { dragging = false; touch() }, true)
  window.addEventListener("drop", () => { dragging = false; touch() }, true)
}
install()

const NOT_AN_OVERLAY = new Set(["SCRIPT", "STYLE", "LINK", "TEMPLATE", "NOSCRIPT", "SECTION"])

/**
 * Whether a popup, menu or dialog is open: each of them is drawn straight into the page's body (or the
 * full-screen element) with a fixed position, usually a full-screen layer that closes it. Notices (a section)
 * and the browser's own elements (custom tags) are not popups. A layer that never takes a tap (pointer-events none)
 * or is marked data-not-an-overlay (a standing banner or toast) is not one either: it would otherwise hold every
 * colleague's change back for as long as it stayed on screen.
 */
export function chartOverlayOpen(host: HTMLElement = portalHost()): boolean {
  for (const el of Array.from(host.children)) {
    if (NOT_AN_OVERLAY.has(el.tagName) || el.tagName.includes("-") || !(el instanceof HTMLElement)) continue
    if (el.dataset.activitySlot !== undefined || el.dataset.notAnOverlay !== undefined) continue
    const style = getComputedStyle(el)
    if (style.position === "fixed" && style.pointerEvents !== "none") return true
  }
  return false
}

/** Typing into the chart (an inline dose, a value) or into a popup. */
function editingInChart(): boolean {
  const active = document.activeElement
  if (!active || !active.matches("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return false
  return !!active.closest("[data-intraop-chart-root]") || active.closest("main") === null
}

export function chartLooksBusy(now = Date.now()): boolean {
  if (typeof document === "undefined") return true
  return pressed || dragging || now - lastActive < CHART_QUIET_MS || editingInChart() || chartOverlayOpen()
}

/** Typing anywhere in the page, or a box left with the cursor in it. */
function editingText(): boolean {
  const active = document.activeElement
  if (!active || !active.matches("textarea, select, [contenteditable=''], [contenteditable='true'], input")) return false
  return !(active instanceof HTMLInputElement) || !["checkbox", "radio", "button", "submit", "range"].includes(active.type)
}

/**
 * When a preop or postop form may take in a colleague's change (10.15.0): as for the chart, and also not while
 * the cursor is in any box -- a value replaced under it would jump the cursor or swallow what is typed next.
 */
export function formLooksBusy(now = Date.now()): boolean {
  if (typeof document === "undefined") return true
  return pressed || dragging || now - lastActive < CHART_QUIET_MS || editingText() || chartOverlayOpen()
}

/** For tests: forget what was tapped. */
export function resetChartActivityForTests() {
  pressed = false
  dragging = false
  lastActive = 0
}
