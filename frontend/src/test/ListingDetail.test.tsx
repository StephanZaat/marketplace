import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import ListingDetail from "../pages/ListingDetail";
import { apiError, renderAt } from "./helpers";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../components/SEO", () => ({ default: () => null }));

const listing = {
  id: "abc123test", title: "Toyota Yaris 2015", description: "Runs well", price: "12500.00",
  is_negotiable: false, condition: "good", status: "active", seller_id: "seller0001",
  location: null, images: [] as string[], thumbnails: [] as string[], attributes: {}, view_count: 0, favorite_count: 0,
  created_at: "2026-01-01T00:00:00Z",
  seller: { id: "seller0001", full_name: "Alice", contact_method: null },
  category: { id: "cat1", name: "Cars", slug: "cars", attributes: [] },
};

type Answers = Record<string, unknown>;

/** Opens the ad; `ad` changes the ad itself, `answers` other GET calls (an Error is thrown). */
function renderAd(userId: string | null, status = "active", ad: object = {}, answers: Answers = {}) {
  auth.user = userId ? { id: userId } : null;
  vi.spyOn(api, "get").mockImplementation(async (url: string) => {
    const key = Object.keys(answers).find((k) => url.startsWith(k));
    const data = key ? answers[key] : url.startsWith("/listings/") ? { ...listing, status, ...ad } : [];
    if (data instanceof Error) throw data;
    return { data };
  });
  return renderAt("/listings/abc123test", <Routes><Route path="/listings/:id" element={<ListingDetail />} /><Route path="*" element={null} /></Routes>);
}
const heading = () => screen.findByRole("heading", { name: "Toyota Yaris 2015" });
const click = async (name: string | RegExp) => {
  const button = await screen.findByRole("button", { name });
  await act(async () => { fireEvent.click(button); });
};
const photos = (n: number) => ({
  images: Array.from({ length: n }, (_, i) => `/images/${i}.jpg`),
  thumbnails: Array.from({ length: n }, (_, i) => `/images/${i}_thumb.jpg`),
});

describe("ListingDetail: print QR code", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it.each(["active", "reserved"])("is offered to the seller of an ad that is %s", async (status) => {
    renderAd("seller0001", status);
    expect(await screen.findByRole("link", { name: "Print QR Code" })).toHaveAttribute("href", "/listings/abc123test/qr");
  });

  it.each(["pending", "sold", "expired"])("is not offered while the ad is %s", async (status) => {
    renderAd("seller0001", status);
    await screen.findByRole("heading", { name: "Toyota Yaris 2015" });
    expect(screen.queryByRole("link", { name: "Print QR Code" })).not.toBeInTheDocument();
  });

  it("is not offered to buyers", async () => {
    renderAd("buyer00001");
    await screen.findByRole("heading", { name: "Toyota Yaris 2015" });
    expect(screen.queryByRole("link", { name: "Print QR Code" })).not.toBeInTheDocument();
  });
});

describe("ListingDetail: loading", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("says so when the ad doesn't exist, and stays at its address", async () => {
    renderAd(null, "active", {}, { "/listings/abc": apiError(404) });
    expect(await screen.findByText("This ad no longer exists")).toBeInTheDocument();
    expect(screen.getByTestId("address")).toHaveTextContent("/listings/abc123test");
  });

  it("offers to try again when loading failed", async () => {
    const answers: Answers = { "/listings/abc": apiError(502) };
    renderAd(null, "active", {}, answers);
    await screen.findByRole("button", { name: "Try again" });
    delete answers["/listings/abc"];
    await click("Try again");
    expect(await heading()).toBeInTheDocument();
  });

  it.each(["[oops", '{"a":1}', "null"])("survives broken stored data: %s", async (stored) => {
    localStorage.setItem("viewed_listings", stored);
    renderAd(null);
    await heading();
    expect(JSON.parse(localStorage.getItem("viewed_listings")!)).toEqual(["abc123test"]);
  });

  it("counts a view once", async () => {
    localStorage.setItem("viewed_listings", '["abc123test"]');
    renderAd(null);
    await heading();
    expect(api.get).toHaveBeenCalledWith("/listings/abc123test?no_track=true");
  });
});

