import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it } from "vitest";
import SellerContact from "../components/SellerContact";
import { LanguageProvider } from "../contexts/LanguageContext";

const both = { contact_method: "phone,whatsapp", phone: "+297 5601001", whatsapp: "+297 5601002" };
const none = { contact_method: null, phone: null, whatsapp: null };

function renderContact(seller: typeof both | typeof none, isOwner = false) {
  return render(
    <LanguageProvider>
      <MemoryRouter><SellerContact seller={seller} isOwner={isOwner} /></MemoryRouter>
    </LanguageProvider>
  );
}

describe("SellerContact", () => {
  beforeEach(() => localStorage.clear());

  it("links to the seller's phone and WhatsApp", () => {
    renderContact(both);
    expect(screen.getByRole("link", { name: "+297 5601001" })).toHaveAttribute("href", "tel:+297 5601001");
    expect(screen.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", "https://wa.me/2975601002");
  });

  it("shows sellers the same buttons on their own ad", () => {
    renderContact(both, true);
    expect(screen.getByRole("link", { name: "+297 5601001" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "WhatsApp" })).toBeInTheDocument();
  });

  it("points sellers without a public number to their settings", () => {
    renderContact(none, true);
    expect(screen.getByRole("link", { name: "Add your phone or WhatsApp" })).toHaveAttribute("href", "/settings");
  });

  it("shows buyers nothing when the seller has no public number", () => {
    const { container } = renderContact(none);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows no empty heading when a method is on but its number is missing", () => {
    const { container } = renderContact({ ...both, phone: null, whatsapp: null } as unknown as typeof none);
    expect(container).toBeEmptyDOMElement();
  });
});
