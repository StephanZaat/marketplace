import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import api from "../api";
import RequireAuth from "../components/RequireAuth";
import DeleteAccount from "../components/settings/DeleteAccount";
import { AuthProvider } from "../contexts/AuthContext";
import { renderAt } from "./helpers";

afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

it("ends on the home page, logged out, and not on the login page", async () => {
  localStorage.setItem("token", "tok");
  vi.spyOn(api, "get").mockResolvedValue({ data: { id: "me", email: "a@b.co" } });
  vi.spyOn(api, "delete").mockResolvedValue({ data: null });
  renderAt("/settings", (
    <AuthProvider>
      <Routes>
        <Route path="/settings" element={<RequireAuth><DeleteAccount email="a@b.co" /></RequireAuth>} />
        <Route path="*" element={<p>elsewhere</p>} />
      </Routes>
    </AuthProvider>
  ));
  fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));
  fireEvent.change(screen.getByLabelText(/^Type your email/), { target: { value: "a@b.co" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Delete permanently" })); });
  await waitFor(() => expect(screen.getByText("elsewhere")).toBeInTheDocument());
  expect(screen.getByTestId("address")).toHaveTextContent(/^\/$/);
  expect(localStorage.getItem("token")).toBeNull();
});