describe("ListingDetail: what buyers see", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("works for a seller without a name", async () => {
    renderAd("buyer", "active", { seller: { ...listing.seller, full_name: "" } });
    await heading();
    expect(screen.getByRole("textbox")).toHaveValue("Hi,\nI'm interested in your \"Toyota Yaris 2015\". Is it still available?");
  });

  it("starts the message in the visitor's language", async () => {
    localStorage.setItem("lang", "es");
    renderAd("buyer");
    await heading();
    expect(screen.getByRole("textbox")).toHaveValue("Hola Alice:\nMe interesa tu anuncio «Toyota Yaris 2015». ¿Sigue disponible?");
  });

  it("falls back to the ad's own location", async () => {
    renderAd(null, "active", { location: "Noord", seller: { ...listing.seller, location: "" } });
    expect(await screen.findByText("Noord")).toBeInTheDocument();
  });

  it("says how long ago it was listed", async () => {
    renderAd(null, "active", { created_at: new Date(Date.now() - 4 * 86400_000).toISOString() });
    expect(await screen.findByText("Listed 4 days ago")).toBeInTheDocument();
  });

  it("explains when the ad was sold just before the message was sent", async () => {
    renderAd("buyer");
    vi.spyOn(api, "post").mockRejectedValue(apiError(400));
    await click("Send message");
    expect(screen.getByRole("alert")).toHaveTextContent("This item is no longer available");
  });

  it("opens the new chat after sending", async () => {
    renderAd("buyer");
    vi.spyOn(api, "post").mockResolvedValue({ data: { id: "conv1" } });
    await click("Send message");
    expect(screen.getByTestId("address")).toHaveTextContent("/messages/conv1");
  });

  it("loads only the main photo in full size", async () => {
    const { container } = renderAd(null, "active", photos(3));
    await heading();
    const sources = [...container.querySelectorAll("img")].map((i) => i.getAttribute("src"));
    expect(sources).toEqual(["/images/0.jpg", "/images/0_thumb.jpg", "/images/1_thumb.jpg", "/images/2_thumb.jpg"]);
  });

  it("walks through the photos with named buttons, also enlarged", async () => {
    renderAd(null, "active", photos(3));
    await click("Next photo");
    expect(screen.getByRole("button", { name: "Photo 2 of 3" })).toHaveAttribute("aria-current", "true");
    await click("Enlarge photo");
    const large = screen.getByRole("dialog");
    fireEvent.keyDown(large, { key: "ArrowRight" });
    expect(within(large).getByRole("button", { name: "Photo 3 of 3" })).toHaveAttribute("aria-current", "true");
    fireEvent(large, new Event("cancel"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps a failed report open with the reason", async () => {
    renderAd(null);
    await click("Report this listing");
    vi.spyOn(api, "post").mockRejectedValue(apiError(500));
    fireEvent.click(screen.getByLabelText("Scam or fraud"));
    await click("Submit report");
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("Failed to submit report");
  });
});

describe("ListingDetail: seller's buttons", () => {
  const buyer = { conversation_id: "c1", buyer_id: "b1", buyer_name: "Bob" };
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it("asks who bought it, also when only one person wrote", async () => {
    renderAd("seller0001", "active", {}, { "/messages/by-listing/": [buyer] });
    const patch = vi.spyOn(api, "patch").mockResolvedValue({});
    await click("Mark as Sold");
    expect(patch).not.toHaveBeenCalled();
    await click("Sold outside the app");
    expect(patch).toHaveBeenCalledWith("/listings/abc123test", { status: "sold" });
    expect(await screen.findByRole("button", { name: /Relist/ })).toBeInTheDocument();
  });

  it("passes on the buyer that was chosen", async () => {
    renderAd("seller0001", "active", {}, { "/messages/by-listing/": [buyer] });
    const patch = vi.spyOn(api, "patch").mockResolvedValue({});
    await click("Mark as Sold");
    fireEvent.click(screen.getByLabelText("Bob"));
    await click("Confirm sale");
    expect(patch).toHaveBeenCalledWith("/listings/abc123test", { status: "sold", sold_to_conversation_id: "c1" });
  });

  it("just marks it as sold when nobody wrote", async () => {
    renderAd("seller0001");
    const patch = vi.spyOn(api, "patch").mockResolvedValue({});
    await click("Mark as Sold");
    expect(patch).toHaveBeenCalledWith("/listings/abc123test", { status: "sold" });
  });

  it.each(["Mark as Sold", "Mark as Reserved"])("says what failed: %s", async (button) => {
    renderAd("seller0001");
    vi.spyOn(api, "patch").mockRejectedValue(apiError(500));
    await click(button);
    expect(screen.getByRole("alert")).toHaveTextContent("The ad could not be changed. Please try again.");
    expect(screen.getByRole("button", { name: button })).toBeEnabled();
  });

  it("can't be pressed twice", async () => {
    renderAd("seller0001");
    vi.spyOn(api, "patch").mockReturnValue(new Promise(() => {}));
    await click("Mark as Reserved");
    expect(screen.getByRole("button", { name: "Mark as Reserved" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Mark as Sold" })).toBeDisabled();
  });

  it("keeps the delete dialog open when deleting failed", async () => {
    renderAd("seller0001");
    vi.spyOn(api, "delete").mockRejectedValue(apiError());
    await click("Delete listing");
    const dialog = screen.getByRole("dialog", { name: "Delete listing?" });
    await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "Delete listing" })); });
    expect(within(dialog).getByRole("alert")).toHaveTextContent("No connection. Please try again.");
    await waitFor(() => expect(screen.getByTestId("address")).toHaveTextContent("/listings/abc123test"));
  });
});
