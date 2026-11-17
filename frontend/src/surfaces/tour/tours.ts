/**
 * The two practice runs: one task each, for the Founder's dashboard and the
 * Creator's. Each is the one thing worth knowing how to do there first, in as
 * few hints as it takes — never a list of what every part of the screen is.
 *
 * A step names where its hint points (selectors on the dashboard's own markup)
 * and the fact that says it is done (`tourNote` calls in the dashboard).
 */

import type { TourPlan } from './tour.js';

const IDEA = '/assets/sticker-idea.webp';
const LIT = '/assets/sticker-solution.webp';

const BACK_TO_REACH = 'Open the menu and choose Reach to carry on.';

/* ── The Founder's demo (2026-11-17): how to get around ───────────────────── */

/*
 * Not a walk past every section. Three things, each done once on the sample
 * dashboard's own controls: how a chart is changed, the menu that goes through
 * a page, and the menu that holds the other pages. With those, every part of
 * the dashboard is theirs to find, and the demo stays out of the way after.
 */
export const FOUNDER_DEMO: TourPlan = {
  id: 'founder-demo',
  kind: 'demo',
  task: 'Three things to try',
  skip: 'Skip to my dashboard',
  after: { line: 'That’s how you get around. Have a look around.', leave: 'Go to my dashboard' },
  words: {
    bar: 'Demo · test environment',
    name: 'Demo',
    offerLead: 'New here?',
    offerLine: 'Take a quick demo on sample data.',
    again: 'Demo',
  },
  steps: [
    {
      id: 'chart',
      hint: 'Switch this chart from Views to Sales.',
      targets: () => ['.home-filter--metric [data-value="sales"]', '[data-filter="metric"]'],
      // On a phone, under it: the open menu's other rows are above Sales.
      side: 'below',
      done: facts => facts['metric'] === 'sales',
      away: () => BACK_TO_REACH,
    },
    {
      id: 'sections',
      hint: 'This menu takes you through the page. Pick a section.',
      // The open menu's rows once it is open; the tab that opens it before that.
      targets: () => ['.home-filter--dock', '[data-filter="dock"]'],
      side: 'above',
      done: facts => typeof facts['section'] === 'string',
      away: () => BACK_TO_REACH,
    },
    {
      id: 'pages',
      hint: 'Your other pages are here. Open one.',
      targets: () => ['.home-menu__list', '.home__toggle'],
      done: facts => typeof facts['page'] === 'string',
      away: () => 'Close what’s open to carry on.',
    },
  ],
};

/* ── The Founder: who is selling for you ──────────────────────────────────── */

/** Where the Founder's practice run lives: their homepage's address, with sample data in it. */
export const founderPracticePath = (campaignId: string) => `/campaigns/${encodeURIComponent(campaignId)}/home/practice`;

export const FOUNDER_TOUR: TourPlan = {
  id: 'founder',
  task: 'Find which creator is selling the most',
  skip: 'Skip to my dashboard',
  intro: {
    art: IDEA,
    title: 'A quick practice run',
    body: 'Your dashboard answers one question better than anything else: who is actually selling for you. Find out in three clicks, on sample numbers. Your own are one click away whenever you like.',
    start: 'Start practice',
  },
  steps: [
    {
      id: 'sales',
      hint: 'Start with what counts. Switch this chart to Sales.',
      targets: () => ['.home-filter--metric [data-value="sales"]', '[data-filter="metric"]'],
      // On a phone, under it: the open menu's other rows are above Sales.
      side: 'below',
      done: facts => facts['metric'] === 'sales',
      away: () => BACK_TO_REACH,
    },
    {
      id: 'by-creator',
      hint: 'Now see who brought those sales in. Choose Creators.',
      targets: () => ['.home-filter--posts [data-value="creators"]', '[data-filter="posts"]'],
      done: facts => facts['view'] === 'creators',
      away: () => BACK_TO_REACH,
    },
    {
      id: 'pick',
      hint: 'Pick a creator to see their share of the sales.',
      // Any of them will do, so the ring goes round them all rather than picking one for the Founder.
      targets: () => ['.home__list--creators'],
      done: facts => facts['picked'] === true,
      away: () => BACK_TO_REACH,
    },
  ],
  outro: {
    art: LIT,
    title: 'That’s the one to know',
    body: 'Sales, by creator, in three clicks. The biggest share is who to keep close, and the same works for posts and channels. Now for your own numbers.',
    leave: 'Go to my dashboard',
  },
};

/* ── The Creator: share the link, hand in a post ──────────────────────────── */

/*
 * Accepting a pitch is not part of it: a Creator has already done that on the
 * way in, in the invite flow, which is not toured. What the homepage adds is
 * Management, where the link and the posts are, so the run is there.
 */

/**
 * The Creator's practice run uses the homepage's own addresses, under this in
 * place of their account. It opens on Management, where its task is.
 */
export const CREATOR_PRACTICE_TOKEN = 'practice';
export const creatorPracticePath = (page: 'pitches' | 'management' = 'management') => `/creator-invitation/${CREATOR_PRACTICE_TOKEN}/home/${page}`;

const BACK_TO_MANAGEMENT = 'Open the menu and choose Management to carry on.';

export const CREATOR_TOUR: TourPlan = {
  id: 'creator',
  task: 'Share your link and hand in your first post',
  skip: 'Skip to my homepage',
  intro: {
    art: IDEA,
    title: 'A quick practice run',
    body: 'Two things earn you money here: sharing your link, and handing in what you post. Try both on a sample campaign. Nothing you press is real.',
    start: 'Start practice',
  },
  steps: [
    {
      id: 'link',
      hint: 'This is your link. Copy it: every sale through it counts as yours.',
      // On Management, the first campaign's; on a campaign's own page, the link pinned beside it.
      targets: () => ['.ci-campaigns .ci-ccard__copy', '.ci-manage__field'],
      // Off everything on the campaign's card: the hint sits under it, between the cards.
      clear: '.ci-ccard',
      done: facts => facts['copied'] === true,
      away: () => BACK_TO_MANAGEMENT,
    },
    {
      id: 'post',
      hint: 'Posted about it? Hand the post in here so it’s counted.',
      // Whatever is next to press: Submit once a link is in, the field while it is open, the button that opens it before that.
      targets: () => ['.ci-ccard__compose[data-ready] .ci-ccard__send', '.ci-ccard__input', '.ci-campaigns .ci-ccard__post'],
      clear: '.ci-ccard',
      done: facts => facts['posted'] === true,
      away: () => BACK_TO_MANAGEMENT,
      assist: { label: 'Use a sample link', value: 'https://www.tiktok.com/@you/video/1' },
    },
  ],
  outro: {
    art: LIT,
    title: 'That’s the whole job',
    body: 'Share your link, hand in each post, and the sales through it are yours. Now for your own campaigns.',
    leave: 'Go to my homepage',
  },
};
