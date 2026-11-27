import type { AffiliateShowcase, ShowcaseVideo, ShowcasePost, ShowcaseMessage, ThumbnailCrop } from '@proovd/shared';

export type ShowcaseSlide =
  | { kind: 'video'; video: ShowcaseVideo; number: number }
  | { kind: 'post'; post: ShowcasePost; number: number }
  | { kind: 'message'; message: ShowcaseMessage; number: number }
  | { kind: 'course'; cover: string; title: string | null; url: string | null; description?: string }
  | { kind: 'picture'; crop?: ThumbnailCrop; src: string; caption: string; number: number };

type Kind = ShowcaseSlide['kind'];
const rank: Record<Kind, number> = { video: 0, post: 1, message: 2, course: 3, picture: 4 };

function groupedSlides(value: AffiliateShowcase): Record<Kind, ShowcaseSlide[]> {
  return {
    video: (value.videos ?? []).map((video, at) => ({ kind: 'video', video, number: at + 1 })),
    post: (value.posts ?? []).map((post, at) => ({ kind: 'post', post, number: at + 1 })),
    message: (value.messages ?? []).map((message, at) => ({ kind: 'message', message, number: at + 1 })),
    course: value.course ? [{ kind: 'course', ...value.course }] : [],
    picture: (value.pictures ?? []).map((src, at) => ({ kind: 'picture', src, crop: value.pictureCrops?.[at] ?? undefined, number: at + 1, caption: value.captions?.[at] ?? '' })),
  };
}

export function showcaseSlides(value?: AffiliateShowcase | null): ShowcaseSlide[] {
  if (!value) return [];
  const groups = groupedSlides(value);
  const grouped = Object.values(groups).flat();
  if (!value.displayOrder || value.displayOrder.length !== grouped.length) return grouped;
  const next = { video: 0, post: 0, message: 0, course: 0, picture: 0 };
  const slides: ShowcaseSlide[] = [];
  for (const kind of value.displayOrder) {
    const slide = groups[kind]?.[next[kind]++];
    if (!slide) return grouped;
    slides.push(slide);
  }
  return slides;
}

export function slideKey(item: ShowcaseSlide): string {
  switch (item.kind) {
    case 'video': return 'video:' + item.video.url;
    case 'post': return 'post:' + item.post.url;
    case 'message': return 'message:' + item.message.community + ':' + (item.message.url || item.message.text);
    case 'picture': return 'picture:' + item.src;
    case 'course': return 'course';
  }
}

function setOrder(value: AffiliateShowcase, order: Kind[]): AffiliateShowcase {
  const grouped = order.every((kind, at) => !at || rank[kind] >= rank[order[at - 1]!]);
  if (grouped && !value.displayOrder) return value;
  return { ...value, displayOrder: grouped ? undefined : order };
}

/** Edits made in a source picker keep existing slots. New picks go at the end. */
export function keepSlideOrder(before: AffiliateShowcase, after: AffiliateShowcase): AffiliateShowcase {
  if (before.videos === after.videos && before.posts === after.posts && before.messages === after.messages &&
      before.pictures === after.pictures && Boolean(before.course) === Boolean(after.course)) return after;
  const available = new Map(Object.values(groupedSlides(after)).flat().map(slide => [slideKey(slide), slide]));
  const order: Kind[] = [];
  for (const slide of showcaseSlides(before)) {
    if (available.delete(slideKey(slide))) order.push(slide.kind);
  }
  for (const slide of available.values()) order.push(slide.kind);
  return setOrder(after, order);
}

/** Store each kind in its new relative order and carry a picture's caption with it. */
export function applySlideOrder(value: AffiliateShowcase, slides: ShowcaseSlide[]): AffiliateShowcase {
  const next: AffiliateShowcase = { ...value, videos: [], posts: [], messages: [], pictures: [], captions: [], course: undefined };
  for (const slide of slides) {
    switch (slide.kind) {
      case 'video': next.videos.push(slide.video); break;
      case 'post': next.posts.push(slide.post); break;
      case 'message': next.messages.push(slide.message); break;
      case 'course': next.course = { cover: slide.cover, title: slide.title, url: slide.url, ...(slide.description && { description: slide.description }) }; break;
      case 'picture': next.pictures.push(slide.src); next.captions!.push(slide.caption); break;
    }
  }
  const crops = slides.flatMap(slide => slide.kind === 'picture' ? [slide.crop ?? null] : []);
  if (crops.some(Boolean)) next.pictureCrops = crops;
  else delete next.pictureCrops;
  return setOrder(next, slides.map(item => item.kind));
}
