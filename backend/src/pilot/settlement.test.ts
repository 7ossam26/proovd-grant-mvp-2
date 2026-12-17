import { test, expect } from "vitest";
import { allocation, protectedAt, debt } from "./settlement.js";
test("A4.3 full, half, tax, bonus and repeated returns", () => {
  for (const [amount, keep, credit, reduction] of [
    [2000, false, 1160, 1000],
    [2000, true, 160, 0],
    [1000, false, 580, 500],
    [1000, true, 80, 0],
  ] as const) {
    expect(allocation(2000, 1160, 1000, 0, amount, keep)).toEqual({
      credit,
      reduction,
    });
  }
  expect(allocation(2200, 1260, 1100, 0, 1100, false)).toEqual({
    credit: 630,
    reduction: 550,
  });
  expect(allocation(2000, 160, 0, 0, 1000, false).credit).toBe(80);
  expect(allocation(2000, 0, 0, 0, 1000, false).credit).toBe(0);
  expect(
    allocation(2000, 1160, 1000, 0, 777, false).credit +
      allocation(2000, 1160, 1000, 777, 1223, false).credit,
  ).toBe(1160);
  expect(() => allocation(2000, 1160, 1000, 1000, 1001, false)).toThrow();
  expect(debt(1160, 580, 80, 100)).toBe(400);
});
test("requires available credit or eventual success of an already irreversible transfer", () => {
  expect(protectedAt({ available: 9 }, 10)).toBe(true);
  expect(protectedAt({ sent: 8, available: 12, irreversible: 10 }, 10)).toBe(
    true,
  );
  expect(protectedAt({ sent: 8, failed: 12, irreversible: 10 }, 10)).toBe(
    false,
  );
  expect(protectedAt({ sent: 8, available: 12, irreversible: 11 }, 10)).toBe(
    false,
  );
  expect(protectedAt({ sent: 10, available: 12, irreversible: 10 }, 10)).toBe(
    false,
  );
});

import { clearPause, hasPause, pauseSales, type Answers } from "./kernel.js";
import { picture } from "./media.js";
import sharp from "sharp";
test("separate checkout restrictions clear independently", () => {
  const a: Answers = {};
  for (const reason of [
    "Delivery failed.",
    "Collection failed.",
    "Delivery failed.",
    "Refund needs attention.",
  ])
    pauseSales(a, reason);
  clearPause(a, "Collection failed.");
  expect(hasPause(a, "Delivery failed.")).toBe(true);
  clearPause(a, "Delivery failed.");
  expect(a.paused).toBe("Refund needs attention.");
  clearPause(a, "Refund needs attention.");
  expect(a).toEqual({});
});
test("rejects non-images, strips metadata and saves the correct crop dimensions", async () => {
  const jpeg = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "#fafafa" },
  })
    .withMetadata()
    .jpeg()
    .toBuffer();
  for (const wide of [true, false]) {
    const data = await picture(
      "data:image/jpeg;base64," + jpeg.toString("base64"),
      wide,
    );
    const meta = await sharp(
      Buffer.from(data.split(",")[1], "base64"),
    ).metadata();
    expect([meta.width, meta.height]).toEqual(wide ? [960, 522] : [384, 384]);
    expect(meta.exif).toBeUndefined();
  }
  await expect(picture("data:image/jpeg;base64,ZmFrZQ==")).rejects.toThrow();
});
