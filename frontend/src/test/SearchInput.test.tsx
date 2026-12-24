import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import SearchInput from "../components/SearchInput";
import { renderAt } from "./helpers";

const ad = (title: string) => ({ id: title, title, price: "5.00", images: [], thumbnail: null });
const type = (value: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value } });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

describe("SearchInput", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it("opens the results and tells the menu it is done", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: [] });
    const onDone = vi.fn();
    renderAt("/", <SearchInput onDone={onDone} />);
    type("sofa");
    fireEvent.submit(screen.getByRole("textbox").closest("form")!);
    expect(screen.getByTestId("address")).toHaveTextContent("/listings?q=sofa");
    expect(onDone).toHaveBeenCalled();
  });

  it("closes the menu after a suggestion too", async () => {
    vi.spyOn(api, "get").mockResolvedValue({ data: [ad("Sofa")] });
    const onDone = vi.fn();
    renderAt("/", <SearchInput onDone={onDone} />);
    type("sofa");
    await wait(300);
    fireEvent.click(screen.getByRole("button", { name: /^Sofa/ }));
    expect(screen.getByTestId("address")).toHaveTextContent("/listings/Sofa");
    expect(onDone).toHaveBeenCalled();
  });

  it("doesn't open suggestions nobody typed for", async () => {
    const get = vi.spyOn(api, "get").mockResolvedValue({ data: [ad("Sofa")] });
    renderAt("/listings?q=sofa", <SearchInput syncUrl />);
    await wait(500);
    expect(get).not.toHaveBeenCalled();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("ignores an answer that arrives after a newer search", async () => {
    const answers: ((v: unknown) => void)[] = [];
    vi.spyOn(api, "get").mockImplementation(() => new Promise((r) => { answers.push(r); }));
    renderAt("/", <SearchInput />);
    type("so");
    await wait(300);
    type("table");
    await wait(300);
    await act(async () => { answers[1]({ data: [ad("Table")] }); });
    await act(async () => { answers[0]({ data: [ad("Socks")] }); });
    expect(screen.getByRole("button", { name: /^Table/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Socks/ })).toBeNull();
  });
});
