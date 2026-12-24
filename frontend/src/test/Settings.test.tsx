import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import Settings from "../pages/Settings";
import { apiError, renderAt } from "./helpers";

const auth = vi.hoisted(() => ({ user: {} as Record<string, unknown>, updateUser: vi.fn(), logout: vi.fn() }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../lib/shrinkPhoto", async (original) => ({ ...(await original<object>()), shrinkPhoto: async (f: File) => f }));

const me = {
  id: "me", full_name: "Ann", email: "ann@b.co", location: "Noord", phone: null, whatsapp: null,
  contact_method: null, languages: "english", preferred_language: "en", avatar_url: null,
};
const open = (user = {}) => {
  auth.user = { ...me, ...user };
  return renderAt("/settings", <Routes><Route path="/settings" element={<Settings />} /><Route path="*" element={<p>elsewhere</p>} /></Routes>);
};
const save = () => act(async () => { fireEvent.click(screen.getByRole("button", { name: "Save Changes" })); });
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Settings", () => {
  beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); });
  afterEach(() => vi.restoreAllMocks());

  it("saves and shows the new profile without logging in again", async () => {
    const saved = { ...me, full_name: "Ann B" };
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: saved });
    open();
    fill("Full name", "Ann B");
    await save();
    expect(patch).toHaveBeenCalledWith("/users/me", expect.objectContaining({ full_name: "Ann B", contact_method: null }));
    expect(auth.updateUser).toHaveBeenCalledWith(saved);
    expect(screen.getByTestId("address")).toHaveTextContent("/profile/me");
  });

  it("needs a name, and works for someone who has none", async () => {
    const patch = vi.spyOn(api, "patch");
    open({ full_name: "" });
    expect(screen.getByText("?")).toBeInTheDocument();
    fill("Full name", "   ");
    await save();
    expect(patch).not.toHaveBeenCalled();
    expect(screen.getByText("Please enter your name")).toBeInTheDocument();
  });

  it("makes a first number public, but never one that was private", () => {
    open({ whatsapp: "+297 5600000" });
    const [phonePublic, whatsappPublic] = screen.getAllByLabelText("Public");
    fill("Phone", "5601234");
    fill("WhatsApp", "5609999");
    fill("WhatsApp", "");
    fill("WhatsApp", "5608888");
    expect(phonePublic).toBeChecked();
    expect(whatsappPublic).not.toBeChecked();
  });

  it("tells why a photo was refused", async () => {
    vi.spyOn(api, "post").mockRejectedValue(apiError(400, "This photo is too large"));
    const error = vi.spyOn(toast, "error");
    const { container } = open();
    fireEvent.change(container.querySelector("input[type=file]")!, { target: { files: [new File(["x"], "a.jpg")] } });
    await waitFor(() => expect(error).toHaveBeenCalledWith("This photo is too large"));
  });
});

describe("Delete my account", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());

  const ask = () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "Delete my account" }));
    return screen.getByRole("button", { name: "Delete permanently" });
  };

  it("only deletes after the email address is typed, then logs out", async () => {
    const del = vi.spyOn(api, "delete").mockResolvedValue({ data: null });
    const button = ask();
    expect(button).toBeDisabled();
    fill("Type your email address to confirm", " ANN@b.co ");
    await act(async () => { fireEvent.click(button); });
    expect(del).toHaveBeenCalledWith("/users/me");
    expect(auth.logout).toHaveBeenCalled();
    expect(screen.getByTestId("address")).toHaveTextContent(/^\/$/);
  });

  it("stays logged in and says so when it fails", async () => {
    vi.spyOn(api, "delete").mockRejectedValue(apiError());
    const button = ask();
    fill("Type your email address to confirm", "ann@b.co");
    await act(async () => { fireEvent.click(button); });
    expect(screen.getByRole("alert")).toHaveTextContent("Your account was not deleted. Please try again.");
    expect(auth.logout).not.toHaveBeenCalled();
  });
});
