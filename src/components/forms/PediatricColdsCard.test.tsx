// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react"
import { useForm, useWatch } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import { schema as preopSchema, type PreopData } from "@/components/forms/preopSchema"
import { PediatricColdsCard } from "./PediatricColdsCard"

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }))

function Harness() {
  const { control, setValue } = useForm<PreopData>({ defaultValues: { coldsApplicable: false } as never })
  const [applicable, onset] = useWatch({ control, name: ["coldsApplicable", "coldsOnset"] })
  return <>
    <span data-testid="applicable">{String(applicable)}</span>
    <span data-testid="onset">{onset === undefined ? "undefined" : JSON.stringify(onset)}</span>
    <PediatricColdsCard control={control} setValue={setValue} />
  </>
}
const onsetValue = () => {
  const text = screen.getByTestId("onset").textContent ?? ""
  return text === "undefined" ? undefined : JSON.parse(text) as string
}

describe("the COLDS card (10.9.0)", () => {
  it("has a whole-card switch for whether COLDS applies, not a tick box beside a label", () => {
    render(<Harness />)
    const toggle = screen.getByTestId("colds-applicable")
    expect(toggle.getAttribute("role")).toBe("switch")
    expect(toggle.getAttribute("aria-checked")).toBe("false")
    expect(document.querySelector("input[type=checkbox], [role=checkbox]")).toBeNull()
    fireEvent.click(toggle)
    expect(screen.getByTestId("applicable").textContent).toBe("true")
    expect(screen.getByTestId("colds-applicable").getAttribute("aria-checked")).toBe("true")
  })

  it("going back to Choose clears the answer instead of leaving a value the form refuses", () => {
    render(<Harness />)
    fireEvent.click(screen.getByTestId("colds-applicable"))
    const onset = screen.getAllByRole("combobox")[1] as HTMLSelectElement
    fireEvent.change(onset, { target: { value: "TWO_TO_4_WEEKS" } })
    expect(onsetValue()).toBe("TWO_TO_4_WEEKS")
    fireEvent.change(onset, { target: { value: "" } })
    expect(onsetValue()).toBeUndefined()
    expect(preopSchema.shape.coldsOnset.safeParse(onsetValue()).success).toBe(true)
    // What the card used to write: the schema refuses it, which blocked Continue.
    expect(preopSchema.shape.coldsOnset.safeParse("").success).toBe(false)
  })
})
