// @vitest-environment jsdom

import { fireEvent, render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { PrintBackLink } from "./PrintBackLink"

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

describe("PrintBackLink", () => {
  it("is a plain link to the case when the web opened the print page", () => {
    const view = render(<PrintBackLink href="/cases/c1" fromPhone={false}>Back</PrintBackLink>)
    expect(view.getByText("Back").closest("a")?.getAttribute("href")).toBe("/cases/c1")
    expect(view.queryByTestId("print-back-to-phone")).toBeNull()
  })

  it("closes the tab when the phone app opened it, so the phone app is in front again", () => {
    const close = vi.spyOn(window, "close").mockImplementation(() => {})
    const view = render(<PrintBackLink href="/cases/c1/preop-summary" fromPhone>Back</PrintBackLink>)
    fireEvent.click(view.getByTestId("print-back-to-phone"))
    expect(close).toHaveBeenCalledTimes(1)
  })
})
