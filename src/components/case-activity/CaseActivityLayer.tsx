"use client"

import { useEffect, useState } from "react"
import { createPortal } from "react-dom"
import { useTranslations } from "next-intl"
import {
  caseActivityInitials,
  caseActivitySection,
  caseActivityTime,
  type CaseActivityPart,
} from "@lospor/core/case-activity"
import { reportCaseSection, useCaseActivityStore } from "@/lib/case-activity-store"
import { useCaseActivityView, type CaseActivityView } from "@/hooks/useCaseActivity"
import { ActivityChip } from "@/components/case-activity/ActivityChip"

/**
 * Editing cues on the web case page (10.15.0), drawn onto what the page already marks rather than threaded
 * through every form: the section anchors (`preop-sec-airway`), the jump links that point at them
 * (`data-activity-anchor`), and the chart's entries and lanes (`data-tt-point`, `data-tt-lane`).
 *
 * It says which section is on screen, puts "Last change" on each section, the people on a section on its
 * link, the people entering into a lane on its name, and glows what another person changed a moment ago.
 * Off (the cloud, or a hospital that has not switched it on), it draws nothing and changes nothing.
 */

/** The web's anchor names, by the section keys the apps share. */
const PREOP_ANCHOR_KEY: Record<string, string> = {
  demographics: "patient", ai: "ai", case: "case", history: "history", medications: "meds", anamnesis: "anamnesis",
  vitals: "exam", airway: "airway", labs: "labs", risk: "risk", planned: "planned", premedication: "premedication",
  fasting: "fasting", "ward-orders": "wardOrders", "medication-instructions": "medInstructions", notes: "case",
}

/** The chart's lanes, by the lanes the apps share. */
const LANE_KEY: Record<string, string> = { drugs: "drugs", events: "events", gas: "agents", jet: "agents" }

export function activitySectionOfAnchor(part: CaseActivityPart, anchorId: string): string | null {
  const prefix = `${part}-sec-`
  if (!anchorId.startsWith(prefix)) return null
  const id = anchorId.slice(prefix.length)
  if (part === "preop") return PREOP_ANCHOR_KEY[id] ? caseActivitySection("preop", PREOP_ANCHOR_KEY[id]) : null
  if (part === "postop") return caseActivitySection("postop", id)
  return caseActivitySection("intraop")
}

const NOTHING_FOUND: Found = { anchors: [], links: [], lanes: [] }

type Found = { anchors: { el: HTMLElement; key: string }[]; links: { el: HTMLElement; key: string }[]; lanes: { el: HTMLElement; key: string }[] }

function scan(part: CaseActivityPart): Found {
  const anchors: Found["anchors"] = []
  for (const el of document.querySelectorAll<HTMLElement>(`[id^="${part}-sec-"]`)) {
    const key = activitySectionOfAnchor(part, el.id)
    if (key && part !== "intraop") anchors.push({ el, key })
  }
  const links: Found["links"] = []
  for (const el of document.querySelectorAll<HTMLElement>(`[data-activity-anchor^="${part}-sec-"]`)) {
    const key = activitySectionOfAnchor(part, el.dataset.activityAnchor ?? "")
    if (key) links.push({ el, key })
  }
  const lanes: Found["lanes"] = []
  if (part === "intraop") {
    for (const el of document.querySelectorAll<HTMLElement>("[data-tt-lane] [data-tt-label]")) {
      const lane = LANE_KEY[el.closest<HTMLElement>("[data-tt-lane]")?.dataset.ttLane ?? ""]
      if (lane) lanes.push({ el, key: caseActivitySection("intraop", lane) })
    }
  }
  return { anchors, links, lanes }
}

/** A container of our own inside a page element, so React never has to reconcile a node it did not make. */
function slotIn(host: HTMLElement, name: string, style: Partial<CSSStyleDeclaration>): HTMLElement {
  let slot = host.querySelector<HTMLElement>(`:scope > [data-activity-slot="${name}"]`)
  if (!slot) {
    slot = document.createElement("span")
    slot.dataset.activitySlot = name
    Object.assign(slot.style, style)
    if (getComputedStyle(host).position === "static") host.style.position = "relative"
    host.appendChild(slot)
  }
  return slot
}

function setGlow(el: HTMLElement, colour: string | null) {
  if (colour) {
    el.dataset.activityGlow = ""
    el.style.setProperty("outline", `2px solid ${colour}`)
    el.style.setProperty("outline-offset", "2px")
    el.style.setProperty("box-shadow", `0 0 16px ${colour}88`)
  } else if (el.dataset.activityGlow !== undefined) {
    delete el.dataset.activityGlow
    el.style.removeProperty("outline")
    el.style.removeProperty("outline-offset")
    el.style.removeProperty("box-shadow")
  }
}

