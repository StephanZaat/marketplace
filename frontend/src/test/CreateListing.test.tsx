import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import toast from "react-hot-toast";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import api from "../api";
import { resetCategoryTree } from "../hooks/useCategoryTree";
import CreateListing from "../pages/CreateListing";
import { apiError, renderAt } from "./helpers";

vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
const photos = vi.hoisted(() => ({ failed: false }));
vi.mock("../hooks/usePhotoUploads", () => ({
  usePhotoUploads: () => ({ photos: [], refs: ["k1"], uploading: false, failed: photos.failed, setSaved: () => {} }),
}));
vi.mock("../components/PhotoUploader", () => ({ default: () => null }));

const cat = (slug: string, name: string, children: unknown[] = []) =>
  ({ id: `id-${slug}`, slug, name, icon: null, children, attributes: [], listing_count: 1, sort_order: 0 });
const tree = [cat("furniture", "Furniture", [cat("sofas", "Sofas")]), cat("jobs", "Jobs"), cat("phones", "Phones")];
const ad = {
  id: "ad1", title: "Old sofa", description: "Soft", price: "150.00", is_negotiable: true, condition: "fair",
  seller_id: "me", category_id: "id-sofas", category: { ...cat("sofas", "Sofas") }, images: [], attributes: {},
};

let post: ReturnType<typeof vi.spyOn>;
function open(path = "/listings/new", get: (url: string) => Promise<unknown> = async () => ({ data: ad })) {
  vi.spyOn(api, "get").mockImplementation(((url: string) => url === "/categories/tree" ? Promise.resolve({ data: tree }) : get(url)) as never);
  return renderAt(path, (
    <Routes>
      <Route path="/listings/new" element={<CreateListing />} />
      <Route path="/listings/:id/edit" element={<CreateListing />} />
      <Route path="*" element={<p>elsewhere</p>} />
    </Routes>
  ));
}
const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = (name = "Create New Listing") => act(async () => { fireEvent.click(screen.getByRole("button", { name })); });
async function start(category: string) {
  fireEvent.click(await screen.findByRole("button", { name: category }));
  fill(/^Title/, "Something");
  fill(/^Description/, "Nice");
}

describe("CreateListing", () => {
  beforeEach(() => {
    localStorage.clear();
    resetCategoryTree();
    photos.failed = false;
    post = vi.spyOn(api, "post").mockResolvedValue({ data: { id: "new1", status: "active" } });
  });
  afterEach(() => vi.restoreAllMocks());

  it("posts a free ad without a price", async () => {
    open();
    await start("Phones");
    fireEvent.click(screen.getByLabelText("Free"));
    await submit();
    expect(post).toHaveBeenCalledWith("/listings", expect.objectContaining({ price: 0, category_id: "id-phones", images: ["k1"] }));
    expect(screen.getByTestId("address")).toHaveTextContent("/listings/new1");
  });

  it("posts a job, which has no price field", async () => {
    open();
    await start("Jobs");
    expect(screen.queryByLabelText(/^Price/)).toBeNull();
    await submit();
    expect(post).toHaveBeenCalledWith("/listings", expect.objectContaining({ price: 0, category_id: "id-jobs" }));
  });

  it("asks for a price, also after one was typed and cleared", async () => {
    open();
    await start("Phones");
    fill(/^Price/, "50");
    fill(/^Price/, "");
    await submit();
    expect(post).not.toHaveBeenCalled();
    expect(screen.getByText("Price is required")).toBeInTheDocument();
    fill(/^Price/, "75");
    await submit();
    expect(post).toHaveBeenCalledWith("/listings", expect.objectContaining({ price: 75 }));
  });

  it("says what is missing when the button seems to do nothing", async () => {
    const error = vi.spyOn(toast, "error");
    open();
    await screen.findByRole("button", { name: "Jobs" });
    await submit();
    expect(error).toHaveBeenCalledWith("Some fields still need your attention.");
    for (const text of ["Title is required", "Please select a category", "Price is required", "Description is required"]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it("doesn't quietly leave out photos that failed", async () => {
    photos.failed = true;
    const error = vi.spyOn(toast, "error");
    open();
    await start("Jobs");
    await submit();
    expect(post).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith("Some photos were not uploaded. Try them again or remove them.");
  });

  it("suggests a category from the title", async () => {
    open();
    await screen.findByRole("button", { name: "Jobs" });
    fill(/^Title/, "iPhone 14");
    const hint = (await screen.findByText(/^Suggested:/)).parentElement!;
    expect(hint).toHaveTextContent("Phones");
    fireEvent.click(within(hint).getByRole("button", { name: "Use this" }));
    fill(/^Description/, "Nice");
    fill(/^Price/, "5");
    await submit();
    expect(post).toHaveBeenCalledWith("/listings", expect.objectContaining({ category_id: "id-phones" }));
  });

  it("opens an ad for editing and saves it", async () => {
    const patch = vi.spyOn(api, "patch").mockResolvedValue({ data: {} });
    open("/listings/ad1/edit");
    expect(await screen.findByDisplayValue("Old sofa")).toBeInTheDocument();
    expect(await screen.findByRole("button", { name: "Sofas", pressed: true })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Price/)).toHaveValue(150);
    await submit("Save Changes");
    expect(patch).toHaveBeenCalledWith("/listings/ad1", expect.objectContaining({ price: 150, category_id: "id-sofas", condition: "fair" }));
  });

  it("offers to try again when the ad can't be loaded, instead of an empty form", async () => {
    let failures = 1;
    open("/listings/ad1/edit", async () => { if (failures-- > 0) throw apiError(502); return { data: ad }; });
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByDisplayValue("Old sofa")).toBeInTheDocument();
  });

  it.each([["is gone", async () => { throw apiError(404); }], ["is someone else's", async () => ({ data: { ...ad, seller_id: "x" } })]])(
    "says so when the ad %s", async (_, get) => {
      open("/listings/ad1/edit", get);
      expect(await screen.findByText("This ad doesn't exist or isn't yours.")).toBeInTheDocument();
    });

  it("offers to try again when the categories can't be loaded", async () => {
    let failures = 1;
    vi.spyOn(api, "get").mockImplementation((async () => { if (failures-- > 0) throw apiError(); return { data: tree }; }) as never);
    renderAt("/listings/new", <CreateListing />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Jobs" })).toBeInTheDocument());
  });
});
