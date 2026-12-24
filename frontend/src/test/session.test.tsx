import { act, screen, waitFor } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import RequireAuth from "../components/RequireAuth";
import { AuthProvider } from "../contexts/AuthContext";
import { apiError, renderAt } from "./helpers";

function open() {
  return renderAt("/messages/x1", (
    <AuthProvider>
      <Routes>
        <Route path="/messages/:id" element={<RequireAuth><p>inbox</p></RequireAuth>} />
        <Route path="/login" element={<p>login page</p>} />
      </Routes>
    </AuthProvider>
  ));
}

describe("session", () => {
  beforeEach(() => { localStorage.clear(); localStorage.setItem("token", "tok"); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("waits for the user instead of sending them to the login page", async () => {
    let answer!: (v: unknown) => void;
    vi.spyOn(api, "get").mockReturnValue(new Promise((r) => { answer = r; }));
    open();
    expect(screen.queryByText("login page")).toBeNull();
    await act(async () => answer({ data: { id: "me" } }));
    expect(screen.getByText("inbox")).toBeInTheDocument();
  });

  it("asks to log in, remembering the page, when the session is really over", async () => {
    vi.spyOn(api, "get").mockRejectedValue(apiError(401));
    open();
    await waitFor(() => expect(screen.getByTestId("address")).toHaveTextContent("/login?next=%2Fmessages%2Fx1"));
    expect(localStorage.getItem("token")).toBeNull();
  });

  it.each([["a server error", apiError(502)], ["no connection", apiError()]])("survives %s and tries again", async (_, error) => {
    vi.useFakeTimers();
    vi.spyOn(api, "get").mockRejectedValueOnce(error).mockResolvedValue({ data: { id: "me" } });
    open();
    await act(() => vi.advanceTimersByTimeAsync(10));
    expect(localStorage.getItem("token")).toBe("tok");
    expect(screen.queryByText("login page")).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(screen.getByText("inbox")).toBeInTheDocument();
  });
});
