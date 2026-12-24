import { act, fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { resetCategoryTree } from "../hooks/useCategoryTree";
import Listings from "../pages/Listings";
import { apiError, renderAt } from "./helpers";

vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../components/SEO", () => ({ default: () => null }));

const ad = (id: string) => ({ id, title: `Ad ${id}`, price: "5.00", condition: "good", status: "active", images: [], thumbnails: [], thumbnail: null, view_count: 0 });
const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => ad(String(from + i)));

let reachBottom: () => void;
let answer: (url: string) => Promise<{ data: unknown }>;
let requests: string[];

const open = (path = "/listings") => renderAt(path, <Routes><Route path="/listings" element={<Listings />} /></Routes>);
const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("Listings", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetCategoryTree();
    requests = [];
    vi.stubGlobal("IntersectionObserver", class {
      constructor(cb: (e: unknown[]) => void) { reachBottom = () => cb([{ isIntersecting: true }]); }
      observe() {}
      disconnect() { reachBottom = () => {}; }
    });
    vi.spyOn(api, "get").mockImplementation((url: string) => {
      if (!url.startsWith("/listings?")) return Promise.resolve({ data: url.includes("counts") ? {} : [] });
      requests.push(url);
      return answer(url);
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("says that loading failed instead of that nothing was found", async () => {
    answer = () => Promise.reject(apiError(502));
    open();
    await settle();
    expect(screen.queryByText("No listings found")).toBeNull();
    answer = () => Promise.resolve({ data: page(0, 1) });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(screen.getByText("Ad 0")).toBeInTheDocument();
  });

  it("stops after a failed next page until asked to try again", async () => {
    answer = (url) => url.includes("skip=0") ? Promise.resolve({ data: page(0, 24) }) : Promise.reject(apiError());
    open();
    await settle();
    await act(async () => reachBottom());
    await settle(3000);
    act(() => reachBottom());
    expect(requests).toHaveLength(2);
    answer = () => Promise.resolve({ data: page(24, 1) });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(screen.getByText("Ad 0")).toBeInTheDocument();
    expect(screen.getByText("Ad 24")).toBeInTheDocument();
  });

  it("drops a next page that arrives after the filters changed", async () => {
    let late!: (v: { data: unknown }) => void;
    answer = (url) => url.includes("skip=24") ? new Promise((r) => { late = r; }) : Promise.resolve({ data: page(url.includes("sort_by=views") ? 500 : 0, 24) });
    open();
    await settle();
    await act(async () => reachBottom());
    fireEvent.click(screen.getByRole("button", { name: "Popular" }));
    await settle();
    await act(async () => late({ data: page(24, 1) }));
    expect(screen.getByText("Ad 500")).toBeInTheDocument();
    expect(screen.queryByText("Ad 24")).toBeNull();
  });

  it("searches once for a typed price", async () => {
    answer = () => Promise.resolve({ data: page(0, 1) });
    open();
    await settle();
    requests.length = 0;
    fireEvent.click(screen.getByRole("button", { name: "Price", expanded: false }));
    for (const value of ["2", "25", "250", "2500"]) {
      fireEvent.change(screen.getByLabelText("Highest price"), { target: { value } });
      await settle(80);
    }
    await settle(1000);
    expect(requests).toHaveLength(1);
    expect(screen.getByTestId("address")).toHaveTextContent("max_price=2500");
  });
});
