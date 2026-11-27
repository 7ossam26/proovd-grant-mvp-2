from io import BytesIO
from pathlib import Path
import unittest
import numpy as np
from PIL import Image
from compress import encode_image, quality


def as_bytes(image, fmt="PNG", **options):
    stream = BytesIO()
    image.save(stream, fmt, **options)
    return stream.getvalue()


class ImageLabTests(unittest.TestCase):
    def test_exact_alpha_and_orientation(self):
        rng = np.random.default_rng(12)
        image = Image.fromarray(rng.integers(0, 256, (32, 65, 4), dtype=np.uint8))
        exif = Image.Exif()
        exif[274] = 6
        source = as_bytes(image, exif=exif, compress_level=0)
        result, compressed = encode_image(source, "exact")
        self.assertEqual((result["width"], result["height"]), (32, 65))
        from PIL import ImageOps
        decoded = ImageOps.exif_transpose(Image.open(BytesIO(compressed))).convert("RGBA")
        np.testing.assert_array_equal(decoded, image.transpose(Image.Transpose.ROTATE_270))
        self.assertEqual(Image.open(BytesIO(compressed)).format, "WEBP")

    def test_inputs_that_cannot_be_converted_do_not_return_original_downloads(self):
        first = Image.new("RGB", (20, 20), "red")
        animation = as_bytes(first, "GIF", save_all=True, append_images=[Image.new("RGB", first.size)], duration=80)
        high_depth = as_bytes(Image.new("I;16", (20, 20), 12345))
        for data in [animation, high_depth]:
            with self.subTest(source=Image.open(BytesIO(data)).format), self.assertRaises(ValueError):
                encode_image(data)

    def test_animated_webp_keeps_all_frames(self):
        first = Image.new("RGB", (20, 20), "red")
        data = as_bytes(first, "WEBP", save_all=True, append_images=[Image.new("RGB", first.size)], duration=80)
        result, encoded = encode_image(data)
        self.assertEqual(result["winner"], "Original WebP")
        self.assertEqual(encoded, data)

    def test_exact_webp_even_when_the_source_is_smaller(self):
        pixels = np.random.default_rng(5).integers(0, 256, (80, 80, 3), dtype=np.uint8)
        source = as_bytes(Image.fromarray(pixels), "JPEG", quality=20)
        result, encoded = encode_image(source, "exact")
        self.assertGreater(result["bytes"], len(source))
        decoded = Image.open(BytesIO(encoded))
        self.assertEqual(decoded.format, "WEBP")
        np.testing.assert_array_equal(decoded.convert("RGB"), Image.open(BytesIO(source)).convert("RGB"))

    def test_already_small_webp_can_win_without_generation_loss(self):
        pixels = np.random.default_rng(15).integers(0, 256, (64, 64, 3), dtype=np.uint8)
        source = as_bytes(Image.fromarray(pixels), "WEBP", quality=15)
        result, encoded = encode_image(source, "exact")
        self.assertEqual(result["winner"], "Original WebP")
        self.assertEqual(encoded, source)

    def test_extra_compression_preserves_every_pixel_of_the_previous_lossless_result(self):
        logo = Path(__file__).resolve().parents[2] / "frontend/public/assets/proovd-logo.png"
        data = logo.read_bytes()
        pixels = Image.open(BytesIO(data)).convert("RGBA")
        previous = as_bytes(pixels, "WEBP", lossless=True, method=6, quality=80, exact=True)
        result, encoded = encode_image(data, "strict")
        self.assertTrue(any(c["name"] == "WebP lossless · extra compression" for c in result["candidates"]))
        self.assertLessEqual(len(encoded), len(previous))
        np.testing.assert_array_equal(Image.open(BytesIO(encoded)).convert("RGBA"),
                                      Image.open(BytesIO(previous)).convert("RGBA"))

    def test_quality_checks_alpha_and_local_damage(self):
        ref = Image.new("RGBA", (128, 128), "white")
        altered = ref.copy()
        altered.putpixel((1, 1), (255, 255, 255, 0))
        self.assertIsNone(quality(ref, altered))
        altered.paste((0, 0, 0, 255), (0, 0, 8, 8))
        self.assertGreater(quality(ref, altered)[3], 12)

    def test_smallest_passing_candidate_wins(self):
        data = as_bytes(Image.new("RGB", (32, 32), "orange"), compress_level=0)
        for preset in ("strict", "compact", "exact"):
            with self.subTest(preset=preset):
                result, encoded = encode_image(data, preset)
                passing = [r["bytes"] for r in result["candidates"] if r["pass"]]
                self.assertEqual(len(encoded), min(passing))
                self.assertTrue(all("WebP" in r["name"] for r in result["candidates"]))
                decoded = Image.open(BytesIO(encoded))
                self.assertEqual(decoded.format, "WEBP")
                self.assertEqual(decoded.size, (32, 32))


if __name__ == "__main__":
    unittest.main()
