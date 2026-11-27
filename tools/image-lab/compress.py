"""Full-resolution, measured image encoding for the local approval demo."""
from io import BytesIO
from math import log10

import numpy as np
from PIL import Image, ImageCms, ImageOps

# Scores are measured on the decoded result. Neither mode resizes the input.
PRESETS = {"strict": (0.992, 0.964, 43, 12), "compact": (0.982, 0.930, 39, 19)}
MAX_PIXELS = 50_000_000


def quality(reference, candidate):
    """Block SSIM on luma plus RGB error, with a separate check for bad local detail.

    Work in strips to cap float buffers. Premultiplication discounts invisible
    colors. Exact alpha is checked separately, including for perceptual modes.
    """
    total, squared, scores, errors = 0, 0.0, [], []
    for top in range(0, reference.height, 128):
        box = (0, top, reference.width, min(top + 128, reference.height))
        a, b = (np.asarray(im.crop(box), dtype=np.float32) for im in (reference, candidate))
        if not np.array_equal(a[..., 3], b[..., 3]):
            return None
        opacity = a[..., 3:] / 255
        # Composite against middle gray for the luma test.
        a = a[..., :3] * opacity + 128 * (1 - opacity)
        b = b[..., :3] * opacity + 128 * (1 - opacity)
        diff = (a - b) ** 2
        squared += float(diff.sum(dtype=np.float64))
        total += diff.size
        def blocks(arr):
            h, w = arr.shape
            pad = np.pad(arr, ((0, -h % 8), (0, -w % 8)), mode="edge")
            return pad.reshape(pad.shape[0] // 8, 8, pad.shape[1] // 8, 8)
        ya, yb = (blocks(arr @ np.array([.2126, .7152, .0722], np.float32)) for arr in (a, b))
        axes = (1, 3)
        ma, mb = ya.mean(axes), yb.mean(axes)
        da, db = ya - ma[:, None, :, None], yb - mb[:, None, :, None]
        structural = (2 * (da * db).mean(axes) + 58.5225) / ((da * da + db * db).mean(axes) + 58.5225)
        scores.append(((2 * ma * mb + 6.5025) / (ma * ma + mb * mb + 6.5025) * structural).ravel())
        errors.append(np.sqrt(blocks(diff.mean(2)).mean(axes)).ravel())
    s = np.concatenate(scores)
    local_error = np.concatenate(errors)
    return (float(s.mean()), float(np.percentile(s, 1)), 99 if squared == 0 else 10 * log10(255 ** 2 * total / squared),
            max(float(np.percentile(local_error, 99.9)), float(local_error.max()) / 2))


def encode_image(data, preset="strict"):
    if preset not in {*PRESETS, "exact"}:
        raise ValueError("Unknown quality setting")
    source = Image.open(BytesIO(data))
    result = {"sourceBytes": len(data), "width": source.width, "height": source.height,
              "candidates": [], "sourceFormat": source.format, "reason": ""}
    if source.width * source.height > MAX_PIXELS or max(source.size) > 16383:
        raise ValueError("Choose an image up to 50 megapixels and 16,383 pixels per side.")
    if getattr(source, "is_animated", False):
        if source.format == "WEBP":
            return {**result, "winner": "Original WebP", "bytes": len(data),
                    "reason": "Already animated WebP. All frames and timing are preserved."}, data
        raise ValueError("Choose a still image or an animated WebP. Converting this animation would discard its timing.")
    # Preserve HDR, high bit depth, non-sRGB and formats with special rendering.
    if source.format not in ("JPEG", "PNG", "WEBP", "GIF") or source.mode not in ("RGB", "RGBA", "L", "LA", "P", "1"):
        raise ValueError("Choose an 8-bit RGB or grayscale JPEG, PNG, GIF or WebP.")
    if source.format == "PNG" and (data[24] > 8 or any(key in source.info for key in ("chromaticity", "gamma")) and "srgb" not in source.info and "icc_profile" not in source.info):
        raise ValueError("Export an 8-bit sRGB version of this PNG to convert it to WebP.")
    icc = source.info.get("icc_profile")
    if icc:
        try:
            description = ImageCms.getProfileDescription(ImageCms.ImageCmsProfile(BytesIO(icc))).lower()
        except (OSError, ValueError):
            raise ValueError("The color profile could not be read. Export an sRGB version to convert it to WebP.")
        if "srgb" not in description and "s-rgb" not in description:
            raise ValueError("Export an sRGB version to preserve this image’s colors in WebP.")
    ref = ImageOps.exif_transpose(source).convert("RGBA")
    result.update(width=ref.width, height=ref.height)
    pixels = ref.convert("RGB") if ref.getextrema()[3] == (255, 255) else ref
    pixels.info.clear()
    profile = {"icc_profile": icc} if icc else {}
    winner, name = None, None
    if source.format == "WEBP":
        winner, name = data, "Original WebP"
        result["candidates"].append({"name": name, "bytes": len(data), "pass": True, "ssim": 1})

    def try_webp(label, check_exact=False, **options):
        nonlocal winner, name
        buff = BytesIO()
        pixels.save(buff, "WEBP", **profile, **options)
        encoded = buff.getvalue()
        decoded = Image.open(BytesIO(encoded)).convert("RGBA")
        score = None
        if check_exact:
            passed = all(
                ref.crop((0, y, ref.width, min(y + 128, ref.height))).tobytes() ==
                decoded.crop((0, y, ref.width, min(y + 128, ref.height))).tobytes()
                for y in range(0, ref.height, 128)
            )
        else:
            score = quality(ref, decoded)
            mean, tail, psnr, rms = PRESETS[preset]
            passed = bool(score and score[0] >= mean and score[1] >= tail and score[2] >= psnr and score[3] <= rms)
        result["candidates"].append({"name": label, "bytes": len(encoded), "pass": passed,
                                     "ssim": round(score[0], 5) if score else (1 if passed else None)})
        if passed and (winner is None or len(encoded) < len(winner)):
            winner, name = encoded, label
        return passed
    try_webp("WebP lossless", True, lossless=True, method=6, exact=True)
    if preset != "exact":
        lo, hi = 32, 100
        while lo <= hi:
            q = (lo + hi) // 2
            if try_webp(f"WebP · Q{q}", quality=q, method=6, alpha_quality=100):
                hi = q - 1
            else:
                lo = q + 1
    if preset == "strict" and name in ("WebP lossless", "Original WebP"):
        # In lossless mode, quality controls encoder effort. Method 6 at
        # effort 100 is expensive on large images, so use method 5 there.
        method = 6 if ref.width * ref.height <= 512 * 512 else 5
        try_webp("WebP lossless · extra compression", True, lossless=True,
                 method=method, quality=100, exact=True)
    if winner is None:
        raise ValueError("No WebP passed the selected quality check.")
    result.update(winner=name, bytes=len(winner))
    return result, winner
