import { test, expect, type APIRequestContext, type Page } from "@playwright/test"
import { createRequire } from "node:module"
import { join } from "node:path"
import { contextFor, JSON_HEADERS } from "./roles"

/**
 * Editing cues and the live web chart (10.15.0): with the hospital's switch on, an entry another person makes
 * comes into the open web chart without a reload, glows, names its author when tapped, and the person at the
 * chart can go on charting over it. With the switch off (the cloud) the chart is as before: no live pull.
 */
test.describe.configure({ timeout: 240_000 })

type PgClient = { connect(): Promise<void>; query(sql: string, values?: unknown[]): Promise<unknown>; end(): Promise<void> }
const databaseUrl = process.env.E2E_DATABASE_URL ?? "postgresql://lospor:lospor-e2e@127.0.0.1:55433/lospor_e2e"

async function setCues(enabled: boolean | null) {
  const fromApi = createRequire(join(__dirname, "..", "..", "lospor-api", "package.json"))
  const { Client } = fromApi("pg") as { Client: new (options: { connectionString: string }) => PgClient }
  const db = new Client({ connectionString: databaseUrl })
  await db.connect()
  if (enabled === null) await db.query(`DELETE FROM "CaseActivityPolicy" WHERE id = 'local'`)
  else await db.query(`INSERT INTO "CaseActivityPolicy" (id, enabled, "updatedAt") VALUES ('local', $1, now())
    ON CONFLICT (id) DO UPDATE SET enabled = $1, "updatedAt" = now()`, [enabled])
  await db.end()
}

const minutesAgo = (minutes: number) => new Date(Math.floor((Date.now() - minutes * 60_000) / 60_000) * 60_000).toISOString()

async function revision(request: APIRequestContext, id: string) {
  const body = await (await request.get(`/api/cases/${id}`)).json() as { intraop?: { syncRevision?: number } }
  return body.intraop?.syncRevision ?? 0
}

async function addDrug(request: APIRequestContext, id: string, eventId: string, name: string, minutes: number) {
  const response = await request.post(`/api/cases/${id}/events`, {
    headers: { ...JSON_HEADERS, "x-lospor-intraop-revision": String(await revision(request, id)) },
    data: { id: eventId, type: "drug", ts: minutesAgo(minutes), name, dose: "4", unit: "mg" },
  })
  expect(response.status(), await response.text()).toBe(200)
}

async function logIds(request: APIRequestContext, id: string) {
  const body = await (await request.get(`/api/cases/${id}`)).json() as { intraop?: { keyEvents?: { log?: { id: string }[] } } }
  return (body.intraop?.keyEvents?.log ?? []).map(event => event.id)
}

async function openChart(page: Page, id: string) {
  await page.addInitScript(() => window.localStorage.setItem("tourCompleted", "1"))
  await page.goto(`/cases/new?continue=${id}&step=1`, { waitUntil: "domcontentloaded" })
  await page.locator('[data-tour="intraop-timetable"]').waitFor({ state: "visible", timeout: 60_000 })
}

for (const on of [true, false]) {
  test(`a colleague's chart entry ${on ? "comes into the open web chart" : "waits for a reload with editing cues off"}`, async ({ browser }) => {
    await setCues(on ? true : null)
    const doctorContext = await contextFor(browser, "hod-a")
    const colleagueContext = await contextFor(browser, "admin")
    const doctor = await doctorContext.newPage()
    const colleague = colleagueContext.request
    let caseId: string | null = null
    try {
      const created = await doctorContext.request.post("/api/cases", {
        headers: JSON_HEADERS,
        data: {
          preop: { ageYears: 58, sex: "FEMALE", heightCm: 165, weightKg: 70, clinicalMode: "ADULT", diagnoses: [{ label: "Cholelithiasis" }] },
          intraop: { startedAt: minutesAgo(40), timezone: "Europe/Sofia", techniques: ["GENERAL_TIVA"], nbpMonitor: true, ecg: true, spO2Monitor: true },
        },
      })
      expect(created.status(), await created.text()).toBe(201)
      caseId = (await created.json() as { id: string }).id
      await addDrug(doctorContext.request, caseId, `own-${caseId}`, "Propofol", 35)

      await openChart(doctor, caseId)
      await colleague.post(`/api/cases/${caseId}/presence`, { headers: JSON_HEADERS, data: { deviceId: "colleague", section: "intraop:drugs" } })
      // Quiet for the pull: nothing tapped while the colleague charts.
      await doctor.waitForTimeout(4_000)
      const theirs = `theirs-${caseId}`
      await addDrug(colleague, caseId, theirs, "Ondansetron", 5)
      const entry = doctor.locator(`[data-tt-point="${theirs}"]`)

      if (!on) {
        await doctor.waitForTimeout(15_000)
        await expect(entry, "off: no live pull, as before").toHaveCount(0)
        return
      }

      await expect(entry, "on: the colleague's entry arrives without a reload").toBeVisible({ timeout: 20_000 })
      await expect(doctor.locator(`[data-tt-point="${theirs}"][data-activity-glow]`)).toBeVisible()
      // Glows after the doctor's own entry is still there: nothing of theirs was lost in the pull.
      await expect(doctor.locator(`[data-tt-point="own-${caseId}"]`)).toBeVisible()

      // Tapped, it names who entered it; the doctor then deletes it, on a chart whose revision moved under them.
      await entry.click()
      await expect(doctor.getByTestId("cell-menu-authors")).toContainText("entered")
      await doctor.getByRole("menuitem", { name: /^(Delete|Изтрий)$/ }).click()
      await expect.poll(() => logIds(doctorContext.request, caseId!), { timeout: 30_000 }).not.toContain(theirs)
      expect(await logIds(doctorContext.request, caseId)).toContain(`own-${caseId}`)
    } finally {
      await doctor.goto("about:blank").catch(() => {})
      if (caseId) await doctorContext.request.delete(`/api/cases/${caseId}`, { headers: JSON_HEADERS }).catch(() => {})
      await doctorContext.close()
      await colleagueContext.close()
      await setCues(null)
    }
  })
}
