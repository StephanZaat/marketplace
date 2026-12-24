import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import QRCode from "qrcode";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { CurrencyProvider } from "../contexts/CurrencyContext";
import { LanguageProvider } from "../contexts/LanguageContext";
import ListingQrSheet from "../pages/ListingQrSheet";
import { apiError } from "./helpers";

vi.mock("../components/SEO", () => ({ default: () => null }));

const listing = { id: "abc123test", title: "Toyota Yaris 2015", price: "12500.00", status: "active" };

function renderSheet() {
  return render(
    <LanguageProvider>
      <CurrencyProvider>
        <MemoryRouter initialEntries={["/listings/abc123test/qr"]}>
          <Routes>
            <Route path="/listings/:id/qr" element={<ListingQrSheet />} />
            <Route path="/listings" element={<p>all listings</p>} />
          </Routes>
        </MemoryRouter>
      </CurrencyProvider>
    </LanguageProvider>
  );
}

describe("ListingQrSheet", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(api, "get").mockResolvedValue({ data: listing });
  });
  afterEach(() => vi.restoreAllMocks());

  it("shows a QR code that holds the ad's address", async () => {
    renderSheet();
    const img = await screen.findByRole("img", { name: /QR/ });
    const expected = await QRCode.toString(`${window.location.origin}/listings/abc123test`, {
      type: "svg", margin: 2, errorCorrectionLevel: "M",
    });
    expect(decodeURIComponent(img.getAttribute("src")!.split(",").slice(1).join(","))).toBe(expected);
  });

  it("shows the title and price", async () => {
    renderSheet();
    expect(await screen.findByText("Toyota Yaris 2015")).toBeInTheDocument();
    expect(screen.getByText("ƒ12,500")).toBeInTheDocument();
  });

  it.each(["en", "es"])("invites to scan in English and Spanish when the site is in %s", async (lang) => {
    localStorage.setItem("lang", lang);
    renderSheet();
    expect(await screen.findByText("Scan for info")).toBeInTheDocument();
    expect(screen.getByText("Escanea para más info")).toBeInTheDocument();
  });

  it("says free in both languages when there is no price", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { ...listing, price: "0.00" } });
    renderSheet();
    expect(await screen.findByText("Free / Gratis")).toBeInTheDocument();
  });

  it("does not count as a view of the ad", async () => {
    renderSheet();
    await screen.findByText("Toyota Yaris 2015");
    expect(api.get).toHaveBeenCalledWith("/listings/abc123test?no_track=true");
  });

  it("opens the print dialog from the print button", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledOnce();
    vi.unstubAllGlobals();
  });

  it("says so when the ad does not exist", async () => {
    vi.mocked(api.get).mockRejectedValue(apiError(404));
    renderSheet();
    expect(await screen.findByText("This ad no longer exists")).toBeInTheDocument();
  });

  it("offers to try again when loading failed", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(apiError(502));
    renderSheet();
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Toyota Yaris 2015")).toBeInTheDocument();
  });
});
