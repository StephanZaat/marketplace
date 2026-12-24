import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PhotoUploader from "../components/PhotoUploader";
import { LanguageProvider } from "../contexts/LanguageContext";
import type { PhotoUploads } from "../hooks/usePhotoUploads";

const uploads = (move = vi.fn()) => ({
  photos: ["a", "b", "c"].map((id) => ({ id, kind: "saved", url: `/${id}.jpg` })),
  uploading: false, failed: false, refs: [], addFiles: vi.fn(), retry: vi.fn(), remove: vi.fn(), setSaved: vi.fn(), move,
}) as unknown as PhotoUploads;

describe("PhotoUploader", () => {
  it("lets phone users choose the first photo with a tap", () => {
    const move = vi.fn();
    render(<LanguageProvider><PhotoUploader uploads={uploads(move)} /></LanguageProvider>);
    const buttons = screen.getAllByRole("button", { name: /^Make first/ });
    expect(buttons).toHaveLength(2);
    fireEvent.click(buttons[1]);
    expect(move).toHaveBeenCalledWith(2, 0);
  });

  it("shows the photo tips on a tap", () => {
    render(<LanguageProvider><PhotoUploader uploads={uploads()} /></LanguageProvider>);
    expect(screen.queryByText("Photo tips")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Help: Photos" }));
    expect(screen.getByText("Photo tips")).toBeInTheDocument();
  });
});
