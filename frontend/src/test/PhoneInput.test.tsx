import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import PhoneInput from "../components/PhoneInput";
import { LanguageProvider } from "../contexts/LanguageContext";

function setup(initial = "") {
  const saved = vi.fn();
  function Field() {
    const [value, setValue] = useState(initial);
    return <PhoneInput id="phone" value={value} onChange={(v) => { saved(v); setValue(v); }} />;
  }
  render(<LanguageProvider><label htmlFor="phone">Phone</label><Field /></LanguageProvider>);
  return { saved, input: screen.getByLabelText("Phone") };
}
const paste = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });

describe("PhoneInput", () => {
  it.each([
    ["560 1234", "+297 5601234"],
    ["+297 560 1234", "+297 5601234"],
    ["00297 560 1234", "+297 5601234"],
    ["297 5601234", "+297 5601234"],
    ["+31 6 12345678", "+31 612345678"],
    ["0031 (0)6 12345678", "+31 612345678"],
    ["+599 9 5601234", "+599 95601234"],
  ])("%s is saved as %s", (typed, stored) => {
    const { saved, input } = setup();
    paste(input, typed);
    expect(saved).toHaveBeenLastCalledWith(stored);
  });

  it("works when a number with + is typed one key at a time", () => {
    const { saved, input } = setup("+297 5601234");
    for (const key of ["+", ..."31612345678"]) paste(input, key === "+" ? "+" : (input as HTMLInputElement).value + key);
    expect(saved).toHaveBeenLastCalledWith("+31 612345678");
    expect(screen.getByRole("button", { name: /\+31/ })).toBeInTheDocument();
  });

  it("drops the leading 0 people use at home", () => {
    const { saved, input } = setup("+31 612345678");
    paste(input, "0687654321");
    expect(saved).toHaveBeenLastCalledWith("+31 687654321");
    expect(input).toHaveValue("0687654321");
  });

  it("keeps a short number that happens to start like the country code", () => {
    const { saved, input } = setup();
    paste(input, "2971234");
    expect(saved).toHaveBeenLastCalledWith("+297 2971234");
  });
});
