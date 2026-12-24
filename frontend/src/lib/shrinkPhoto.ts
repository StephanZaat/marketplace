const MAX_SIDE = 1600; // the server keeps 1200 px; a little more keeps it sharp
const SMALL_ENOUGH = 1_500_000;
const QUALITY = 0.85;

/** An iPhone (HEIC) photo that neither this browser nor the server can read. */
export class UnreadablePhoto extends Error {}

const isHeic = (file: File) => /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/.test(file.type);

/** Decoded upright: browsers apply the photo's own rotation to an <img>. */
async function decode(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function draw(img: HTMLImageElement, scale: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.fillStyle = "#fff"; // JPEG has no transparency
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
}

/**
 * Makes a phone photo small enough to upload quickly. Whatever goes wrong, the
 * original is returned and the server decides; only a HEIC photo can't be sent as it is.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  try {
    const img = await decode(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    if (scale === 1 && file.size <= SMALL_ENOUGH && !isHeic(file)) return file;
    const blob = await draw(img, scale);
    if (blob && (isHeic(file) || blob.size < file.size)) {
      return new File([blob], `${file.name.replace(/\.\w+$/, "")}.jpg`, { type: "image/jpeg" });
    }
  } catch {
    // fall through to the original
  }
  if (isHeic(file)) throw new UnreadablePhoto();
  return file;
}
