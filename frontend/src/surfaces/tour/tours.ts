/**
 * The two practice runs: one task each, for the Founder's dashboard and the
 * Creator's. Each is the one thing worth knowing how to do there first, in as
 * few hints as it takes — never a list of what every part of the screen is.
 *
 * A step names where its hint points (selectors on the dashboard's own markup)
 * and the fact that says it is done (`tourNote` calls in the dashboard).
 */

import type { TourFacts, TourPlan } from './tour.js';

// The practice run's opening card: the laptop sticker, as on the phone's desktop popups (owner, 2026-12-03).
const START = '/assets/laptop-sticker.webp';
const LIT = '/assets/sticker-solution-burst.webp';

const BACK_TO_REACH = 'Open the menu and choose Reach to carry on.';

/* ── The Founder's preview (2026-11-18): their campaign, two weeks in ─────── */

/*
 * Not a tutorial about menus. The demo is the Founder's own campaign as it
 * could look two weeks in: their shop's name, their picture, their creators
 * (FounderHome puts those in), on example numbers. It opens on a
 * moment of its own (FounderPreviewMoment), and then asks for the one
 * thing a Founder wants to know, who is selling for them, in two presses;
 * then shows them the two ways round (the user's asks, 2026-11-18): the tab that
 * takes them through this page, and the side menu the other pages are in, by
 * having them open Money Raised. After that the page is theirs to look round,
 * and nothing more is asked or said.
 */

/** How many creators the list has picked, as the dashboard notes it. */
const creatorsPicked = (facts: TourFacts): number => (typeof facts['creatorsPicked'] === 'number' ? facts['creatorsPicked'] : 0);
const BACK_TO_CREATORS = (facts: TourFacts) => (facts['view'] !== undefined && facts['view'] !== 'creators' ? 'Switch the list back to Creators to carry on.' : BACK_TO_REACH);

/**
 * The preview's run. `own` says the list holds the Founder's own creators, so its words can call them theirs.
 * `feedbackNote` is what Backers Feedback has to say of itself in a demo, which the finished bar says for it.
 */
