import { Fragment, type ReactNode } from 'react';

/**
 * The creator library: Proovd's own guides, the same for every campaign, as
 * books like the founder flow's support books. Each opens in the founder
 * flow's reader, its words on two pages, and downloads as a CSV. A campaign's
 * own scripts and hooks stay on that campaign's page.
 *
 * A guide's words are data, so its pages and its CSV say the same thing. A
 * blank for the Creator's own words is written in square brackets,
 * `[the product]`: drawn as a blank on the page, kept as written in the CSV.
 *
 * Everything said here about paying keeps to how payments work: the card is
 * saved, not charged today; it's charged under the one rule the campaign shows
 * first; an idea campaign that misses its goal charges no one; backers cancel
 * free until the close date; the founder is the seller.
 */
export interface GuideSticker { src: string; left: string; bottom: string; width: string; turn: string }

export interface CreatorGuide {
  id: string;
  title: string;
  color: string;
  /**
   * The stickers at the foot of the cover, drawn in the cover's colour, and where each sits on it (one on most; the
   * emails' two). Since 2026-12-03 the owner's black stickers, placed as on their picture of the shelf.
   */
  stickers: readonly GuideSticker[];
  /** Each page's words, in reading order. */
  left: readonly GuideBlock[];
  right: readonly GuideBlock[];
}

/** One thing on a page: a paragraph, a small heading, the shape of a caption, a tip, a list, or an email to send. */
export type GuideBlock =
  | { kind: 'text' | 'heading' | 'formula' | 'tip'; text: string }
  | { kind: 'list'; look: 'steps' | 'bullets' | 'lines' | 'lengths' | 'checks'; items: readonly GuideItem[] }
  | { kind: 'template'; subject: string; lines: readonly string[] };
export interface GuideItem { name?: string; text: string }

const text = (words: string): GuideBlock => ({ kind: 'text', text: words });
const heading = (words: string): GuideBlock => ({ kind: 'heading', text: words });
const formula = (words: string): GuideBlock => ({ kind: 'formula', text: words });
const tip = (words: string): GuideBlock => ({ kind: 'tip', text: words });
/** A list: each item its words, or its name and its words. */
const list = (look: 'steps' | 'bullets' | 'lines' | 'lengths' | 'checks', ...items: readonly (string | readonly [string, string])[]): GuideBlock =>
  ({ kind: 'list', look, items: items.map(item => (typeof item === 'string' ? { text: item } : { name: item[0], text: item[1] })) });

