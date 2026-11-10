/**
 * Sample answers for the rest of Backers Feedback: what backers recommend,
 * who they are, why they backed, what they use now, what they're asking, and
 * the table of every backer. Nothing here is measured; the page only renders
 * in pitch-demo builds, like the rest of the homepage.
 */

export interface BackerNote {
  quote: string;
  name: string;
  role: string;
  age: number;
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
const REQUESTS = ['A weekly summary every Sunday', 'Shared budgets with my partner', 'Alerts before bills are due', 'Tag spending by project', 'One view of every account', 'Savings goals that move with me', 'Plain-language security page', 'A dark mode, please'];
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
export function buildBackers(): Backer[] {
  const rest = BACKERS_TOTAL - DESIGN_BACKERS.length;
  const needsLeft = 702 - DESIGN_BACKERS.filter(backer => backer.need === 'Needs it').length;
  const askedLeft = 318 - DESIGN_BACKERS.filter(backer => backer.question).length;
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
      uses: pick(BACKER_CURRENT_TOOLS).label,
      reason: pick(BACKER_REASONS).label,
      request: pick(REQUESTS),
      question: asked ? pick(QUESTIONS) : null,
      comment: random() < 0.6 ? pick(COMMENTS) : null,
    };
  });
  return [...DESIGN_BACKERS, ...generated].map((backer, id) => ({ ...backer, id }));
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
