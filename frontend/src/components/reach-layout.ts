// Original laptop viewing angle; clearance must not change this perspective.
export const REACH_CAMERA_TILT = 14;

export const REACH_RINGS = [
  { t: 90, y: 0, l: 0, s: 109, r: 131 },
  { t: 83, y: 18, l: 7, s: 122, r: 120 },
] as const;

/** Project the four phone corners at scene unit 1, matching the CSS transforms. */
export function reachPhoneBounds(ringIndex: number, angle: number, rotation: number, radiusMultiplier = 1) {
  const ring = REACH_RINGS[ringIndex]!;
  const radians = Math.PI / 180;
  const radius = (0.36 + 0.2 * ringIndex + (ringIndex ? 0.07 : 0)) * 1.35 * ring.r / 100 * radiusMultiplier;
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
    const perspective = 1.75 / (1.75 - cameraZ);
    points.push({ x: worldX * perspective, y: cameraY * perspective });
  }
  return {
    left: Math.min(...points.map(point => point.x)),
    right: Math.max(...points.map(point => point.x)),
    top: Math.min(...points.map(point => point.y)),
    bottom: Math.max(...points.map(point => point.y)),
  };
}

let orbitBounds: ReturnType<typeof reachPhoneBounds>[] | undefined;

/** Find one scale that clears the actual text layer throughout both circles. */
export function reachClearanceUnit(baseUnit: number, textWidth: number, textHeight: number): number {
  orbitBounds ??= REACH_RINGS.flatMap((_, ringIndex) =>
    Array.from({ length: 360 }, (_, degree) => [-5, 5].map(rotation =>
      reachPhoneBounds(ringIndex, degree * Math.PI / 180, rotation),
    )).flat(),
  );
  // The layer extends 8px past the heading; keep another 8px of clear space.
  const halfWidth = textWidth / 2 + 16;
  const halfHeight = textHeight / 2 + 16;
  let unit = baseUnit;
  for (const bounds of orbitBounds) {
    const escape = [];
    if (bounds.left > 0) escape.push(halfWidth / bounds.left);
    if (bounds.right < 0) escape.push(-halfWidth / bounds.right);
    if (bounds.top > 0) escape.push(halfHeight / bounds.top);
    if (bounds.bottom < 0) escape.push(-halfHeight / bounds.bottom);
    unit = Math.max(unit, Math.min(...escape));
  }
  return unit;
}

/** One uniform scale from the 1280x720 laptop composition. */
export function reachSceneUnit(width: number, height: number, textWidth: number, textHeight: number): number {
  const viewportScale = Math.min(width / 1280, height / 720);
  // The reference headline is 820px wide and two 56.576px lines high.
  // Wrapping may require more room than scaling by viewport width alone.
  const textScale = Math.max(textWidth / 820, textHeight / 113.152);
  return 691.2 * Math.max(viewportScale, textScale);
}
