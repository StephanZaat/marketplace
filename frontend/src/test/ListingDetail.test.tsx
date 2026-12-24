import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { CurrencyProvider } from "../contexts/CurrencyContext";
import { LanguageProvider } from "../contexts/LanguageContext";
import ListingDetail from "../pages/ListingDetail";

const auth = vi.hoisted(() => ({ user: null as { id: string } | null }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../components/SEO", () => ({ default: () => null }));

const listing = {
  id: "abc123test", title: "Toyota Yaris 2015", description: "Runs well", price: "12500.00",
  is_negotiable: false, condition: "good", status: "active", seller_id: "seller0001",
  location: null, images: [], attributes: {}, view_count: 0, favorite_count: 0,
  created_at: "2026-01-01T00:00:00Z",
  seller: { id: "seller0001", full_name: "Alice", contact_method: null },
  category: { id: "cat1", name: "Cars", slug: "cars", attributes: [] },
};

function renderAd(userId: string | null, status = "active") {
  auth.user = userId ? { id: userId } : null;
  vi.spyOn(api, "get").mockImplementation((url: string) =>
    Promise.resolve({ data: url.startsWith("/listings/") ? { ...listing, status } : [] }));
  return render(
    <LanguageProvider>
      <CurrencyProvider>
        <MemoryRouter initialEntries={["/listings/abc123test"]}>
          <Routes><Route path="/listings/:id" element={<ListingDetail />} /></Routes>
        </MemoryRouter>
      </CurrencyProvider>
    </LanguageProvider>
  );
}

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
