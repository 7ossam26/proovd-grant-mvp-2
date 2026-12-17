/**
 * Sample answers for the rest of Backers Feedback: what backers recommend,
 * who they are, why they backed, what they use now, what they're asking, and
 * the table of every backer. Nothing here is measured; the page only renders
 * in pitch-demo builds, like the rest of the homepage.
 */

import { BACKER_INSIGHTS, type BackerInsight } from './founder-home-data.js';

export interface BackerNote {
  quote: string;
  name: string;
  role: string;
  /** Absent for a real backer: the checkout asks nobody their age. */
  age?: number;
}

/** The first four are the design's; the rest are written in the same voice. */
export const BACKER_NOTES: readonly BackerNote[] = [
  { quote: '“Show me every subscription I’m paying for and warn me before one renews.”', name: 'Jessica Miller', role: 'Nurse', age: 31 },
  { quote: '“Security first. Tell me in plain words where my bank data lives and who can see it.”', name: 'Tyler Johnson', role: 'Software engineer', age: 29 },
  // The design breaks this one by hand.
  { quote: '“A simple monthly budget that\nnudges me before\nI overspend,\nnot after.”', name: 'Madison Brooks', role: 'University student', age: 20 },
  { quote: '“I get paid by five clients. Show me what I actually make each month.”', name: 'Ashley Carter', role: 'Freelance designer', age: 24 },
  { quote: '“Keep business and personal spending apart without a second app.”', name: 'Michael Thompson', role: 'Shop owner', age: 38 },
  { quote: '“Tell me on Sunday what the coming week is going to cost me.”', name: 'Daniel Kim', role: 'Teacher', age: 41 },
  { quote: '“Split the shared bills with my partner without a spreadsheet.”', name: 'Sofia Martinez', role: 'Small business owner', age: 35 },
  { quote: '“Round up what I spend and quietly save the change for me.”', name: 'Ethan Wright', role: 'Student', age: 22 },
];

export interface Share {
  label: string;
  /** Percent of backers. */
  share: number;
}

export const BACKER_OCCUPATIONS: readonly Share[] = [
  { label: 'Software & tech', share: 27 },
  { label: 'Students', share: 18 },
  { label: 'Freelancers & creatives', share: 16 },
  { label: 'Healthcare', share: 12 },
  { label: 'Small business owners', share: 11 },
  { label: 'Teachers', share: 9 },
  { label: 'Other', share: 7 },
];
/** The occupation bars run full at this share, so the biggest nearly fills its track. */
export const OCCUPATION_SCALE = 30;

export const BACKER_AGES: readonly Share[] = [
  { label: '18—24', share: 21 },
  { label: '25—34', share: 38 },
  { label: '35—44', share: 24 },
  { label: '45—54', share: 11 },
  { label: '55+', share: 6 },
];

/** Why backers backed: the most common first, which the screen puts up large. */
export const BACKER_REASONS: readonly Share[] = [
  { label: 'Stop chasing payments myself', share: 31 },
  { label: 'See all my money in one place', share: 24 },
  { label: 'Catch subscriptions before they renew', share: 17 },
  { label: 'Budget without spreadsheets', share: 14 },
  { label: 'Save for something real', share: 9 },
  { label: 'Something else', share: 5 },
];

export const BACKER_CURRENT_TOOLS: readonly Share[] = [
  { label: 'Spreadsheets', share: 38 },
  { label: 'My bank’s app', share: 22 },
  { label: 'Notes and reminders', share: 15 },
  { label: 'Another budgeting app', share: 12 },
  { label: 'Pen and paper', share: 8 },
  { label: 'Nothing yet', share: 5 },
];

export const BACKERS_TOTAL = 1_284;

export interface BackerQuestion {
  id: string;
  question: string;
  /** Already answered, in the Founder's own FAQ: the card opens on it. */
  answer?: string;
  /** A real backer's own words, without the card's quote marks: what goes into the FAQ (2026-11-29). */
  text?: string;
}
export const BACKER_QUESTIONS: readonly BackerQuestion[] = [
  { id: 'credit-unions', question: '“Will this include bank sync for credit unions, not just banks?”' },
  { id: 'bank-login', question: '“Is my bank login ever stored on your servers?”' },
  { id: 'student-discount', question: '“Will there be a student discount?”' },
  { id: 'invoices', question: '“Can I send invoices from the app?”' },
  { id: 'export', question: '“Can I export everything to a spreadsheet?”' },
];

