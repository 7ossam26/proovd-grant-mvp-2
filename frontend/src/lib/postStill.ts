/**
 * How a real post's still sits in a frame that crops it: the Founder's
 * dashboard frames, and the frame Admin slides it in. One rule for both, so
 * what Admin sees is what the dashboard draws.
 *
 * ── Left or right (2026-11-20) ─────────────────────────────────────────────
 * A platform's picture is often wide and these frames are tall, so a frame cut
 * around the centre can lose the person in it; Proovd can slide the picture
 * for a post (the owner: "sometimes it doesn't get the face so I wanna move it
 * left or right"). `stillX` is how far across the frame looks: `0` the
 * picture's left edge, `100` its right. Nothing set leaves it on the centre.
 *
 * ── YouTube's bands ────────────────────────────────────────────────────────
 * YouTube's own still of a video (`hqdefault`, `sddefault`) is a 4:3 picture
 * with the wide video in its middle and a black band above and below. A tall
 * frame fills its height with the whole picture, bands included, which the
 * owner's rule forbids (a picture fills its frame, never a mat). Every frame
 * that crops a post's still is taller than it is wide, so such a picture is
 * drawn a third larger about the point the frame looks at: the bands fall
 * outside the frame, which clips them, and both edges stay reachable.
 */

import { readVideoAddress, type ShowcaseVideo } from '@proovd/shared';

/** Use the same artwork for an imported video and for an older, externally hosted cover. */
export function thumbnailSources(video: Pick<ShowcaseVideo, 'thumbnail' | 'url'>): string[] {
  const src = video.thumbnail;
  if (!src) return [];
  const base = /^(https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/)/.exec(src)?.[1];
  if (!base) return [src];
  const preferred = readVideoAddress(video.url)?.tall ? ['oardefault', 'hq720'] : ['hq720'];
  return [...new Set([...preferred.map(name => base + name + '.jpg'), src])];
}

const BANDED_STILL = /^https:\/\/i\.ytimg\.com\/vi\/[\w-]{11}\/(?:hqdefault|sddefault)\.jpg$/;
/** 4:3 over 16:9, and a hair more: the bands' edges are soft in the file. */
const BAND_ZOOM = 1.36;

export const isBandedStill = (still?: string | null): boolean => typeof still === 'string' && BANDED_STILL.test(still);

export interface StillLook {
  objectPosition: string;
  transform?: string;
  transformOrigin?: string;
}

export function stillLook(stillX: number | null | undefined, still?: string | null): StillLook | undefined {
  const banded = isBandedStill(still);
  if ((stillX === null || stillX === undefined) && !banded) return undefined;
  const at = `${stillX ?? 50}% 50%`;
  return banded ? { objectPosition: at, transform: `scale(${BAND_ZOOM})`, transformOrigin: at } : { objectPosition: at };
}
