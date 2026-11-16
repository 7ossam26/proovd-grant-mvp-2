/**
 * The reach orbit's composition (2026-11-16), taken from the supplied
 * reference, "Teeb Reach Orbit (standalone)".
 *
 * Everything is sized from one `unit` that the WINDOW decides — the way the
 * reference does it — so the two rings sit in the same place on every screen:
 * the inner ring a clean ellipse around the headline, the outer one tipped 7°
 * and turned 18° around it, and the two never cross.
 *
 * This replaces an earlier rule that grew the scene until no phone could pass
 * behind the headline. That inflated it to ~1.8× on laptops, which is what
 * pushed the outer ring below the window and made the two rings collide; the
 * reference simply draws the headline on top.
 */

/** The camera looks down at the rings at this angle. */
export const REACH_CAMERA_TILT = 14;

/** The camera's distance, in units — `perspective: calc(var(--u) * 1.75)` there. */
export const REACH_PERSPECTIVE = 1.75;

/**
 * The reference's rings: `t` tilt and `y` yaw in degrees, `l` lift and `s` card
 * scale and `r` radius in percent.
 */
export const REACH_RINGS = [
  // Inner ring 137 (the reference's 131, about 5% wider; 2026-11-16).
  { t: 90, y: 0, l: 0, s: 109, r: 137 },
  { t: 83, y: 18, l: 7, s: 122, r: 120 },
] as const;

/**
 * How many phones the orbit draws (the rings' own capacity caps each one).
 * Half the reference's 90/72 (2026-11-16), to keep it light on slower
 * machines; the spin is three times the reference's on desktop to keep the
 * rings lively.
 */
export const REACH_PHONES = { wide: 45, narrow: 36 } as const;

/** How fast the rings turn, by stage width. Phones were already 6×. */
export function reachSpin(width: number): number {
  return width <= 600 ? 6 : 3 * (width <= 1024 ? 2.5 : width < 1280 ? 1.5 : 1);
}

/** Phones and portrait tablets: the reference's `narrow`. */
export function reachIsNarrow(width: number, height: number): boolean {
  return width <= 700 || width / height < 1.1;
}

/**
 * The scene unit for a stage of this size: the reference's "Same on every
 * screen" fit — the 924×540 frame scaled to the window with a 4% margin — and
 * its own narrow rule for phones.
 */
export function reachUnit(width: number, height: number): number {
  const edge = 0.04;
  if (reachIsNarrow(width, height)) return Math.min(height * 0.62, (width / 0.8) * (1 - edge));
  return Math.min(height, width / (924 / 540)) * (1 - edge);
}

/** Each ring's radius at unit 1, exactly as the frame loop builds it. */
export function reachRingRadius(ringIndex: number): number {
  const ring = REACH_RINGS[ringIndex]!;
  return (0.36 + 0.2 * ringIndex + (ringIndex ? 0.07 : 0)) * 1.35 * (ring.r / 100);
}

/** Project the four phone corners at scene unit 1, matching the CSS transforms. */
export function reachPhoneBounds(ringIndex: number, angle: number, rotation: number, radiusMultiplier = 1) {
  const ring = REACH_RINGS[ringIndex]!;
  const radians = Math.PI / 180;
  const radius = reachRingRadius(ringIndex) * radiusMultiplier;
  const x0 = Math.cos(angle) * radius;
  const y0 = Math.sin(angle) * radius;
  const y = y0 * Math.cos(ring.t * radians) - ring.l / 100;
  const z0 = y0 * Math.sin(ring.t * radians);
  const x = x0 * Math.cos(ring.y * radians) + z0 * Math.sin(ring.y * radians);
  const z = z0 * Math.cos(ring.y * radians) - x0 * Math.sin(ring.y * radians);
  const rotateY = Math.atan2(-x, -z);
  const rotateX = Math.asin(y / Math.hypot(x, y, z));
  const rotateZ = rotation * radians;
  const cameraSin = -Math.sin(REACH_CAMERA_TILT * radians);
  const cameraCos = Math.cos(REACH_CAMERA_TILT * radians);
  const points: Array<{ x: number; y: number }> = [];
  for (const sideX of [-1, 1]) for (const sideY of [-1, 1]) {
    // Include the largest pop overshoot, not just the phone's resting size.
    const cornerX = sideX * 0.074 / 2 * ring.s / 100 * 1.15;
    const cornerY = sideY * 0.0897 / 2 * ring.s / 100 * 1.15;
    const x1 = cornerX * Math.cos(rotateZ) - cornerY * Math.sin(rotateZ);
    const y1 = cornerX * Math.sin(rotateZ) + cornerY * Math.cos(rotateZ);
    const y2 = y1 * Math.cos(rotateX);
    const z2 = y1 * Math.sin(rotateX);
    const worldX = x + x1 * Math.cos(rotateY) + z2 * Math.sin(rotateY);
    const worldY = y + y2;
    const worldZ = z - x1 * Math.sin(rotateY) + z2 * Math.cos(rotateY);
    const cameraY = worldY * cameraCos - worldZ * cameraSin - 0.03;
    const cameraZ = worldY * cameraSin + worldZ * cameraCos;
    const perspective = REACH_PERSPECTIVE / (REACH_PERSPECTIVE - cameraZ);
    points.push({ x: worldX * perspective, y: cameraY * perspective });
  }
  return {
    left: Math.min(...points.map(point => point.x)),
    right: Math.max(...points.map(point => point.x)),
    top: Math.min(...points.map(point => point.y)),
    bottom: Math.max(...points.map(point => point.y)),
  };
}