export type BackerNeed = 'Needs it' | 'Nice to have' | 'Show support';
export interface Backer {
  id: number;
  name: string;
  email: string;
  profession: string;
  age: number;
  need: BackerNeed;
  uses: string;
  reason: string;
  request: string;
  question: string | null;
  comment: string | null;
}

/** The design's first five rows, word for word. */
const DESIGN_BACKERS: readonly Omit<Backer, 'id'>[] = [
  { name: 'Jessica Miller', email: 'jessica.miller@example.com', profession: 'Nurse', age: 31, need: 'Needs it', uses: 'Notes and reminders', reason: 'Catch subscriptions before they renew', request: 'Warn me before a subscription renews', question: '“Will this include bank sync for credit unions?”', comment: 'Finally, something built for shift workers.' },
  { name: 'Tyler Johnson', email: 'tyler.j@example.com', profession: 'Software engineer', age: 29, need: 'Needs it', uses: 'Spreadsheets', reason: 'See all my money in one place', request: 'Plain words on where my bank data lives', question: '“Is my bank login ever stored on your servers?”', comment: 'Happy to beta test.' },
  { name: 'Madison Brooks', email: 'maddie.brooks@example.com', profession: 'Student', age: 20, need: 'Nice to have', uses: 'My bank’s app', reason: 'Budget without spreadsheets', request: 'Nudge me before I overspend', question: '“Will there be a student discount?”', comment: null },
  { name: 'Ashley Carter', email: 'ashley.carter@example.com', profession: 'Freelance designer', age: 24, need: 'Needs it', uses: 'Spreadsheets', reason: 'Stop chasing payments myself', request: 'Monthly earnings across all my clients', question: '“Can I send invoices from the app?”', comment: 'Make it look as good as the video.' },
  { name: 'Michael Thompson', email: 'mike.thompson@example.com', profession: 'Shop owner', age: 38, need: 'Needs it', uses: 'Another budgeting app', reason: 'Stop chasing payments myself', request: 'Keep business and personal spending apart', question: '“Can I export everything to a spreadsheet?”', comment: 'Switching apps if this ships on time.' },
];

const FIRST = ['Olivia', 'Liam', 'Emma', 'Noah', 'Ava', 'Elijah', 'Sophia', 'Lucas', 'Mia', 'Mason', 'Isabella', 'Logan', 'Amelia', 'James', 'Harper', 'Aiden', 'Evelyn', 'Owen', 'Abigail', 'Caleb', 'Chloe', 'Ryan', 'Grace', 'Nathan', 'Zoe', 'Leo', 'Nora', 'Isaac', 'Layla', 'Hudson'];
const LAST = ['Smith', 'Garcia', 'Lee', 'Patel', 'Nguyen', 'Brown', 'Davis', 'Wilson', 'Clark', 'Lewis', 'Walker', 'Hall', 'Young', 'King', 'Scott', 'Green', 'Baker', 'Adams', 'Nelson', 'Hill', 'Rivera', 'Campbell', 'Mitchell', 'Roberts', 'Turner', 'Phillips', 'Evans', 'Parker', 'Collins', 'Stewart'];
const PROFESSIONS = ['Software engineer', 'Student', 'Designer', 'Nurse', 'Teacher', 'Shop owner', 'Product manager', 'Accountant', 'Photographer', 'Data analyst', 'Barista', 'Writer'];
const REQUESTS = ['A weekly summary every Sunday', 'Shared budgets with my partner', 'Alerts before bills are due', 'Tag spending by project', 'One view of every account', 'Savings targets that move with me', 'Plain-language security page', 'A dark mode, please'];
const QUESTIONS = ['“Does it work with my credit union?”', '“Can I share a budget with my partner?”', '“Is there a web version?”', '“How often does it sync?”', '“Will it support multiple currencies?”', '“Can I import my old spreadsheet?”'];
const COMMENTS = ['Love the idea.', 'Take my money.', 'Keep it simple, please.', 'Been waiting for this.', 'Tell me when the beta opens.'];

