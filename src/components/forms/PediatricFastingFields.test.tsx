// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react"
import { useForm } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import { PEDIATRIC_FASTING_CATEGORIES } from "@lospor/core/pediatric"
import type { PreopData } from "@/components/forms/preopSchema"

vi.mock("next-intl", () => ({ useTranslations: () => (key: string, values?: Record<string, unknown>) => (values ? `${key}:${Object.values(values).join("|")}` : key) }))

import { PediatricFastingFields } from "./PediatricFastingFields"

let values: () => Partial<PreopData>
function Harness({ defaults }: { defaults?: Partial<PreopData> }) {
  const { control, setValue, getValues } = useForm<PreopData>({ defaultValues: defaults as PreopData })
  values = () => getValues()
  return <PediatricFastingFields control={control} setValue={setValue} />
}
const category = PEDIATRIC_FASTING_CATEGORIES[0]!
const id = `npo-${category}`

describe("the fasting hours (10.9.0)", () => {
  it("are chosen on a scrolling wheel in a floating card, not typed into a box", () => {
    const { container } = render(<Harness />)
    expect(container.querySelector("input[type=number]")).toBeNull()
    expect(screen.queryByTestId(`${id}-card`)).toBeNull()
    fireEvent.click(screen.getByTestId(`${id}-hours`))
    const card = screen.getByTestId(`${id}-card`)
    expect(card.className).toContain("absolute")
    expect(screen.getByTestId(`${id}-wheel`).getAttribute("role")).toBe("listbox")
  })

  it("take the value picked on the wheel, half hours included", () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId(`${id}-hours`))
    const options = Array.from(screen.getByTestId(`${id}-wheel`).querySelectorAll("[role=option]"))
    fireEvent.click(options.find(option => option.textContent === "6.5")!)
    fireEvent.click(screen.getByTestId(`${id}-set`))
    expect(values().pediatricFasting).toEqual([expect.objectContaining({ category, hoursBefore: 6.5 })])
    expect(screen.getByTestId(`${id}-hours`).textContent).toBe("6.5")
    expect(screen.queryByTestId(`${id}-card`)).toBeNull()
  })

  it("can be cleared again, and start on the policy minimum", () => {
    render(<Harness defaults={{ pediatricFasting: [{ category, hoursBefore: 4, policyId: "p", policyVersion: "1" }] } as never} />)
    expect(screen.getByTestId(`${id}-hours`).textContent).toBe("4")
    fireEvent.click(screen.getByTestId(`${id}-hours`))
    fireEvent.click(screen.getByTestId(`${id}-clear`))
    expect(values().pediatricFasting).toEqual([])
  })
})
