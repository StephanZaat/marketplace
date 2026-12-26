import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import api from "../api";
import Header from "../components/Header";
import RequireAuth from "../components/RequireAuth";
import { AuthProvider } from "../contexts/AuthContext";
import Settings from "../pages/Settings";
import { renderAt } from "./helpers";

const me = { id: "me", full_name: "Ann", email: "a@b.co", preferred_language: "en" };

beforeEach(async () => {
  localStorage.setItem("token", "tok");
  vi.spyOn(api, "get").mockImplementation(async (url) => ({ data: url === "/messages/unread" ? { count: 0 } : me }));
  renderAt("/settings", (
    <AuthProvider>
      <Header />
      <Routes>
        <Route path="/settings" element={<main><RequireAuth><Settings /></RequireAuth></main>} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </AuthProvider>
  ));
  await screen.findByRole("link", { name: "Ann" });
});
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it("is not in the header next to the profile, where it was clicked by accident", () => {
  const header = within(screen.getByRole("banner"));
  expect(header.queryByRole("button", { name: "Log out" })).toBeNull();
  fireEvent.click(header.getByRole("button", { name: "Open menu" }));
  expect(header.getByRole("button", { name: "Log out" })).toHaveTextContent("Log out");
});

it("is on the settings page and ends on the home page, not on the login page", async () => {
  await act(async () => { fireEvent.click(within(screen.getByRole("main")).getByRole("button", { name: "Log out" })); });
  await waitFor(() => expect(screen.getByText("elsewhere")).toBeInTheDocument());
  expect(screen.getByTestId("address")).toHaveTextContent(/^\/$/);
  expect(localStorage.getItem("token")).toBeNull();
});
