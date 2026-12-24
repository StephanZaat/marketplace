import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import toast from "react-hot-toast";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { AuthProvider } from "../contexts/AuthContext";
import Login from "../pages/Login";
import { apiError, renderAt } from "./helpers";

const captcha = vi.hoisted(() => ({ solved: 0 }));
vi.mock("../hooks/useFriendlyCaptcha", () => ({
  useFriendlyCaptcha: () => ({ containerRef: () => {}, takeResponse: async () => `solved-${++captcha.solved}` }),
}));

const open = () => renderAt("/login?next=%2Fmessages", (
  <AuthProvider><Routes><Route path="/login" element={<Login />} /><Route path="*" element={<p>elsewhere</p>} /></Routes></AuthProvider>
));

async function askCode(isNew: boolean) {
  const post = vi.spyOn(api, "post").mockResolvedValue({ data: { otp_token: "t", is_new_user: isNew } });
  open();
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "a@b.co" } });
  fireEvent.submit(screen.getByLabelText("Email").closest("form")!);
  await screen.findByLabelText("6-digit code");
  post.mockClear();
  return post;
}
const typeCode = () => fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value: "123456" } });

describe("Login", () => {
  beforeEach(() => { localStorage.clear(); captcha.solved = 0; vi.spyOn(api, "get").mockResolvedValue({ data: { id: "me" } }); });
  afterEach(() => vi.restoreAllMocks());

  it("logs in on the sixth digit and returns to the page asked for", async () => {
    const post = await askCode(false);
    post.mockResolvedValue({ data: { access_token: "tok" } });
    typeCode();
    await waitFor(() => expect(screen.getByTestId("address")).toHaveTextContent("/messages"));
    expect(localStorage.getItem("token")).toBe("tok");
  });

  it("asks new users for their name before logging in", async () => {
    const post = await askCode(true);
    typeCode();
    expect(post).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ann" } });
    post.mockResolvedValue({ data: { access_token: "tok" } });
    await act(async () => { fireEvent.submit(screen.getByLabelText("Full name").closest("form")!); });
    expect(post).toHaveBeenCalledWith("/auth/otp-verify", expect.objectContaining({ code: "123456", full_name: "Ann" }));
  });

  it("solves a new captcha for every code it sends", async () => {
    const post = await askCode(false);
    post.mockResolvedValue({ data: { otp_token: "t2", is_new_user: false } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Resend code" })); });
    expect(post).toHaveBeenCalledWith("/auth/otp-send", { email: "a@b.co", frc_captcha_response: "solved-2" });
  });

  it("doesn't blame the code when there is no connection", async () => {
    const error = vi.spyOn(toast, "error");
    const post = await askCode(false);
    post.mockRejectedValue(apiError());
    await act(async () => typeCode());
    expect(error).toHaveBeenCalledWith("No connection. Please try again.");
    expect(screen.getByLabelText("6-digit code")).toHaveValue("123456");
  });

  it("sends people who are already logged in on their way", async () => {
    localStorage.setItem("token", "tok");
    open();
    await waitFor(() => expect(screen.getByTestId("address")).toHaveTextContent("/messages"));
  });
});