export const CREATOR_GUIDES: readonly CreatorGuide[] = [
  {
    id: 'hooks',
    title: 'Hooks that stop the scroll',
    color: '#fc2415',
    stickers: [{ src: '/assets/guide-hook.webp', left: '31%', bottom: '-17%', width: '92%', turn: '0deg' }],
    left: [
      text('You get about three seconds before a thumb moves on. Spend them on your viewer: their problem, in their words.'),
      heading('Three rules'),
      list('steps',
        ['Say it and show it', 'The first line and the first shot land together.'],
        ['One idea', 'If the hook needs a second sentence, it isn’t one yet.'],
        ['Sound like you', 'Say it the way you’d tell a friend, then cut every word you can.']),
    ],
    right: [
      heading('Five that work'),
      list('lines',
        ['The confession', '“I didn’t think I needed [this] until [that happened].”'],
        ['Before and after', '“This used to take me [an hour]. Now it takes [a minute].”'],
        ['The callout', '“If you [stream on Twitch], stop scrolling.”'],
        ['The number', '“[12 videos] from [one stream]. Here’s how.”'],
        ['The first look', '“You’re seeing this before almost anyone.”']),
      tip('Try two. Post the same video with different first lines, and keep the one people watch past three seconds.'),
    ],
  },
  {
    id: 'scripts',
    title: 'Scripts that sell',
    color: '#143feb',
    stickers: [{ src: '/assets/guide-script.webp', left: '-5%', bottom: '-12%', width: '70%', turn: '16deg' }],
    left: [
      text('Every script that sells has the same four beats. The length changes; the order doesn’t.'),
      list('steps',
        ['Hook', 'Their problem, in the first three seconds.'],
        ['Show', 'The product on screen, doing its thing.'],
        ['Explain', '“It’s a pre-order on Proovd. Your card’s saved, not charged today.”'],
        ['Ask', 'Where your link is, and when it closes.']),
    ],
    right: [
      heading('At three lengths'),
      list('lengths',
        ['15 seconds', 'Hook, one shot of it working, your link.'],
        ['30 seconds', 'Hook, show it, the pre-order line, your link.'],
        ['60 to 90 seconds', 'Hook, your own run-in with the problem, show it, who’s building it and why, the pre-order line, then your link, said twice.']),
      tip('Read it out loud once, then put it away. Viewers can hear a script. Each campaign’s own scripts are on its page in Management.'),
    ],
  },
  {
    id: 'emails',
    title: 'Emails that get opened',
    color: '#8915fe',
    stickers: [
      { src: '/assets/guide-mail.webp', left: '5%', bottom: '0%', width: '49%', turn: '24deg' },
      { src: '/assets/guide-mail.webp', left: '55%', bottom: '13%', width: '48%', turn: '-8deg' },
    ],
    left: [
      text('Your list already trusts you. Write a note to one person, not an ad.'),
      heading('Subject lines'),
      list('bullets',
        ['Short', 'Under six words.'],
        ['About them', '“For anyone who [edits their own clips]”'],
        ['Honest about time', '“Closes [Friday]”']),
      text('Send one when you first post about it, and one a day or two before it closes.'),
    ],
    right: [
      heading('A note that works'),
      {
        kind: 'template',
        subject: 'Found something for you',
        lines: [
          'Hi [first name],',
          'I’m partnered with [the founder] on [the product], and I wanted you to see it early. It [does the thing], so you don’t have to [put up with the problem].',
          'It’s a pre-order on Proovd. Your card is saved, not charged today, and you can cancel free until [the close date].',
          '[Your link]',
          '[Your name]',
        ],
      },
    ],
  },
  {
    id: 'copy',
    title: 'Captions and copy',
    color: '#fd175b',
    stickers: [{ src: '/assets/guide-typewriter.webp', left: '12%', bottom: '-21%', width: '98%', turn: '0deg' }],
    left: [
      text('A caption has three jobs: repeat the hook, say what it is, and point at your link.'),
      heading('The shape'),
      formula('Hook line. What it is, in under ten words. Where your link is. When it closes.'),
      heading('Say you’re partnered'),
      text('Put “#ad” or “I’m partnered with [the founder]” where people will see it. Most platforms and countries ask for it, and viewers trust you more for it.'),
    ],
    right: [
      heading('Fill these in'),
      list('lines',
        ['Caption', '“[An hour] of editing, gone. [The product] is taking pre-orders on Proovd until [the date]. Link in bio. #ad”'],
        ['Pinned comment', '“Link’s in my bio. Your card’s saved, not charged today, and you can cancel free before it closes.”'],
        ['Bio', '“Partnered with [the product] on Proovd ↓ [your link]”'],
        ['Story', '“Closes in [3 days]. Tap to see it.”']),
    ],
  },
  {
    id: 'convert',
    title: 'Frame it so it sells',
    color: '#05d786',
    stickers: [{ src: '/assets/guide-heart-eyes.webp', left: '-4%', bottom: '-10%', width: '74%', turn: '0deg' }],
    left: [
      text('People back people. Frame every campaign as someone building something, and your viewers getting in first.'),
      list('bullets',
        ['Lead with the founder', 'A face and a reason beat a list of features.'],
        ['Say who it’s for', 'Out loud, so the right viewers lean in.'],
        ['Use the close date', 'A real deadline is the most honest push there is. Say it every time.'],
        ['Answer the money question first', 'Saved card, not charged today, cancel free until it closes.']),
    ],
    right: [
      heading('Before you post'),
      list('checks',
        'The problem is in the first three seconds',
        'The product is on screen, working',
        'You said it’s a pre-order, not charged today',
        'You said when it closes',
        'Your link is in your bio, caption or pinned comment',
        'You said you’re partnered'),
    ],
  },
  {
    // A brighter orange (owner, 2026-12-03), as bright as the other covers.
    id: 'editing', title: 'Edit your first cut', color: '#ff7a1a',
    stickers: [{ src: '/assets/guide-clapper.webp', left: '-1%', bottom: '1%', width: '112%', turn: '2deg' }],
    left: [
      heading('Build the sequence'),
      list('steps', ['Open on the result', 'Start on the finished clip or the clearest product shot. Say what viewers are looking at.'],
        ['Show one action', 'Cut to a close-up while you explain the step. Hold it long enough to see what changes.'],
        ['Use the founder’s words', 'If you have an interview, choose one short answer. Keep the meaning and match the cut to a relevant shot.']),
    ],
    right: [
      heading('Watch it twice'),
      list('checks', 'Listen with headphones. Lower music until every word is clear and trim long pauses.',
        'Watch once on mute. Fix caption spelling, use short lines and keep them clear of the platform controls.',
        'End on the product and tell people where to find your campaign link. Leave the last frame up long enough to read.'),
    ],
  },
];

