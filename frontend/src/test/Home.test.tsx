import { act, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { resetCategoryTree } from "../hooks/useCategoryTree";
import Home from "../pages/Home";
import { apiError, renderAt } from "./helpers";

vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../components/SEO", () => ({ default: () => null }));

const EMPTY = "No listings yet";

describe("Home", () => {
  beforeEach(resetCategoryTree);
  afterEach(() => vi.restoreAllMocks());

  it("doesn't say there are no ads while they are loading", async () => {
    vi.spyOn(api, "get").mockReturnValue(new Promise(() => {}));
    await act(async () => { renderAt("/", <Home />); });
    expect(screen.queryByText(EMPTY)).toBeNull();
  });

  it("doesn't say there are no ads when loading failed", async () => {
    vi.spyOn(api, "get").mockRejectedValue(apiError(502));
    await act(async () => { renderAt("/", <Home />); });
    expect(screen.queryByText(EMPTY)).toBeNull();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("invites the first seller when there really are none", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: [] });
    await act(async () => { renderAt("/", <Home />); });
    expect(screen.getByText(EMPTY)).toBeInTheDocument();
  });

  it("links to the most popular ads in that order", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: [] });
    await act(async () => { renderAt("/", <Home />); });
    const links = screen.getAllByRole("link", { name: "View all" }).map((a) => a.getAttribute("href"));
    expect(links).toContain("/listings?sort=views-desc");
  });

  it("shows how many items were sold, with a + only on rounded numbers", async () => {
    vi.spyOn(api, "get").mockImplementation(async (url) => ({
      data: url === "/listings/stats" ? { active_listings: 20, active_sellers: 4, sold_listings: 7 } : [],
    }));
    await act(async () => { renderAt("/", <Home />); });
    expect(screen.getByText("Items sold").parentElement).toHaveTextContent(/^7Items sold$/);
    expect(screen.getByText("Active listings").parentElement).toHaveTextContent(/^20\+Active listings$/);
  });
});
