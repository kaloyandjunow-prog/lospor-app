// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { CaseTimeWheel } from "./CaseTimeWheel"

vi.mock("next-intl", () => ({ useLocale: () => "en" }))

describe("CaseTimeWheel", () => {
  it("shows 24-hour wheels and no browser time field, with the time typed as digits", () => {
    const onChange = vi.fn()
    const { container } = render(<CaseTimeWheel value="23:55" onChange={onChange} outside={false} />)
    expect(container.querySelector("input[type=time]")).toBeNull()
    expect(container.querySelector("input[type=datetime-local]")).toBeNull()
    fireEvent.change(screen.getByTestId("time-wheel-typed"), { target: { value: "0005" } })
    expect(onChange).toHaveBeenCalledWith("00:05")
    expect(screen.queryByTestId("case-time-wheel-outside")).toBeNull()
  })

  it("says when the time is outside the case", () => {
    render(<CaseTimeWheel value="23:45" onChange={vi.fn()} outside />)
    expect(screen.getByTestId("case-time-wheel-outside").textContent).toBe("That time is outside the case")
  })
})
