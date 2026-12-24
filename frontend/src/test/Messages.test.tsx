import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api, { PendingRating } from "../api";
import Header from "../components/Header";
import RatingModal from "../components/RatingModal";
import { LanguageProvider } from "../contexts/LanguageContext";
import Messages from "../pages/Messages";
import { apiError, renderAt } from "./helpers";

vi.mock("../contexts/AuthContext", () => {
  const session = { user: { id: "me" } }; // the same object every time, like the real one
  return { useAuth: () => session };
});

const conv = (id: string, name: string, unread = 0, bodies = [`hello from ${name}`]) => ({
  id, listing_id: "A", buyer_id: `b-${id}`, seller_id: "me", unread_count: unread,
  created_at: "2026-12-20T00:00:00Z", updated_at: "2026-12-20T00:00:00Z",
  listing: { id: "A", title: `Ad for ${name}`, status: "active" },
  buyer: { id: `b-${id}`, full_name: name }, seller: { id: "me", full_name: "Me" },
  messages: bodies.map((body, i) => ({ id: i, conversation_id: id, sender_id: `b-${id}`, body, is_read: !unread, created_at: "2026-12-20T00:00:00Z" })),
});

let answers: Record<string, unknown>;
const open = (path = "/messages") => renderAt(path, (
  <Routes><Route path="/messages/:convId?" element={<Messages />} /><Route path="*" element={null} /></Routes>
));
const calls = (url: string) => vi.mocked(api.get).mock.calls.filter(([u]) => u === url).length;
const box = () => screen.findByRole("textbox", { name: "Type a message..." });

function wideScreen(wide: boolean) {
  vi.stubGlobal("matchMedia", () => ({ matches: wide }));
}

describe("Messages", () => {
  beforeEach(() => {
    localStorage.clear();
    wideScreen(false);
    answers = {
      "/messages": [conv("bob", "Bob", 2), conv("al", "Al")], "/messages/bob": conv("bob", "Bob"),
      "/messages/al": conv("al", "Al"), "/ratings/pending": [],
    };
    vi.spyOn(api, "get").mockImplementation(async (url) => {
      const data = answers[url as string];
      if (data instanceof Error) throw data;
      if (data instanceof Promise) return data;
      return { data };
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("shows only the list on a phone, then the chat with a way back", async () => {
    open();
    const bob = await screen.findByRole("button", { name: /Bob/ });
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(bob);
    await box();
    expect(screen.getByTestId("address")).toHaveTextContent("/messages/bob");
    fireEvent.click(screen.getByRole("link", { name: "All messages" }));
    expect(screen.getByTestId("address")).toHaveTextContent(/^\/messages$/);
  });

  it("opens the newest chat by itself on a wide screen", async () => {
    wideScreen(true);
    open();
    await box();
    expect(screen.getByTestId("address")).toHaveTextContent("/messages/bob");
  });

  it("marks a chat opened from an email as read", async () => {
    open("/messages/bob");
    await waitFor(() => expect(calls("/messages/bob")).toBe(1));
    await waitFor(() => expect(within(screen.getByRole("button", { name: /Bob/ })).queryByText("2")).toBeNull());
  });

  it("updates the unread number in the header right after opening a chat", async () => {
    answers["/messages/unread"] = { count: 2 };
    renderAt("/messages/bob", <><Header /><Routes><Route path="/messages/:convId?" element={<Messages />} /></Routes></>);
    await screen.findByText("hello from Bob", { selector: "p" });
    await waitFor(() => expect(calls("/messages/unread")).toBe(2));
  });

  it("picks up new messages while the page is visible", async () => {
    vi.useFakeTimers();
    open("/messages/bob");
    await act(() => vi.advanceTimersByTimeAsync(100));
    answers["/messages/bob"] = conv("bob", "Bob", 0, ["hello from Bob", "still there?"]);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(screen.queryByText("still there?")).toBeNull();
    hidden.mockReturnValue(false);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(screen.getAllByText("still there?").length).toBeGreaterThan(0);
  });

  it("keeps a draft with the person it was written to", async () => {
    open("/messages/bob");
    fireEvent.change(await box(), { target: { value: "for Bob" } });
    fireEvent.click(await screen.findByRole("button", { name: /Al/ }));
    expect(await box()).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: /Bob/ }));
    expect(await box()).toHaveValue("for Bob");
  });

  it("keeps the text when sending fails, and shows it once sent", async () => {
    const post = vi.spyOn(api, "post").mockRejectedValueOnce(apiError(500));
    open("/messages/bob");
    fireEvent.change(await box(), { target: { value: "yes!" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send message" })); });
    expect(await box()).toHaveValue("yes!");
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to send");
    post.mockResolvedValue({ data: { id: 9, conversation_id: "bob", sender_id: "me", body: "yes!", is_read: false, created_at: "2026-12-20T00:00:00Z" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Send message" })); });
    expect(await box()).toHaveValue("");
    expect(screen.getAllByText("yes!").length).toBeGreaterThan(0);
  });

  it("doesn't say there are no conversations before it knows", async () => {
    answers["/messages"] = new Promise(() => {});
    open();
    expect(screen.queryByText("No conversations yet.")).toBeNull();
    expect(screen.getByText("Loading…")).toBeInTheDocument();
  });

  it("offers to try again when the list can't be loaded", async () => {
    answers["/messages"] = apiError(502);
    open();
    const retry = await screen.findByRole("button", { name: "Try again" });
    answers["/messages"] = [];
    fireEvent.click(retry);
    expect(await screen.findByText("No conversations yet.")).toBeInTheDocument();
  });

  it("says so when a conversation doesn't exist", async () => {
    answers["/messages/gone"] = apiError(404);
    open("/messages/gone");
    expect(await screen.findByText("This conversation no longer exists.")).toBeInTheDocument();
  });

  it("asks for a rating once, also after opening another chat", async () => {
    answers["/ratings/pending"] = [pending("skip-ann", "Ann")];
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Skip" }));
    fireEvent.click(await screen.findByRole("button", { name: /Bob/ }));
    await box();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("starts every rating without stars", async () => {
    answers["/ratings/pending"] = [pending("ann", "Ann"), pending("ben", "Ben")];
    vi.spyOn(api, "post").mockResolvedValue({});
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Overall experience: 5 of 5" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Submit rating" })); });
    expect(screen.getByText(/Ben/, { selector: "dialog *" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit rating" })).toBeDisabled();
  });
});

function pending(id: string, name: string): PendingRating {
  return { conversation_id: id, listing_id: "A", listing_title: "Sofa", other_user_id: `u-${id}`, other_user_name: name, role: "seller_rating_buyer" };
}

describe("RatingModal", () => {
  afterEach(() => vi.restoreAllMocks());

  it("shows why it failed and stays open", async () => {
    vi.spyOn(api, "post").mockRejectedValue(apiError(500));
    const done = vi.fn();
    render(<LanguageProvider><RatingModal pending={pending("x", "Ann")} onDismiss={done} onSubmitted={done} /></LanguageProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Overall experience: 4 of 5" }));
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Submit rating" })); });
    expect(within(screen.getByRole("dialog")).getByRole("alert")).toHaveTextContent("Failed to submit rating");
    expect(done).not.toHaveBeenCalled();
  });
});