/* ── On the page ────────────────────────────────────────────────────────── */

/** A blank for the Creator to fill in with their own words. */
export function Blank({ children }: { children: ReactNode }) {
  return <mark className="ci-fill">{children}</mark>;
}

/** Words with their blanks, `[like this]`, drawn as blanks. */
export function Filled({ text: words }: { text: string }) {
  return <>{words.split(/(\[[^\]]+\])/).map((part, index) => (/^\[.+\]$/.test(part) ? <Blank key={index}>{part.slice(1, -1)}</Blank> : part))}</>;
}

/** A page of a guide, drawn from its words. */
export function GuideWords({ blocks }: { blocks: readonly GuideBlock[] }) {
  return <>{blocks.map((block, index) => <Fragment key={index}>{drawn(block)}</Fragment>)}</>;
}

function drawn(block: GuideBlock): ReactNode {
  switch (block.kind) {
    case 'text': return <p><Filled text={block.text} /></p>;
    case 'heading': return <h3>{block.text}</h3>;
    case 'formula': return <p className="ci-guide__formula"><Filled text={block.text} /></p>;
    case 'tip': return <p className="ci-guide__tip"><Filled text={block.text} /></p>;
    case 'template': return <div className="ci-guide__template">
      <p><b>Subject:</b> <Filled text={block.subject} /></p>
      {block.lines.map((line, index) => <p key={index}><Filled text={line} /></p>)}
    </div>;
    case 'list': {
      const named = (item: GuideItem) => <>{item.name && <><b>{item.name}.</b>{' '}</>}<Filled text={item.text} /></>;
      switch (block.look) {
        case 'steps': return <ol>{block.items.map((item, index) => <li key={index}>{named(item)}</li>)}</ol>;
        case 'bullets': return <ul>{block.items.map((item, index) => <li key={index}>{named(item)}</li>)}</ul>;
        case 'lines': return <ul className="ci-guide__lines">{block.items.map((item, index) => <li key={index}><span>{item.name}</span><Filled text={item.text} /></li>)}</ul>;
        case 'lengths': return <dl className="ci-guide__lengths">{block.items.map((item, index) => <Fragment key={index}><dt>{item.name}</dt><dd><Filled text={item.text} /></dd></Fragment>)}</dl>;
        case 'checks': return <ul className="ci-guide__checks">{block.items.map((item, index) => <li key={index}><Filled text={item.text} /></li>)}</ul>;
      }
    }
  }
}

/* ── As a spreadsheet ───────────────────────────────────────────────────── */

/** The CSV's columns: which guide, the part of it, the line's name where it has one, and its words, blanks in [square brackets]. */
export const GUIDE_COLUMNS = ['Guide', 'Section', 'Name', 'Text'] as const;

/**
 * A guide as rows, in reading order: a row for each paragraph, list item and
 * tip, under the heading it follows (the overview, before the first). The
 * email template is one cell, its paragraphs on lines of their own.
 */
export function guideRows(guide: CreatorGuide): string[][] {
  const rows: string[][] = [];
  let section = 'Overview';
  for (const block of [...guide.left, ...guide.right]) {
    if (block.kind === 'heading') section = block.text;
    else if (block.kind === 'list') block.items.forEach(item => rows.push([guide.title, section, item.name ?? '', item.text]));
    else if (block.kind === 'template') rows.push([guide.title, section, 'Email', [`Subject: ${block.subject}`, ...block.lines].join('\n\n')]);
    else rows.push([guide.title, section, block.kind === 'tip' ? 'Tip' : '', block.text]);
  }
  return rows;
}

/** Guides as one CSV (RFC 4180): the header row, then each guide's rows; CRLF between rows, and a field quoted when it holds a comma, a quote or a line break. */
export function guidesCsv(guides: readonly CreatorGuide[]): string {
  return [[...GUIDE_COLUMNS], ...guides.flatMap(guideRows)].map(row => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

const csvField = (value: string) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
