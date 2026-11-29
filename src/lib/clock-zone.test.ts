// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest"
import { deploymentClockZone } from "@lospor/core/clinical-zone"
import { initClockZone, resetClockZoneForTests } from "./clock-zone"

const answer = (body: unknown, ok = true) => () => Promise.resolve({ ok, json: () => Promise.resolve(body) } as Response)

describe("the web's clinical time zone (10.9.0)", () => {
  afterEach(() => { resetClockZoneForTests(); localStorage.clear() })

  it("takes the hospital's zone from the deployment and keeps it for the next start", async () => {
    await initClockZone(answer({ clock: { zone: "Europe/Sofia" } }))
    expect(deploymentClockZone()).toBe("Europe/Sofia")
    expect(localStorage.getItem("lospor.clockZone")).toBe("Europe/Sofia")
  })

  it("starts on the remembered zone without a network", async () => {
    localStorage.setItem("lospor.clockZone", "Europe/Sofia")
    await initClockZone(() => Promise.reject(new Error("offline")))
    expect(deploymentClockZone()).toBe("Europe/Sofia")
  })

  it("forgets a zone the deployment no longer declares (serverless)", async () => {
    localStorage.setItem("lospor.clockZone", "Europe/Sofia")
    await initClockZone(answer({ clock: { zone: null } }))
    expect(deploymentClockZone()).toBeNull()
    expect(localStorage.getItem("lospor.clockZone")).toBeNull()
  })

  it("keeps the remembered zone when the answer is an error", async () => {
    localStorage.setItem("lospor.clockZone", "Europe/Sofia")
    await initClockZone(answer(null, false))
    expect(deploymentClockZone()).toBe("Europe/Sofia")
  })
})
