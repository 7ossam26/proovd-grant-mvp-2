import { withBrowserPosts, type Capture } from './profileReader.js';
import type { ThumbnailCrop } from '@proovd/shared';
/**
 * The Admin client for affiliates and matches (2026-11-16).
 *
 * One typed call per Admin route in `backend/src/routes/matches.ts`. The fetch
 * helper is the panel's own, so a refusal arrives in the server's words.
 *
 * A match is an affiliate set for one Founder's campaign at a percentage. The
 * Founder and the affiliate each accept or pass in their own flow; Admin sets,
 * changes and removes matches and never answers for either side.
 */

import { AFFILIATE_SUBTYPE_DEFINITIONS, CREATOR_CHANNEL_TILES, POST_FILE_LIMIT, POST_FILE_TYPES, SHOWCASE_LIMITS, postFileExtension, type AffiliateShowcase, type CardStatKey, type PostBlock, type ShowcaseMessage, type ShowcasePlatform, type ShowcaseStat, type ShowcaseVideo } from '@proovd/shared';
import { AdminRequestError, call } from '../api.js';
import { announcePostsChanged } from '../postsAwaiting.js';
import { photoFromDataUrl, showcasePictureDataUrl, youtubeCoverFile } from '../photo.js';
import { isBandedStill, thumbnailSources } from '../../../lib/postStill.js';
import type { ChosenVideoView, EpisodeView, XPostView } from '../../../surfaces/founder/founder-home-data.js';

const enc = encodeURIComponent;

export type MatchDecision = 'accept' | 'pass';
export type MatchState = 'waiting' | 'matched' | 'passed' | 'ended';

/** A post an affiliate handed in for one Founder, and where Proovd's check of it stands (§17). */
export interface MatchPost {
  id: string;
  url: string;
  /** `tiktok`, `instagram`, `youtube` or `other`, as the affiliate said; null when they did not. */
  channel: string | null;
  submittedAt: string;
  /** `submitted`, `passed`, `correction_needed` or `rejected`; `removed` once Admin took an accepted one off. */
  status: string;
  /**
   * Where an accepted post's picture loads from (2026-11-20): the one a Founder's dashboard draws it by. Null for a
   * post with no picture and for one that is not accepted; absent from an older reply.
   */
  still?: string | null;
  /** How far across that picture the dashboard's frame looks: 0 its left edge, 100 its right. Null is the centre. */
  stillX?: number | null;
  /**
   * The affiliate's own words about it (2026-11-30): the caption, and the description of where and how it went out.
   * A post handed in as a file (a student club's, a community's) has nothing else to read it by. Null when not written.
   */
  caption?: string | null;
  description?: string | null;
  /**
   * An accepted post that is writing (2026-12-01): its title, where it is from and when, as its Founder's dashboard
   * draws its card. Null otherwise; absent from an older reply.
   */
  article?: { title: string; site: string | null; publishedAt: string | null; minutes: number } | null;
  /** A post that went out on X, as X handed it over (2026-12-02): who, its words and attachments, the post it quotes. */
  xPost?: XPostView;
  /** A podcast episode as Spotify and Apple say it (2026-12-02): its title, show, length and sound. */
  episode?: EpisodeView;
  /** The video from its page a community's post is shown by (2026-12-02); its poster is its still. */
  chosenVideo?: ChosenVideoView;
  /** A community post's own icon, on a community the dashboard has no mark for (2026-12-03). */
  siteIcon?: string;
  /** How its picture is framed on a dashboard (2026-12-01): set by its affiliate and by Admin. Null is its middle. */
  stillCrop?: ThumbnailCrop | null;
  /** How it is framed in Active posts (2026-12-02); `stillCrop` is Live Posts'. */
  stillCropTile?: ThumbnailCrop | null;
}

/** One affiliate set for a Founder's campaign. */
export interface AdminMatch {
  associationId: string;
  prospectId: string;
  name: string | null;
  handle: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  /** Their share of each sale through their link: `35`, `12.5`. */
  percent: number;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  hasAccount: boolean;
  addedAt: string;
  /** Their profile picture, a small data URL, or null. */
  photo: string | null;
  /** What they handed in for this Founder, newest first. */
  posts: MatchPost[];
  /** The day this Founder's dashboard sim is on, 1 to 14: the same on every row here. Null until a post is accepted. */
  simDay: number | null;
}

