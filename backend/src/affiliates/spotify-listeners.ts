import { metaOf } from './blog.js';

const amount = String.raw`(?<value>(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*(?:thousand|million|billion|[kmb]))?\+?)`;
const cadence = '(?:(?<period>daily|weekly|monthly|annual)\\s+)?';
const lowerBound = '(?:(?<floor>over|more than|at least)\\s+)?';
const start = String.raw`(?:^|[.!?\n]\s*)`;
const end = String.raw`(?=\s*(?:[.!?](?:\s|$)|$))`;
const statement = new RegExp(start + '(?:(?:our|this|the) (?:show|podcast)|we) (?:has|have|reaches|reach) ' +
  lowerBound + amount + '\\s+' + cadence + '(?:Spotify listeners|listeners on Spotify)' + end, 'i');
const label = new RegExp(start + 'Spotify ' + cadence + 'listeners\\s*:\\s*' + lowerBound + amount + end, 'i');

/** A publisher's explicit show-level figure. Episode descriptions, ratings and plays have different meanings. */
export function spotifyListeners(description?: string | null): string | null {
  if (!description) return null;
  const text = description.slice(0, 30_000).replace(/<\/?(?:p|div|br)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;|\u00a0/g, ' ').trim();
  const match = (statement.exec(text) ?? label.exec(text))?.groups;
  if (!match) return null;
  const raw = match['value']!.replace(/\s+/g, '').replace(/thousand/i, 'K').replace(/million/i, 'M').replace(/billion/i, 'B').toUpperCase();
  const number = raw + (match['floor'] && !raw.endsWith('+') ? '+' : '');
  const value = [number, match['period']?.toLowerCase(), 'listeners'].filter(Boolean).join(' ');
  return value.length <= 40 ? value : null;
}

export function spotifyPageListeners(html: string, id: string) {
  const meta = metaOf(html);
  const showId = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?show\/([A-Za-z0-9]{22})\/?(?:[?#].*)?$/i
    .exec(meta.get('og:url') ?? '')?.[1];
  if (showId !== id) return null;
  return spotifyListeners(meta.get('description')) ?? spotifyListeners(meta.get('og:description')?.replace(/^Podcast\s*·[^·]*·\s*/i, ''));
}
