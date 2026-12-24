import { fireEvent, render, screen } from "@testing-library/react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ErrorBoundary from "../components/ErrorBoundary";
import Modal from "../components/Modal";
import { LanguageProvider } from "../contexts/LanguageContext";
import en from "../i18n/en";
import es from "../i18n/es";
import { reloadOnce } from "../lib/chunkReload";
import { initial } from "../lib/initial";
import Privacy from "../pages/Privacy";
import { renderAt } from "./helpers";

function Boom(): never { throw new Error("boom"); }

describe("ErrorBoundary", () => {
  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => vi.restoreAllMocks());

  it("offers a reload instead of a white page, and recovers on the next page", () => {
    function Pages() {
      return (
        <>
          <Link to="/ok">go</Link>
          <ErrorBoundary resetKey={useLocation().pathname}>
            <Routes><Route path="/" element={<Boom />} /><Route path="/ok" element={<p>fine</p>} /></Routes>
          </ErrorBoundary>
        </>
      );
    }
    renderAt("/", <Pages />);
    expect(screen.getByRole("button", { name: "Reload page" })).toBeInTheDocument();
    fireEvent.click(screen.getByText("go"));
    expect(screen.getByText("fine")).toBeInTheDocument();
  });
});

describe("reloadOnce", () => {
  beforeEach(() => sessionStorage.clear());

  it("reloads after a missing file, but never in a loop", () => {
    const reload = vi.fn();
    expect(reloadOnce(reload, 1_000_000)).toBe(true);
    expect(reloadOnce(reload, 1_005_000)).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    expect(reloadOnce(reload, 1_100_000)).toBe(true);
  });
});

describe("Modal", () => {
  it("is a named dialog that closes with Escape and its button", () => {
    const onClose = vi.fn();
    render(<LanguageProvider><Modal title="Delete?" onClose={onClose}>text</Modal></LanguageProvider>);
    const dialog = screen.getByRole("dialog", { name: "Delete?" });
    fireEvent(dialog, new Event("cancel"));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe("initial", () => {
  it.each([["ann", "A"], ["", "?"], ["  ", "?"], [null, "?"], [undefined, "?"], ["😀 x", "😀"]])("%j gives %s", (name, letter) => {
    expect(initial(name)).toBe(letter);
  });
});

describe("translations", () => {
  it("has the same placeholders in both languages", () => {
    const slots = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const key of Object.keys(en) as (keyof typeof en)[]) expect(slots(es[key]), key).toBe(slots(en[key]));
  });
});

describe("Privacy page", () => {
  it.each([["en", "Privacy"], ["es", "Privacidad"]])("exists in %s", (lang, title) => {
    localStorage.setItem("lang", lang);
    renderAt("/privacy", <Privacy />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(title);
    localStorage.clear();
  });
});