/** Small and repeatable: the same backers every time the page loads. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Every backer, the design's five first. The rest are generated so the tabs'
 * counts come out as the design shows them: 702 need it, 318 asked a question.
 * Each of those is picked by stepping through the rest at a stride that visits
 * every one exactly once (1,279 is prime), so the counts are exact.
 */
export function buildBackers(content: FeedbackContent = DATA_LINK_FEEDBACK): Backer[] {
  const { first, requests, questions, comments } = content.table;
  const rest = BACKERS_TOTAL - first.length;
  const needsLeft = 702 - first.filter(backer => backer.need === 'Needs it').length;
  const askedLeft = 318 - first.filter(backer => backer.question).length;
  const random = seeded(1284);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const generated = Array.from({ length: rest }, (_, index): Omit<Backer, 'id'> => {
    const first = FIRST[index % FIRST.length]!;
    const last = LAST[Math.floor(index / FIRST.length) % LAST.length]!;
    const needs = (index * 7_919) % rest < needsLeft;
    const asked = (index * 104_729) % rest < askedLeft;
    return {
      name: `${first} ${last}`,
      email: `${first}.${last}${index > 899 ? index : ''}@example.com`.toLowerCase(),
      profession: pick(PROFESSIONS),
      age: 18 + Math.floor(random() * 44),
      need: needs ? 'Needs it' : random() < 0.7 ? 'Nice to have' : 'Show support',
      uses: pick(content.tools).label,
      reason: pick(content.reasons).label,
      request: pick(requests),
      question: asked ? pick(questions) : null,
      comment: random() < 0.6 ? pick(comments) : null,
    };
  });
  return [...first, ...generated].map((backer, id) => ({ ...backer, id }));
}

/* ── What the page says, as one thing that can be swapped ─────────────────── */

/**
 * Everything on Backers Feedback that is somebody's answer. Who the backers
 * are (their occupations and ages) and how many feel what are the same
 * whatever is being sold, and stay the page's own.
 */
export interface FeedbackContent {
  notes: readonly BackerNote[];
  reasons: readonly Share[];
  tools: readonly Share[];
  questions: readonly BackerQuestion[];
  /** The three things most of them said, under the Sentiment Overview. */
  insights: readonly BackerInsight[];
  /** The table: its first rows written out, and what the rest are drawn from. */
  table: {
    first: readonly Omit<Backer, 'id'>[];
    requests: readonly string[];
    questions: readonly string[];
    comments: readonly string[];
  };
}

/** The page's own example: Data link's backers, on a budgeting app. */
export const DATA_LINK_FEEDBACK: FeedbackContent = {
  notes: BACKER_NOTES,
  reasons: BACKER_REASONS,
  tools: BACKER_CURRENT_TOOLS,
  questions: BACKER_QUESTIONS,
  insights: BACKER_INSIGHTS,
  table: { first: DESIGN_BACKERS, requests: REQUESTS, questions: QUESTIONS, comments: COMMENTS },
};

/** What Proovd knows of a Founder that an example of their backers' answers can be made out of. */
export interface FeedbackKnown {
  /** Their affiliates' handles: who a backer came through. */
  creators?: readonly string[];
  /** Their own FAQ: what backers do ask, with the answer they have already given. */
  faqs?: readonly { question: string; answer: string }[];
}

