import sharp from "sharp";
import { z } from "zod";
import { check } from "./kernel.js";

export const upload = z
  .string()
  .max(280000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/);
export const isPicture = (value?: string) =>
  value?.startsWith("data:image/jpeg;base64,") === true;

// Decode and re-encode locally. Never dereference a submitted URL or preserve EXIF.
export async function picture(value: string, wide = false) {
  if (!isPicture(value)) return value;
  try {
    const input = Buffer.from(upload.parse(value).split(",")[1], "base64");
    const image = sharp(input, {
      limitInputPixels: 4_000_000,
      failOn: "warning",
    });
    const meta = await image.metadata();
    check(meta.format === "jpeg" && !meta.pages && meta.width && meta.height);
    const clean = await image
      .rotate()
      .resize(wide ? 960 : 384, wide ? 522 : 384, { fit: "cover" })
      .jpeg({ quality: 82 })
      .toBuffer();
    return "data:image/jpeg;base64," + clean.toString("base64");
  } catch {
    check(false, "That picture couldn’t be saved. Choose a different one.");
  }
}