export function founderPreview({ own = false, feedbackNote }: { own?: boolean; feedbackNote?: { title: string; line: string } } = {}): TourPlan {
  return {
    id: 'founder-demo',
    kind: 'demo',
    task: 'See who’s selling for you',
    // The homepage notes this as its entrance lands (FounderHome); the first hint comes then.
    waitFor: 'landed',
    skip: 'Skip to my dashboard',
    // Done with the asking: the page is theirs, and the way to their own stays in the bar.
    // The words are the user's own (2026-11-18): the page runs on a long way, and the best of it is further down.
    after: {
      title: 'Now look around.',
      line: 'Make sure you scroll until the end!',
      leave: 'Go to my dashboard',
      // On Backers Feedback it says what that page is not (the user, 2026-11-19: over the table it was "basically
      // hidden", so it goes in the top of the page, which on a wide window is this bar).
      here: facts => (feedbackNote && facts['page'] === 'feedback' ? feedbackNote : undefined),
    },
    words: {
      // Short enough to stay on one line on a phone, and always there: none of this is real.
      bar: 'Example numbers',
      name: 'Demo',
      offerLead: 'New here?',
      offerLine: 'See your campaign two weeks in, on example numbers.',
      again: 'Demo',
    },
    steps: [
      {
        id: 'who',
        hint: own ? 'These are your creators. Pick one to see what they’ve sold.' : 'Pick a creator to see what they’ve sold.',
        // The first two, ringed together and pointed at as one. The hint sits off the whole list,
        // an arrow's length away, so it never covers one.
        targets: () => ['.home__list--creators .home-creator'],
        together: 2,
        clear: '.home__posts',
        clearGap: 'arrow',
        done: facts => creatorsPicked(facts) >= 1,
        // The chart comes in with the first pick (it waits until then, 2026-12-01) and splits by the one picked
        // before the next is asked for.
        linger: 1900,
        away: BACK_TO_CREATORS,
      },
      {
        id: 'compare',
        hint: 'Now add another to compare them.',
        // The next one not yet picked, whichever it is (the user, 2026-11-18: "don't change the affiliate"). It can sit
        // behind one that is picked, so the hint comes level with it and its arrow runs straight to it, through
        // what is between, rather than looping over the top.
        targets: () => ['.home__list--creators .home-creator[aria-pressed="false"]'],
        level: true,
        through: true,
        clear: '.home__posts',
        clearGap: 'arrow',
        done: facts => creatorsPicked(facts) >= 2,
        // Time to compare them on the chart before the next thing is asked.
        linger: 1500,
        away: BACK_TO_CREATORS,
      },
      {
        id: 'views',
        // After the two creators, the list's other ways (2026-12-01, the owner: "add a step after selecting the two
        // creators to choose one of these"): the menu above the list, then Active posts or Channel in it.
        task: 'See your posts or channels',
        hint: facts => (facts['postsMenuOpen'] === true ? 'Choose Active posts or Channel.' : 'Open this to see your posts or your channels.'),
        targets: facts => (facts['postsMenuOpen'] === true ? ['.home-filter--posts [data-value="posts"]'] : ['.home__posts-menu']),
        // Straight across to it from the hint's side, not arched over the chart's tabs (2026-12-01, the owner: "make
        // the arrow go to the thing directly and not have this weird arc").
        through: true,
        done: facts => typeof facts['view'] === 'string' && facts['view'] !== 'creators',
        linger: 1500,
        away: () => BACK_TO_REACH,
      },
      {
        id: 'chart',
        // After Active posts, the chart's own two menus (2026-12-01, the owner: "after switching to active posts I want a
        // tip on these make the user switch them to views today"): Sales to Views, then This week to Today, each menu
        // and then its row.
        task: 'Change what the chart shows',
        hint: facts => (facts['metric'] !== 'views'
          ? (facts['metricMenuOpen'] === true ? 'Choose Views.' : 'Switch this to Views.')
          : facts['rangeMenuOpen'] === true ? 'Choose Today.' : 'Now switch this to Today.'),
        targets: facts => (facts['metric'] !== 'views'
          ? [facts['metricMenuOpen'] === true ? '.home-filter--metric [data-value="views"]' : '.home__panel [data-filter="metric"]', '[data-filter="metric"]']
          : [facts['rangeMenuOpen'] === true ? '.home-filter--range [data-value="today"]' : '.home__panel [data-filter="range"]', '[data-filter="range"]']),
        // Over the two menus, covering neither, with its arrow straight down to each in turn.
        placeFirst: 'above',
        through: true,
        done: facts => facts['metric'] === 'views' && facts['range'] === 'today',
        linger: 1500,
        away: () => BACK_TO_REACH,
      },
      {
        id: 'sections',
        // The bar's line for this part, in the user's words (2026-11-18).
        task: 'Click through or scroll through the page',
        /* 2026-12-01, the owner: this "should go away after 1". One screen opened from the tab (or scrolled to) is
           enough to show the way through; the next step points at the scroll bar for the rest. The words below are
           the earlier rule's, kept for how the ring moves while the menu is open. */
        // The way through this page, as a step of its own before the last (the user's order, 2026-11-18): the tab
        // that names the screen they are on. It goes on until they have been through every screen (the user: "go
        // through all sections THEN the last one happens"). With its menu open the dashed ring is on the next screen
        // they have not seen, Quick Facts first, so there is always a row to press; scrolling there counts as well.
        hint: 'This takes you through the page. Or just scroll.',
        // The row while the menu is open; the tab only once it has folded right back into it, so the outline never
        // sits on the tab while the menu is still closing over it.
        targets: facts => (facts['dockOpen'] === true
          ? [`.home-filter--dock [data-value="${typeof facts['nextSection'] === 'string' && facts['nextSection'] ? facts['nextSection'] : 'quick-facts'}"]`]
          : ['[data-filter="dock"]']),
        done: facts => typeof facts['section'] === 'string' || facts['scrolled'] === true || facts['sectionsLeft'] === 0,
        // Time to take in the screen they just opened before the scroll tip comes over it (2026-12-01, the owner: it
        // came straight in over Quick Facts; "make it animate a bit after").
        linger: 2600,
        away: () => BACK_TO_REACH,
      },
      {
        id: 'scroll',
        task: 'Look through the whole page',
        // Said by the bar itself, which opens downward with it (2026-12-01, the owner: "make the scroll tip like the nav
        // bar tip thing expands down with this tip then when the user scrolls it goes back up"): nothing is laid over
        // the content they are being asked to look at. Done once every screen of the page has been passed, the last at
        // the bottom.
        hint: 'Scroll through the page to the bottom.',
        inBar: true,
        targets: () => ['.home__page-thumb'],
        // Folded back up the moment they start scrolling; the bar's line says what they are doing until it is done.
        hush: (facts, shown) => !!shown && facts['scrollMoves'] !== shown['scrollMoves'],
        done: facts => facts['sectionsLeft'] === 0,
        // Time on the last screen before the last thing is asked.
        linger: 1500,
        away: () => BACK_TO_REACH,
      },
      {
        id: 'raised',
        task: 'See what you’ve raised',
        // One more step (the user's ask, 2026-11-18): the page of what all that selling has raised. It is the one
        // step that leaves Reach, and to take it they open the side menu, where the rest of the pages are.
        hint: facts => (facts['menu'] === true ? 'Choose Money Raised.' : 'After you’re done with this page, open the main menu to see what you’ve raised.'),
        // The row in the open menu; before that, the button that opens it.
        targets: () => ['.home-menu__item[data-page="money"]', 'button[aria-label="Open menu"]'],
        done: facts => facts['page'] === 'money',
        away: () => 'Open the menu at the top left and choose Money Raised.',
      },
    ],
    whispers: [
      {
        // On Money Raised, once the steps are done (2026-12-01, the owner): what is left is theirs, and how to leave.
        // Said by the bar, which opens downward with it and folds back up once they scroll (the owner, the same day:
        // "same thing with this from the top navbar tip thing expands and says scroll through this page and all the
        // others and when you're done the go to dashboard button").
        id: 'look-around',
        text: 'Scroll through this page and all the others. When you’re done, press Go to my dashboard.',
        when: facts => facts['page'] === 'money',
        targets: [],
        inBar: true,
      },
    ],
  };
}

/** The preview as it is offered, and as it runs for somebody Proovd knows no creators of yet. */
export const FOUNDER_DEMO: TourPlan = founderPreview();

/* ── The Founder: who is selling for you ──────────────────────────────────── */

/** Where the Founder's practice run lives: their homepage's address, with sample data in it. */
export const founderPracticePath = (campaignId: string) => `/campaigns/${encodeURIComponent(campaignId)}/home/practice`;

export const FOUNDER_TOUR: TourPlan = {
  id: 'founder',
  task: 'Find which creator is selling the most',
  skip: 'Skip to my dashboard',
  intro: {
    art: START,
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
    art: START,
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
