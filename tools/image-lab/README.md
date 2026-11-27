# Proovd image comparison

The encoder follows Cloudinary's use of per-image perceptual checks. Google documents WebP's separate lossless mode and lossless alpha channel. The thresholds below belong to this prototype. [Cloudinary on automatic quality](https://cloudinary.com/documentation/image_optimization) · [Google on WebP](https://developers.google.com/speed/webp)

Run `python -m pip install -r tools/image-lab/requirements.txt` and `python tools/image-lab/server.py`. Open http://localhost:5186. The loopback service processes one image at a time in memory. Use founder portraits, affiliate media or admin artwork as samples. Upload or paste an image, try a quality preset, drag the comparison at actual pixels, and download the smallest WebP that passes the selected quality check.

The visual presets compare full-resolution lossless WebP with lossy WebP at a range of quality settings. Acceptance checks decoded alpha, average 8×8 block SSIM, bottom-percentile block SSIM, RGB PSNR and high-percentile and worst-case block error. These measure different artifacts. A single SSIM average can hide damage to small text. Thresholds live in `PRESETS` in `compress.py`. Exact mode checks every oriented RGBA pixel. An existing WebP is also eligible at its original size. Converting another format can increase file size, particularly in exact mode. Run the regression cases with `python -m unittest discover -s tools/image-lab`.

When a lossless encoding or the original WebP wins the visually lossless preset, the encoder tries one more lossless pass at maximum effort. It uses the smaller file only after checking every decoded RGBA pixel.

The demo accepts standard SDR JPEG, PNG, still GIF and WebP. Animated WebP keeps its original frames and timing. Other animations, higher bit depths, unsupported color profiles and images above 50 MP or 16,383 pixels on a side produce an explanation in the demo. The request limit is 32 MiB. Re-encoded images normalize EXIF orientation and discard auxiliary metadata apart from the supported ICC profile. This demo evaluates the original upload before any role-specific crop. The app applies the same strict quality gates in a browser worker before saving new user uploads. Existing avatar crops and inline size limits apply to the rendered profile picture. Repository media is processed only when selected in the standalone batch page.

Build the offline batch page with `node tools/image-lab/build-batch.mjs output.html`. The HTML embeds the upload codec, holds each original for reruns and exports the selected versions as WebP files or a ZIP.
