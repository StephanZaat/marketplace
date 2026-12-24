import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { resetCategoryTree } from "../hooks/useCategoryTree";
import Profile from "../pages/Profile";
import { apiError, renderAt } from "./helpers";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null, loading: false }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../contexts/FavoritesContext", () => ({ useFavorites: () => ({ favoriteIds: new Set(["f1"]), toggle: vi.fn() }) }));
vi.mock("../components/ListingCard", () => ({ default: ({ listing }: { listing: { title: string } }) => <p>{listing.title}</p> }));

const person = { id: "u1", full_name: "Ann", avatar_url: null, languages: "spanish", location: null, contact_method: null, created_at: "2026-05-02T12:00:00Z" };
const ad = (id: string) => ({ id, title: `Ad ${id}` });
const answers: Record<string, unknown> = {};
let get: ReturnType<typeof vi.spyOn>;

function open(userId: string | null) {
  auth.user = userId ? { id: userId } : null;
  return renderAt("/profile/u1", <Routes><Route path="/profile/:userId" element={<Profile />} /></Routes>);
}
const tab = (name: RegExp) => fireEvent.click(screen.getByRole("tab", { name }));

describe("Profile", () => {
  beforeEach(() => {
    localStorage.clear();
    resetCategoryTree();
    auth.loading = false;
    for (const key of Object.keys(answers)) delete answers[key];
    Object.assign(answers, {
      "/users/u1": person, "/ratings/user/u1": { as_seller: { count: 0 }, as_buyer: { count: 0 } }, "/ratings/pending": [],
      "/listings active": [ad("1")], "/listings sold": [ad("2")], "/listings expired": [ad("3")], "/listings pending": [],
      "/favorites": [ad("f1")], "/alerts/categories": ["id-cars"],
      "/categories/tree": [{ id: "id-cars", name: "Cars", children: [], listing_count: 1 }],
    });
    get = vi.spyOn(api, "get").mockImplementation((async (url: string, config?: { params?: { status?: string } }) => {
      const answer = answers[url === "/listings" ? `/listings ${config?.params?.status ?? "active"}` : url];
      if (answer instanceof Error) throw answer;
      return { data: answer };
    }) as never);
  });
  afterEach(() => vi.restoreAllMocks());

  it("shows a visitor only the ads for sale, in one round", async () => {
    open(null);
    expect(await screen.findByText("Ad 1")).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: /Sold/ })).toBeNull();
    expect(get.mock.calls.map((c: unknown[]) => c[0]).sort()).toEqual(["/listings", "/ratings/user/u1", "/users/u1"]);
  });

  it("waits until it knows who is looking, so nothing is loaded twice", async () => {
    auth.loading = true;
    open(null);
    await act(async () => {});
    expect(get).not.toHaveBeenCalled();
  });

  it("tells a missing person from a failed connection", async () => {
    answers["/users/u1"] = apiError(404);
    const { unmount } = open(null);
    expect(await screen.findByText("User not found")).toBeInTheDocument();
    unmount();
    answers["/users/u1"] = apiError(502);
    open(null);
    const retry = await screen.findByRole("button", { name: "Try again" });
    answers["/users/u1"] = person;
    fireEvent.click(retry);
    expect(await screen.findByText("Ad 1")).toBeInTheDocument();
  });

  it("writes the date in Spanish", async () => {
    localStorage.setItem("lang", "es");
    answers["/users/u1"] = { ...person, full_name: "" };
    open(null);
    expect(await screen.findByText(/mayo 2026/)).toBeInTheDocument();
  });

  it("relists a sold ad, and says so when that fails", async () => {
    const patch = vi.spyOn(api, "patch").mockRejectedValueOnce(apiError(500)).mockResolvedValue({ data: {} });
    const error = vi.spyOn(toast, "error");
    open("u1");
    await screen.findByText("Ad 1");
    tab(/Sold/);
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Relist" })); });
    expect(error).toHaveBeenCalledWith("That didn't work. Please try again.");
    expect(screen.getByText("Ad 2")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Relist" })); });
    expect(patch).toHaveBeenCalledWith("/listings/2", { status: "active" });
    expect(screen.queryByText("Ad 2")).toBeNull();
    tab(/Listings/);
    expect(screen.getByText("Ad 2")).toBeInTheDocument();
  });

  it("loads favourites when that tab is opened", async () => {
    open("u1");
    await screen.findByText("Ad 1");
    expect(get).not.toHaveBeenCalledWith("/favorites");
    tab(/Favorites/);
    expect(await screen.findByText("Ad f1")).toBeInTheDocument();
  });

  it("never saves alerts over a list that didn't load", async () => {
    answers["/alerts/categories"] = apiError(502);
    const put = vi.spyOn(api, "put").mockResolvedValue({ data: [] });
    open("u1");
    await screen.findByText("Ad 1");
    tab(/Alerts/);
    expect(screen.queryByRole("button", { name: "Save alerts" })).toBeNull();
    answers["/alerts/categories"] = ["id-cars"];
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("checkbox", { name: /Cars/ })).toBeChecked());
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save alerts" })); });
    expect(put).toHaveBeenCalledWith("/alerts/categories", ["id-cars"]);
  });
});
