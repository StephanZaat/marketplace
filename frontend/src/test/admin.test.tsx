import { act, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import adminApi from "../adminApi";
import AdminListings from "../pages/admin/AdminListings";
import AdminMessages from "../pages/admin/AdminMessages";
import PurgeDialog, { PurgeResult } from "../pages/admin/PurgeDialog";
import AdminUsers from "../pages/admin/AdminUsers";
import { apiError, renderAt } from "./helpers";

vi.mock("../components/AdminLayout", () => ({ default: ({ children }: { children: React.ReactNode }) => <main>{children}</main> }));

const user = { id: "u1", email: "a@b.co", full_name: "Ann", is_active: false, created_at: "2026-01-01T00:00:00Z", listing_count: 0 };
const conv = (id: string) => ({ id, listing: null, buyer_name: `Buyer ${id}`, seller_name: "S", message_count: 1, last_message: null, updated_at: "2026-01-01T00:00:00Z" });
const text = (body: string) => ({ id: 1, body, sender_name: "", is_read: true, created_at: "2026-01-01T00:00:00Z" });

function serve(answers: Record<string, unknown>) {
  vi.spyOn(adminApi, "get").mockImplementation((url: string) =>
    url in answers ? (answers[url] instanceof Error ? Promise.reject(answers[url]) : Promise.resolve({ data: answers[url] })) : Promise.resolve({ data: [] }));
}
const show = (path: string, ui: React.ReactNode) => act(async () => { renderAt(path, ui); });

describe("admin", () => {
  afterEach(() => vi.restoreAllMocks());

  it("offers to purge all suspended users only when all of them are listed", async () => {
    serve({ "/admin/users": { items: [user], total: 1 } });
    await show("/admin/users?status=suspended", <AdminUsers />);
    expect(screen.getByRole("button", { name: /Purge all/ })).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText("Search name or email…"), { target: { value: "ann" } });
    await act(async () => {});
    expect(screen.queryByRole("button", { name: /Purge all/ })).toBeNull();
  });

  it("can't be closed while a purge runs, and ends with what was deleted", async () => {
    let finish!: (r: PurgeResult) => void;
    const onClose = vi.fn();
    await show("/", <PurgeDialog title="Purge Ann?" description="All of it" onClose={onClose} onRun={() => new Promise((r) => { finish = r; })} />);
    const dialog = screen.getByRole("dialog", { name: "Purge Ann?" });
    fireEvent.click(screen.getByRole("button", { name: "Purge permanently" }));
    fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => finish({ listings: 3, conversations: 0, images: 7 }));
    expect(screen.getByText("7")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onClose).toHaveBeenCalledWith(true);
  });

  it("shows an expired ad as expired", async () => {
    serve({ "/admin/listings": { total: 1, items: [{ id: "l1", title: "Sofa", price: "1", status: "expired", images: [], created_at: "2026-01-01T00:00:00Z" }] } });
    await show("/admin/listings", <AdminListings />);
    expect(within(screen.getByRole("row", { name: /Sofa/ })).getByRole("combobox")).toHaveDisplayValue("Expired");
  });

  it("never shows one chat's messages under another", async () => {
    serve({ "/admin/messages": { items: [conv("1"), conv("2")], total: 2 }, "/admin/messages/1": [text("secret")], "/admin/messages/2": apiError(500) });
    await show("/admin/messages", <AdminMessages />);
    await act(async () => { fireEvent.click(screen.getByText("Buyer 1")); });
    expect(screen.getByText("secret")).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByText("Buyer 2")); });
    expect(screen.queryByText("secret")).toBeNull();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
