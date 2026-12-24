import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shrinkPhoto, UnreadablePhoto } from "../lib/shrinkPhoto";

const photo = (name: string, type: string, size = 5_000_000) =>
  Object.defineProperty(new File(["x"], name, { type }), "size", { value: size }) as File;

/** Makes the "browser" read photos of this size, or fail. */
function browser(width: number, height: number, readable = true) {
  const drawn = { width: 0, height: 0 };
  vi.stubGlobal("Image", class {
    src = ""; naturalWidth = width; naturalHeight = height;
    decode = () => (readable ? Promise.resolve() : Promise.reject(new Error("can't decode")));
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ fillRect() {}, drawImage() {} } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, done, type) {
    Object.assign(drawn, { width: this.width, height: this.height });
    done(new Blob(["small"], { type }));
  });
  return drawn;
}

describe("shrinkPhoto", () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("makes a phone photo smaller, keeping its shape", async () => {
    const drawn = browser(3000, 4000);
    const small = await shrinkPhoto(photo("IMG_1.PNG", "image/png"));
    expect(drawn).toEqual({ width: 1200, height: 1600 });
    expect(small.name).toBe("IMG_1.jpg");
    expect(small.type).toBe("image/jpeg");
    expect(URL.revokeObjectURL).toHaveBeenCalled();
  });

  it("leaves a photo that is already small alone", async () => {
    browser(800, 600);
    const original = photo("a.jpg", "image/jpeg", 200_000);
    expect(await shrinkPhoto(original)).toBe(original);
  });

  it("sends the original when the browser can't do it", async () => {
    browser(0, 0, false);
    const original = photo("a.jpg", "image/jpeg");
    expect(await shrinkPhoto(original)).toBe(original);
  });

  it("converts an iPhone photo where the browser can read it, and says so where it can't", async () => {
    browser(4000, 3000);
    expect((await shrinkPhoto(photo("a.HEIC", ""))).name).toBe("a.jpg");
    browser(0, 0, false);
    await expect(shrinkPhoto(photo("a.heic", "image/heic"))).rejects.toBeInstanceOf(UnreadablePhoto);
  });
});