/** How many of their own FAQ questions stand among the questions asked, answered; the rest are still open. */
const OWN_QUESTIONS = 2;
/** An answer is a card's few lines: the long ones are cut where a word ends. */
const ANSWER_FITS = 150;
const fitted = (text: string) => {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= ANSWER_FITS) return clean;
  const cut = clean.slice(0, ANSWER_FITS);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), ANSWER_FITS - 30)).replace(/[.,;:!?\s]+$/, '')}…`;
};
const quoted = (text: string) => `“${text.replace(/^[“"']+|[”"']+$/g, '').trim()}”`;

/**
 * An example of backers' answers that is true of any product Proovd takes
 * (2026-11-18). The page's own example is about a budgeting app, which in a
 * Founder's demo of their own campaign reads as somebody else's: what people
 * say here names no kind of software.
 *
 * Two things the user set, the same day:
 *  · it is all software, sold by subscription ("no shipping we're doing saas
 *    products only"): nothing here is shipped, ordered or made to last;
 *  · it is about the product ("talk about the product not ask questions about
 *    stuff that isn't the product"): the page is there to nudge a Founder
 *    towards a better idea, so every answer is something they could build,
 *    change or take out. What it should do, what it must work with, what
 *    would get in the way. Nothing about launch dates, prices or refunds.
 *
 * Where Proovd knows something of the Founder it is used, and nothing about
 * their product is made up: their affiliates are who a backer came through,
 * and their own FAQ is what backers ask.
 */
export function anyProductFeedback({ creators = [], faqs = [] }: FeedbackKnown = {}): FeedbackContent {
  const via = (index: number) => (creators.length > 0 ? ` · via ${creators[index % creators.length]}` : '');
  // What backers expect of it: each one a thing the product could do.
  const notes: BackerNote[] = [
    { quote: '“Let me bring in what I already have, so I’m not starting from nothing.”', name: 'Jessica Miller', role: 'Nurse', age: 31 },
    { quote: '“Make it work with the tools I already use every day.”', name: 'Tyler Johnson', role: 'Software engineer', age: 29 },
    { quote: '“Put the one thing I came for on the first screen.”', name: 'Madison Brooks', role: 'University student', age: 20 },
    { quote: '“Do the daily job in two clicks, not ten.”', name: 'Ashley Carter', role: 'Freelance designer', age: 24 },
    { quote: '“Let my team use it with me, not after me.”', name: 'Michael Thompson', role: 'Shop owner', age: 38 },
    { quote: '“Tell me what changed while I was away.”', name: 'Daniel Kim', role: 'Teacher', age: 41 },
    { quote: '“Let me undo a mistake without writing to support.”', name: 'Sofia Martinez', role: 'Small business owner', age: 35 },
    { quote: '“Work on my phone the way it does on my laptop.”', name: 'Ethan Wright', role: 'Student', age: 22 },
  ].map((note, index) => ({ ...note, role: `${note.role}${via(index)}` }));

  // Why they backed: what the product does for them.
  const reasons: Share[] = [
    { label: 'It does a job I do by hand today', share: 31 },
    { label: 'It would save me hours every week', share: 24 },
    { label: 'It puts everything in one place', share: 17 },
    { label: 'It is simpler than what I use now', share: 14 },
    // The one reason that is theirs alone: somebody they are working with showed it.
    { label: creators.length > 0 ? `${creators[0]} showed it working` : 'I saw it working in a video', share: 9 },
    { label: 'Something else', share: 5 },
  ];
  // What it has to be better than.
  const tools: Share[] = [
    { label: 'A workaround I made myself', share: 38 },
    { label: 'A competitor’s app', share: 22 },
    { label: 'A free tool that half works', share: 15 },
    { label: 'Two or three tools together', share: 12 },
    { label: 'Asking someone else to do it', share: 8 },
    { label: 'Nothing yet', share: 5 },
  ];

  // What they ask of it, still unanswered.
  const open: BackerQuestion[] = [
    { id: 'import', question: '“Can I bring in the data I already have?”' },
    { id: 'tools', question: '“Does it work with the tools I already use?”' },
    { id: 'team', question: '“Can my whole team use it together?”' },
    { id: 'phone', question: '“Does it work on my phone?”' },
    { id: 'export', question: '“Can I get my data back out?”' },
  ];
  const own: BackerQuestion[] = faqs
    .filter(faq => faq.question.trim() && faq.answer.trim())
    .slice(0, OWN_QUESTIONS)
    .map((faq, index) => ({ id: `own-${index}`, question: quoted(faq.question), answer: fitted(faq.answer) }));
  const questions = [...own, ...open].slice(0, open.length);

  const first: Omit<Backer, 'id'>[] = [
    { name: 'Jessica Miller', email: 'jessica.miller@example.com', profession: 'Nurse', age: 31, need: 'Needs it', uses: tools[0]!.label, reason: reasons[0]!.label, request: 'Import from what I use now', question: open[0]!.question, comment: 'Finally. Been waiting for this.' },
    { name: 'Tyler Johnson', email: 'tyler.j@example.com', profession: 'Software engineer', age: 29, need: 'Needs it', uses: tools[1]!.label, reason: reasons[1]!.label, request: 'Work with the tools I already use', question: open[1]!.question, comment: 'Happy to try it early.' },
    { name: 'Madison Brooks', email: 'maddie.brooks@example.com', profession: 'Student', age: 20, need: 'Nice to have', uses: tools[2]!.label, reason: reasons[3]!.label, request: 'A phone version that does it all', question: open[3]!.question, comment: null },
    { name: 'Ashley Carter', email: 'ashley.carter@example.com', profession: 'Freelance designer', age: 24, need: 'Needs it', uses: tools[0]!.label, reason: reasons[0]!.label, request: 'Fewer steps for the daily job', question: open[2]!.question, comment: 'Make it as simple as the demo looks.' },
    { name: 'Michael Thompson', email: 'mike.thompson@example.com', profession: 'Shop owner', age: 38, need: 'Needs it', uses: tools[1]!.label, reason: reasons[2]!.label, request: 'A way to share it with my team', question: open[4]!.question, comment: 'Switching the day it’s out.' },
  ];

  return {
    notes,
    reasons,
    tools,
    questions,
    insights: [
      { label: 'Top reason to back', answer: `“${reasons[0]!.label}”`, share: reasons[0]!.share },
      { label: 'Most backers currently use', answer: 'A workaround, not a product', share: tools[0]!.share + tools[2]!.share + tools[3]!.share },
      // The biggest of the ages the page charts, so the two say the same.
      { label: 'Who’s buying', answer: 'People aged 25-34', share: 38 },
    ],
    table: {
      first,
      // What they want it to do: each a thing that could be built.
      requests: ['Import from what I use now', 'Work with the tools I already use', 'A way to share it with my team', 'Fewer steps for the daily job', 'A phone version that does it all', 'An undo for mistakes', 'A summary of what changed', 'Templates to start from', 'A way to export what I put in', 'Shortcuts for what I repeat', 'Alerts when something needs me'],
      questions: [...open.map(entry => entry.question), '“Can I set it up in an afternoon?”', '“Can I change how it looks for my team?”', '“Can it do the boring part by itself?”', '“Does it keep working without a connection?”'],
      comments: ['Love the idea.', 'This would save my week.', 'Keep it simple, please.', 'Been waiting for this.', 'The demo sold me.'],
    },
  };
}

export type BackerTab = 'all' | 'needs' | 'asked';
export const BACKER_TABS: readonly { id: BackerTab; label: string; keep: (backer: Backer) => boolean }[] = [
  { id: 'all', label: 'All', keep: () => true },
  { id: 'needs', label: 'Needs it', keep: backer => backer.need === 'Needs it' },
  { id: 'asked', label: 'Asked a question', keep: backer => backer.question !== null },
];

/** The backers a tab and a search leave showing. The search reads every column. */
export function filterBackers(backers: readonly Backer[], tab: BackerTab, search: string): Backer[] {
  const keep = BACKER_TABS.find(entry => entry.id === tab)?.keep ?? (() => true);
  const wanted = search.trim().toLowerCase();
  return backers.filter(backer => keep(backer) && (!wanted || [backer.name, backer.email, backer.profession, String(backer.age), backer.need, backer.uses, backer.reason, backer.request, backer.question ?? '', backer.comment ?? ''].join(' ').toLowerCase().includes(wanted)));
}

const csvCell = (value: string | number | null) => {
  const text = value === null ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The backers as a CSV file, one row each, with the table's columns. */
export function backersCsv(backers: readonly Backer[]): string {
  const head = ['Backer', 'Email', 'Profession', 'Age', 'Needs it?', 'Currently uses', 'Reason to back', 'Request', 'Question', 'Comment'];
  const rows = backers.map(backer => [backer.name, backer.email, backer.profession, backer.age, backer.need, backer.uses, backer.reason, backer.request, backer.question, backer.comment].map(csvCell).join(','));
  return [head.join(','), ...rows].join('\n');
}

/** "JM" for Jessica Miller. */
export const initials = (name: string) => name.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase();
