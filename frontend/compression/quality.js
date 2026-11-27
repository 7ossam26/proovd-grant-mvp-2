// Same four gates as tools/image-lab/compress.py. Edge blocks repeat their
// last pixel. Alpha must match exactly, even in the perceptual presets.
export const targets = { strict: [0.992, 0.964, 43, 12], compact: [0.982, 0.93, 39, 19] };

function percentile(sorted, fraction) {
  const pos = (sorted.length - 1) * fraction;
  const low = Math.floor(pos);
  return sorted[low] + (sorted[Math.ceil(pos)] - sorted[low]) * (pos - low);
}

export function meetsTarget(source, decoded, limits) {
  const { width, height, data } = source;
  if (decoded.width !== width || decoded.height !== height) return false;
  const other = decoded.data;
  const count = Math.ceil(width / 8) * Math.ceil(height / 8);
  const blocks = new Float64Array(count);
  const local = new Float64Array(count);
  let index = 0,
    totalSSIM = 0,
    squared = 0;
  for (let y = 0; y < height; y += 8) {
    for (let x = 0; x < width; x += 8) {
      let a = 0,
        b = 0,
        aa = 0,
        bb = 0,
        ab = 0,
        error = 0;
      for (let dy = 0; dy < 8; dy++) {
        const row = Math.min(y + dy, height - 1) * width;
        for (let dx = 0; dx < 8; dx++) {
          const p = 4 * (row + Math.min(x + dx, width - 1));
          if (data[p + 3] !== other[p + 3]) return false;
          const alpha = data[p + 3] / 255,
            background = 128 * (1 - alpha);
          const l = (data[p] * 0.2126 + data[p + 1] * 0.7152 + data[p + 2] * 0.0722) * alpha + background;
          const r = (other[p] * 0.2126 + other[p + 1] * 0.7152 + other[p + 2] * 0.0722) * alpha + background;
          const diff =
            ((data[p] - other[p]) ** 2 +
              (data[p + 1] - other[p + 1]) ** 2 +
              (data[p + 2] - other[p + 2]) ** 2) *
            alpha ** 2;
          a += l;
          b += r;
          aa += l * l;
          bb += r * r;
          ab += l * r;
          error += diff;
          if (x + dx < width && y + dy < height) squared += diff;
        }
      }
      a /= 64;
      b /= 64;
      const ssim =
        (((2 * a * b + 6.5025) / (a * a + b * b + 6.5025)) * (2 * (ab / 64 - a * b) + 58.5225)) /
        (aa / 64 - a * a + bb / 64 - b * b + 58.5225);
      blocks[index] = ssim;
      local[index++] = Math.sqrt(error / 192);
      totalSSIM += ssim;
    }
  }
  const [mean, tail, psnr, rms] = limits;
  if (totalSSIM / count < mean || squared > (255 ** 2 * width * height * 3) / 10 ** (psnr / 10)) return false;
  blocks.sort();
  local.sort();
  return percentile(blocks, 0.01) >= tail && Math.max(percentile(local, 0.999), local[count - 1] / 2) <= rms;
}