/** An affiliate on Proovd's list who is not set for this Founder yet. */
export interface PoolAffiliate {
  prospectId: string;
  name: string | null;
  handle: string | null;
  platform: string | null;
  audience: string | null;
  hasAccount: boolean;
}

export interface CampaignMatches {
  matches: AdminMatch[];
  pool: PoolAffiliate[];
}

export const fetchCampaignMatches = (campaignId: string): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches`);

/** Sets an affiliate for this Founder, or changes the percentage of one already set. */
export const setCampaignMatch = (
  campaignId: string,
  prospectId: string,
  percent: number,
): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches`, {
    method: 'POST',
    body: JSON.stringify({ prospectId, percent }),
  });

export const removeCampaignMatch = (
  campaignId: string,
  associationId: string,
): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches/${enc(associationId)}`, {
    method: 'DELETE',
  });

/** The order the Founder meets these affiliates in, first to last (2026-12-01). */
export const orderCampaignMatches = (campaignId: string, order: string[]): Promise<CampaignMatches> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches/order`, {
    method: 'PUT',
    body: JSON.stringify({ order }),
  });

/* ── Posts and the dashboard sim (2026-11-19) ─────────────────────────────── */

/** What Admin says of a post after opening it. */
export type PostOutcome = 'accept' | 'ask_for_change';

/** The most that can be written when asking for a change. */
export const POST_CHANGE_MAX = 600;
/** The longest caption and description a post's words can be, as the server holds them (2026-12-02). */
export const POST_CAPTION_MAX = 220;
export const POST_DESCRIPTION_MAX = 1500;

/** How many days a campaign runs, and so how far its dashboard sim can be moved. */
export const SIM_DAYS = 14;

/**
 * Accepts one handed-in post, or asks for a change to it in Admin's own words. The first post accepted for a
 * Founder starts that Founder's dashboard sim at Day 1, so the day comes back with the post. Once it is decided,
 * the panel's counts of waiting posts and its other lists of them read again (`postsAwaiting.ts`).
 */
export const decidePost = (
  submissionId: string,
  outcome: PostOutcome,
  detail?: string,
): Promise<{ post: MatchPost; simDay: number | null }> =>
  call<{ post: MatchPost; simDay: number | null }>(`/api/admin/post-submissions/${enc(submissionId)}/decide`, {
    method: 'POST',
    body: JSON.stringify(outcome === 'ask_for_change' ? { outcome, detail } : { outcome }),
  }).then((decided) => {
    announcePostsChanged();
    return decided;
  });

/**
 * Removes a post Admin had accepted (2026-11-20). It comes off the Founder's dashboard and stops counting as an
 * accepted post, and the affiliate's own list says Proovd removed it. The dashboard sim's day does not move, so it
 * comes back as it was. A post that is not accepted is refused, in the server's words.
 */
export const removePost = (submissionId: string): Promise<{ post: MatchPost; simDay: number | null }> =>
  call(`/api/admin/post-submissions/${enc(submissionId)}/remove`, { method: 'POST', body: JSON.stringify({}) });

/** Changes what is written about a post, its caption and description, as its affiliate can (2026-12-02). */
export const editPostWords = (submissionId: string, words: { caption: string; description: string }): Promise<{ post: MatchPost }> =>
  call(`/api/admin/post-submissions/${enc(submissionId)}/words`, { method: 'PATCH', body: JSON.stringify(words) });

/**
 * Replaces a post's picture with one Admin chose (2026-12-03, the owner: "replace the image itself"): it is uploaded as
 * an affiliate's post file is, under the post's own partnership, then put on the post. Every card of the post draws it;
 * what the post was handed in as stays as it was.
 */
export async function replacePostPicture(submissionId: string, file: File): Promise<{ post: MatchPost }> {
  const extension = postFileExtension(file.name);
  if (!extension || !POST_FILE_TYPES[extension].startsWith('image/')) {
    throw new AdminRequestError({ error: 'invalid_value', status: 400, title: 'That file can’t be used', whatHappened: 'Choose a picture: a PNG, JPEG, WebP or GIF.', next: 'Nothing has changed.' });
  }
  if (file.size > POST_FILE_LIMIT) {
    throw new AdminRequestError({ error: 'invalid_value', status: 400, title: 'That file is too big', whatHappened: 'A post’s file can be up to 25 MB.', next: 'Nothing has changed. Choose a smaller one.' });
  }
  const { fileChecksum } = await import('../../../surfaces/founder/api.js');
  const grant = await call<{ src: string; url: string; requiredHeaders: Record<string, string> }>(
    `/api/admin/post-submissions/${enc(submissionId)}/upload`,
    { method: 'POST', body: JSON.stringify({ hash: await fileChecksum(file), ext: extension, size: file.size }) },
  );
  const sent = await fetch(grant.url, { method: 'PUT', headers: grant.requiredHeaders, body: file, credentials: 'omit' }).catch(() => null);
  if (!sent?.ok) {
    throw new AdminRequestError({ error: 'upload_failed', status: sent?.status ?? 0, title: 'The file did not finish uploading', whatHappened: 'Nothing has changed.', next: 'Try again.' });
  }
  return call(`/api/admin/post-submissions/${enc(submissionId)}/media`, { method: 'PUT', body: JSON.stringify({ src: grant.src }) });
}

