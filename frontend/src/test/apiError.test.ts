import { afterEach, beforeEach, describe, it, expect } from "vitest";
import { apiErrorMessage } from "../lib/apiError";

const err = (detail: unknown) => ({ response: { data: { detail } } });

describe("apiErrorMessage", () => {
  it("uses a string detail", () => {
    expect(apiErrorMessage(err("Not your listing"), "x")).toBe("Not your listing");
  });
  it("turns a 422 list into text instead of crashing", () => {
    const d = [{ loc: ["body", "description"], msg: "String should have at least 1 character", type: "string_too_short" }];
    expect(apiErrorMessage(err(d), "x")).toBe("description: String should have at least 1 character");
  });
  it("falls back otherwise", () => {
    expect(apiErrorMessage(new Error("network"), "Failed")).toBe("Failed");
    expect(apiErrorMessage(err({ weird: 1 }), "Failed")).toBe("Failed");
  });
});

describe("apiErrorMessage in Spanish", () => {
  beforeEach(() => { document.documentElement.lang = "es"; });
  afterEach(() => { document.documentElement.lang = "en"; });

  it("translates what the server says", () => {
    expect(apiErrorMessage(err("This photo is too large"), "x")).toBe("Esta foto es demasiado grande");
  });
  it("uses the page's own text rather than English it doesn't know", () => {
    expect(apiErrorMessage(err("Something new"), "No se pudo guardar")).toBe("No se pudo guardar");
    expect(apiErrorMessage(err([{ loc: ["body", "title"], msg: "too long" }]), "No se pudo guardar")).toBe("No se pudo guardar");
  });
});