export function CaseActivityLayer({ caseId, part, enabled = true }: { caseId: string | null; part: CaseActivityPart | null; enabled?: boolean }) {
  const snapshot = useCaseActivityStore(caseId, enabled && !!part)
  const view = useCaseActivityView(snapshot)
  const [scanned, setFound] = useState<Found>(NOTHING_FOUND)
  const on = view.enabled && !!part && !!caseId
  const found = on ? scanned : NOTHING_FOUND

  // What the page shows changes as it loads and as tabs switch: look again now and then (cheap selectors).
  useEffect(() => {
    if (!on || !part) return
    const look = () => setFound(scan(part))
    const first = setTimeout(look, 0)
    const timer = setInterval(look, 2_000)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [on, part])

  // Which section is on screen: the first anchor in the upper part of the window.
  useEffect(() => {
    if (!on || !part || !caseId) return
    if (part === "intraop") { reportCaseSection(caseId, caseActivitySection("intraop")); return }
    if (typeof IntersectionObserver === "undefined" || found.anchors.length === 0) return
    const visible = new Set<HTMLElement>()
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visible.add(entry.target as HTMLElement)
        else visible.delete(entry.target as HTMLElement)
      }
      const first = found.anchors.find(anchor => visible.has(anchor.el))
      if (first) reportCaseSection(caseId, first.key as never)
    }, { rootMargin: "-10% 0px -60% 0px" })
    found.anchors.forEach(anchor => observer.observe(anchor.el))
    return () => observer.disconnect()
  }, [caseId, found.anchors, on, part])

  // The glow on sections and chart entries, set on the page's own elements and taken off again.
  useEffect(() => {
    if (!on) return
    const lit: HTMLElement[] = []
    for (const anchor of found.anchors) {
      const by = view.glow.sections[anchor.key]
      const target = (anchor.el.firstElementChild as HTMLElement | null) ?? anchor.el
      if (by) { setGlow(target, view.colourOf(by)); lit.push(target) }
    }
    for (const [eventId, by] of Object.entries(view.glow.entries)) {
      for (const el of document.querySelectorAll<HTMLElement>(`[data-tt-point="${CSS.escape(eventId)}"]`)) {
        setGlow(el, view.colourOf(by))
        lit.push(el)
      }
    }
    return () => { for (const el of lit) setGlow(el, null) }
  }, [found.anchors, on, view])

  if (!on) return null
  // The entries glowing now, each with its tag of initials.
  const glowing = Object.entries(view.glow.entries).flatMap(([eventId, by]) =>
    [...document.querySelectorAll<HTMLElement>(`[data-tt-point="${CSS.escape(eventId)}"]`)].map(el => ({ el, by, eventId })))
  return (
    <>
      {glowing.map(item => <GlowTagSlot key={`g-${item.eventId}`} host={item.el} name={view.nameOf(item.by)} colour={view.colourOf(item.by)} />)}
      {found.anchors.map(anchor => <SectionLastChangeSlot key={`a-${anchor.key}-${anchor.el.id}`} host={anchor.el} sectionKey={anchor.key} view={view} />)}
      {found.links.map((link, index) => <PeopleSlot key={`l-${index}-${link.key}`} host={link.el} people={view.peopleAt(link.key)} view={view} inline={link.el.dataset.activityInline !== undefined} />)}
      {found.lanes.map((lane, index) => <PeopleSlot key={`n-${index}-${lane.key}`} host={lane.el} people={view.peopleAt(lane.key)} view={view} inline />)}
    </>
  )
}

function SectionLastChangeSlot({ host, sectionKey, view }: { host: HTMLElement; sectionKey: string; view: CaseActivityView }) {
  const t = useTranslations("caseActivity")
  const change = view.section(sectionKey)
  if (!change) return null
  const target = (host.firstElementChild as HTMLElement | null) ?? host
  const slot = slotIn(target, "last-change", { position: "absolute", top: "10px", right: "14px", zIndex: "5", pointerEvents: "none" })
  const you = change.by === view.you
  return createPortal(
    <span data-testid={`section-last-change-${sectionKey}`} className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
      {`${t("lastChange")}:`}
      <ActivityChip name={view.nameOf(change.by)} label={you ? t("you") : undefined} colour={view.colourOf(change.by)} small />
      {caseActivityTime(change.at)}
    </span>,
    slot,
  )
}

function PeopleSlot({ host, people, view, inline = false }: { host: HTMLElement; people: ReturnType<CaseActivityView["peopleAt"]>; view: CaseActivityView; inline?: boolean }) {
  if (people.length === 0) return null
  const slot = slotIn(host, "people", inline
    ? { display: "inline-flex", gap: "2px", marginLeft: "4px", verticalAlign: "middle" }
    : { position: "absolute", top: "-9px", right: "-6px", display: "flex", gap: "2px", pointerEvents: "none", zIndex: "5" })
  return createPortal(
    <>{people.slice(0, 2).map(person => <ActivityChip key={person.userId} name={person.name} colour={view.colourOf(person.userId)} small short />)}</>,
    slot,
  )
}

function GlowTagSlot({ host, name, colour }: { host: HTMLElement; name: string; colour: string }) {
  const slot = slotIn(host, "glow-tag", { position: "absolute", top: "-8px", right: "-4px", zIndex: "6", pointerEvents: "none" })
  return createPortal(<ActivityChip name={name} colour={colour} initialsOnly testId={`entry-glow-${caseActivityInitials(name)}`} />, slot)
}