/** Hands a post in for an affiliate whose partnership with this Founder is on, as they would (2026-12-02). */
export const handInPostFor = (campaignId: string, associationId: string, post: { url: string; channel: string; caption?: string; description?: string }): Promise<{ post: MatchPost }> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/matches/${enc(associationId)}/posts`, { method: 'POST', body: JSON.stringify(post) });

/**
 * Slides an accepted post's picture left or right (2026-11-20): `position` is how far across the picture the
 * dashboard's tall frame looks, a whole number from 0 (its left edge) to 100 (its right), or null to put it back on
 * the centre. The Founder's dashboard draws the post from there. It answers with where the frame now looks.
 */
export const movePostStill = (submissionId: string, position: number | null): Promise<{ stillX: number | null }> =>
  call(`/api/admin/post-submissions/${enc(submissionId)}/still-position`, { method: 'PUT', body: JSON.stringify({ position }) });

/**
 * Frames a post's picture as the dashboards draw it (2026-12-01), in Live Posts or (`'tile'`, 2026-12-02) in Active
 * posts; null puts it back to its middle.
 */
export const cropPostStill = (submissionId: string, crop: ThumbnailCrop | null, layout: 'live' | 'tile' = 'live'): Promise<{ stillCrop?: ThumbnailCrop | null; stillCropTile?: ThumbnailCrop | null }> =>
  call(`/api/admin/post-submissions/${enc(submissionId)}/still-crop`, { method: 'PUT', body: JSON.stringify(layout === 'tile' ? { crop, layout } : { crop }) });

/** Puts a campaign's dashboard sim on a day, 1 to 14. It moves only when Admin moves it. */
export const setSimDay = (campaignId: string, day: number): Promise<{ simDay: number; previous: number }> =>
  call(`/api/admin/campaigns/${enc(campaignId)}/sim-day`, { method: 'POST', body: JSON.stringify({ day }) });

/* ── The Affiliates tab ───────────────────────────────────────────────────── */

/** One row of the Affiliates list. */
export interface AffiliateListRow {
  prospectId: string;
  name: string | null;
  handle: string | null;
  email: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  hasAccount: boolean;
  /** How many Founders they are set for now. */
  founders: number;
  /** How many of those both sides have accepted. */
  partnerships: number;
  /** How many posts they handed in, for every Founder together. */
  posts: number;
  addedAt: string;
  photo: string | null;
}

export const listAffiliates = (): Promise<{ affiliates: AffiliateListRow[] }> =>
  call('/api/admin/affiliate-directory');

export const listAffiliateAudiences = (): Promise<{ audiences: (string | null)[] }> =>
  call('/api/admin/affiliate-directory/audiences');

export interface AffiliateCampaign {
  associationId: string;
  campaignId: string;
  campaignName: string;
  founderName: string | null;
  founderProspectId: string | null;
  percent: number;
  founderDecision: MatchDecision | null;
  affiliateDecision: MatchDecision | null;
  state: MatchState;
  addedAt: string;
  posts: MatchPost[];
  /** The day that campaign's dashboard sim is on, 1 to 14. Null until a post is accepted for it. */
  simDay: number | null;
}

/** One affiliate: who they are, every Founder they are set for, and who they could be. */
export interface AffiliateRecord {
  prospectId: string;
  name: string | null;
  handle: string | null;
  email: string | null;
  platform: string | null;
  audience: string | null;
  niche: string | null;
  bio: string | null;
  hasAccount: boolean;
  photo: string | null;
  /** Their channel's address as it is on file (2026-11-19); absent from an older reply. */
  channelLink?: string | null;
  /** What they have to show a Founder: videos, pictures and numbers. Absent from an older reply. */
  showcase?: AffiliateShowcase;
  campaigns: AffiliateCampaign[];
  open: { campaignId: string; campaignName: string; founderName: string | null }[];
}

export const setStatOrder = (prospectId: string, order: CardStatKey[]): Promise<{ ok: true }> =>
  call(`/api/admin/creators/${enc(prospectId)}/showcase/stat-order`, { method: 'PATCH', body: JSON.stringify({ order }) });

export const setStatVisibility = (prospectId: string, metric: CardStatKey, visible: boolean): Promise<{ ok: true }> =>
  call(`/api/admin/creators/${enc(prospectId)}/showcase/stat-visibility`, { method: 'PATCH', body: JSON.stringify({ metric, visible }) });

export const fetchAffiliate = (prospectId: string): Promise<AffiliateRecord> =>
  call(`/api/admin/creators/${enc(prospectId)}/matches`);

/** Sets their profile picture (a data URL from `photoDataUrl`), or takes it off with null. */
export const setAffiliatePhoto = (prospectId: string, photo: string | null): Promise<{ photo: string | null }> =>
  call(`/api/admin/creators/${enc(prospectId)}/photo`, { method: 'PUT', body: JSON.stringify({ photo }) });

/* ── What an affiliate has to show a Founder (2026-11-19) ─────────────────── */

/** One video on a channel, with what its platform says of it. */
export interface ListedVideo extends ShowcaseVideo {
  coverSource?: string | null;
  views: number | null;
  likes: number | null;
  publishedAt: string | null;
}

/** Who a channel says it is, for Admin to keep as the affiliate's handle and profile picture, or not. */
export interface ChannelProfile {
  /** `@veritasium`: from the channel itself, else from its address. */
  handle: string | null;
  /** The channel's own name for itself. Never the affiliate's legal name. */
  name: string | null;
  /** Its picture, as a small data URL. TikTok only gives a small one. */
  photo: string | null;
}

/** A channel read from its address. YouTube's and TikTok's videos can be listed; the rest say so in `note`. */
export interface ChannelLookup {
  publicationLogo?: string;
  publicPostViewsTotal?: number;
  tiktokAccountId?: string;
  previousImportAt?: number;
  counting?: boolean;
  totalPosts?: number;
  verificationRequired?: boolean;
  gridOrder?: string[];
  profileRestricted?: true;
  lifetimeViews?: number;
  postViews?: Record<string, number>;
  audienceCount?: number;
  platform: ShowcasePlatform;
  listed: boolean;
  videos: ListedVideo[];
  /** Numbers worked out from those videos, to keep or change. */
  suggested: ShowcaseStat[];
  /** The audience as the channel states it: `527M subscribers`. */
  audience: string | null;
  profile: ChannelProfile;
  /** A website's own pictures, by their addresses, to choose from; empty for a channel. */
  sitePictures: string[];
  pageReadFailed?: true;
  /** A blog's latest posts, to choose from; empty for anything else. Absent from an older reply. */
  posts?: ListedPost[];
  /** The blog's feed, sent back with a chosen post so its whole text is taken from there. */
  feed?: string | null;
  note: string | null;
}

/** One of a blog's posts, to choose from. */
export interface ListedPost {
  url: string;
  title: string;
  publishedAt: string | null;
  /** Its first words, to tell it apart by. */
  excerpt: string | null;
  /** The address of its picture, drawn through Proovd's own server. */
  cover: string | null;
}

/** A post read whole as plain text. Its cover is still an address, to be shrunk here before it is kept. */
export interface ReadPost {
  url: string;
  title: string;
  site: string | null;
  publishedAt: string | null;
  cover: string | null;
  body: PostBlock[];
  cut: boolean;
}

/** A post on X read from its link, for a community message: its words and who posted it. */
export const readXMessage = (url: string): Promise<{ message: ShowcaseMessage }> =>
  call('/api/admin/affiliate-channel/message', { method: 'POST', body: JSON.stringify({ url }) });

/** One post read whole: from its blog's feed where that carries it, else from its own page. */
export const readPost = (url: string, feed: string | null): Promise<{ post: ReadPost }> =>
  call('/api/admin/affiliate-channel/post', { method: 'POST', body: JSON.stringify({ url, ...(feed ? { feed } : {}) }) });

/**
 * Where one of a website's pictures is drawn from: through Proovd's own server, which passes on only what is a
 * picture. So the page never loads anything from the site itself, and the browser may shrink the ones chosen.
 */
export const sitePictureUrl = (url: string): string => `/api/admin/affiliate-channel/site-picture?url=${enc(url)}`;

/** Fetches an image from a public site through the existing admin image endpoint. */
export async function sitePicture(address: string): Promise<File> {
  const response = await fetch(sitePictureUrl(address), { credentials: 'same-origin' });
  if (!response.ok) throw new Error('That picture could not be read. Choose another.');
  const blob = await response.blob();
  return new File([blob], 'picture.png', { type: blob.type || 'image/png' });
}

export async function lookupChannel(url: string, pasted?: Capture, interactive = false): Promise<ChannelLookup> {
  const found = await withBrowserPosts(url, () => call<ChannelLookup>('/api/admin/affiliate-channel/videos', { method: 'POST', body: JSON.stringify({ url }) }), pasted, interactive);
  if (found.platform !== 'other' || found.profile.photo || !(found.publicationLogo || found.posts?.length)) return found;
  const site = /^https?:\/\//i.test(url) ? url : 'https://' + url;
  const favicon = () => call<{icon: string | null}>('/api/affiliate-channel/site-icon?url=' + enc(site)).then(result => result.icon);
  for (const source of [() => Promise.resolve(found.publicationLogo), favicon]) {
    try {
      const src = await source();
      if (!src?.startsWith('data:image/')) continue;
      const image = new Image();
      image.src = src;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 320;
      const scale = 320 / Math.max(image.naturalWidth, image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx || !w || !h) continue;
      ctx.drawImage(image, (320 - w) / 2, (320 - h) / 2, w, h);
      return { ...found, profile: { ...found.profile, photo: canvas.toDataURL('image/webp', 0.86) } };
    } catch { /* An unreadable logo still leaves the site's favicon and articles available. */ }
  }
  return found;
}

/** Only selected artwork is encoded. Expiring platform URLs never become the saved cover. */
export async function prepareVideoThumbnail(video: ShowcaseVideo & { coverSource?: string | null }): Promise<string | null> {
  const candidates = new Set(thumbnailSources(video));
  if (video.coverSource) candidates.add(video.coverSource);
  for (const src of candidates) {
    try {
      if (src.startsWith('data:image/')) return await photoFromDataUrl(src, showcasePictureDataUrl);
      const file = await sitePicture(src);
      const picture = src.startsWith('https://i.ytimg.com/vi/') ? await youtubeCoverFile(file, isBandedStill(src)) : file;
      return await showcasePictureDataUrl(picture);
    } catch {
      // A platform may offer a second source when its first image is missing or unreadable.
    }
  }
  return null;
}

/** One video by its own address: its plain address, title and still, where its platform gives them. */
export async function resolveVideo(url: string) {
  const result = await call<{ video: ShowcaseVideo; playable: boolean; minimumAge?: number }>('/api/admin/affiliate-channel/video', { method: 'POST', body: JSON.stringify({ url }) });
  return { ...result, video: { ...result.video, thumbnail: await prepareVideoThumbnail(result.video) } };
}

/**
 * A profile picture read from its own address on YouTube, TikTok or Instagram: the large one a platform shows on a
 * creator's page, whose address Admin copied in their browser. It comes back whole, to be cropped and shrunk here.
 */
export const readChannelPicture = (url: string): Promise<{ picture: string }> =>
  call('/api/admin/affiliate-channel/picture', { method: 'POST', body: JSON.stringify({ url }) });

/** Sets what the affiliate has to show, whole: the three lists replace the ones on file. */
export async function setAffiliateShowcase(prospectId: string, showcase: AffiliateShowcase): Promise<{ showcase: AffiliateShowcase }> {
  const path = `/api/admin/creators/${enc(prospectId)}/showcase`;
  const stored = new Map<string, string>();
  // Small originals fit the existing inline record. Larger files go straight to object storage.
  for (const src of new Set([...showcase.pictures, showcase.course?.cover, ...showcase.videos.map(video => video.url)])) {
    const video = src?.startsWith('data:video/mp4;base64,');
    if (!src?.startsWith('data:') || (!video && src.length <= SHOWCASE_LIMITS.picture)) continue;
    const comma = src.indexOf(',');
    const type = src.slice(5, src.indexOf(';'));
    const decoded = atob(src.slice(comma + 1));
    const bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    const upload = await call<{ url: string; requiredHeaders: Record<string, string>; src: string }>(`${path}/${video ? 'videos' : 'images'}`, {
      method: 'POST', body: JSON.stringify({ hash, type, size: bytes.length }),
    });
    const put = await fetch(upload.url, { method: 'PUT', credentials: 'omit', headers: upload.requiredHeaders, body: bytes });
    if (!put.ok) throw new Error(`The ${video ? 'video' : 'original image'} could not be uploaded. Try saving again.`);
    stored.set(src, upload.src);
  }
  const saved = { ...showcase, videos: showcase.videos.map(video => stored.has(video.url) ? { ...video, url: stored.get(video.url)! } : video),
    pictures: showcase.pictures.map(src => stored.get(src) ?? src),
    ...(showcase.course && { course: { ...showcase.course, cover: stored.get(showcase.course.cover) ?? showcase.course.cover } }) };
  return call(path, { method: 'PUT', body: JSON.stringify(saved) });
}

export interface NewAffiliate {
  legalName: string;
  publicHandle: string;
  email: string;
  platform?: string;
  channelReference?: string;
  audienceSize?: string;
  audienceNiche?: string;
  bio?: string;
}

export const createAffiliate = (input: NewAffiliate): Promise<{ prospectId: string }> =>
  call('/api/admin/creators', { method: 'POST', body: JSON.stringify(input) });

export interface DeletedAffiliate {
  deleted: true;
  legalName: string | null;
  email: string | null;
  associationCount: number;
  deletedAccount: boolean;
  deletedRows: number;
}

/**
 * Permanently deletes one affiliate, with everything that hangs off them. The
 * confirmation is their email, or their handle when no email is on file.
 */
export const deleteAffiliate = (
  prospectId: string,
  confirmation: string,
  reason: string,
): Promise<DeletedAffiliate> =>
  call(`/api/admin/creators/${enc(prospectId)}`, {
    method: 'DELETE',
    body: JSON.stringify({ confirmation, reason }),
  });

export interface InvitationLink {
  url: string;
  expiresAt: string | null;
  associationId: string;
}

/** A fresh invitation link to pass on by hand. It replaces any earlier link. */
export const issueInvitationLink = (prospectId: string, reuse = false): Promise<InvitationLink> =>
  call(`/api/admin/creators/${enc(prospectId)}/invitation-link`, {
    method: 'POST',
    body: JSON.stringify(reuse ? { reuse: true } : {}),
  });

export const sendAffiliateEmail = (prospectId: string): Promise<{ simulated: boolean }> =>
  call(`/api/admin/creators/${enc(prospectId)}/send-invitation`, { method: 'POST' });

/* ── Words ────────────────────────────────────────────────────────────────── */

/**
 * The channel an affiliate works on, in words. The stored value is either the
 * tile they confirmed (`youtube`) or the type Proovd recorded for them
 * (`social_creator`), so both registers are read.
 */
export function channelLabel(platform: string | null): string | null {
  if (!platform) return null;
  return (
    CREATOR_CHANNEL_TILES.find((tile) => tile.id === platform)?.label ??
    AFFILIATE_SUBTYPE_DEFINITIONS.find((subtype) => subtype.id === platform)?.label ??
    platform
  );
}

export const decisionLabel = (decision: MatchDecision | null): string =>
  decision === 'accept' ? 'Accepted' : decision === 'pass' ? 'Passed' : 'Not answered yet';

export const MATCH_STATE_LABELS: Record<MatchState, string> = {
  waiting: 'Waiting for answers',
  matched: 'Partnership on',
  passed: 'Passed',
  ended: 'Ended by the affiliate',
};

/**
 * Every affiliate's share of each sale they drive (2026-11-17): always 35%,
 * the "Creators 35%" a Founder is shown on the payment split. Admin no longer
 * types one; both forms that set an affiliate for a Founder send this.
 */
export const AFFILIATE_SHARE_PERCENT = 35;

/** `35` → `35%`, `12.5` → `12.5%`. */
export const percentLabel = (percent: number): string => `${Number(percent.toFixed(1))}%`;

/** A typed percentage, or null where it is not between 0.1 and 50. */
export function percentFrom(raw: string): number | null {
  const value = Number(raw.replace('%', '').trim());
  if (!raw.trim() || !Number.isFinite(value)) return null;
  const rounded = Math.round(value * 10) / 10;
  return rounded >= 0.1 && rounded <= 50 ? rounded : null;
}
