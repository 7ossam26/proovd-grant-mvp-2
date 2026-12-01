/**
 * What a practice run draws (2026-11-16): the cards that open and close it,
 * the bar, the one hint at the thing to press, and the offer on somebody's own
 * dashboard. A small page stands in for a dashboard: a button and a field, each
 * saying what was done with `tourNote`, as the dashboards do.
 */
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import { TourLayer, TourOffer, placeHint } from './TourLayer.js';
import { beginPractice, endPractice, practiceSeen, practiceState, startPractice, tourNote, type TourPlan } from './tour.js';

const PLAN: TourPlan = {
  id: 'test',
  task: 'Do the one thing',
  skip: 'Skip to my dashboard',
  intro: { title: 'A quick practice run', body: 'On sample numbers.', art: '/idea.webp', start: 'Start practice' },
  outro: { title: 'That’s the one to know', body: 'Now for your own.', art: '/lit.webp', leave: 'Go to my dashboard' },
  steps: [
    { id: 'press', hint: 'Press the button.', targets: () => ['#press'], done: facts => facts['pressed'] === true, away: () => 'The button is on the other page.' },
    {
      id: 'link',
      hint: 'Paste the link here.',
      targets: () => ['#link'],
      done: facts => facts['typed'] === true,
      away: () => 'The field is on the other page.',
      assist: { label: 'Use a sample link', value: 'https://example.com/post' },
    },
  ],
};

function Page({ onLeave }: { onLeave: () => void }) {
  const [link, setLink] = useState('');
  return <main>
    <button type="button" id="press" onClick={() => tourNote('pressed', true)}>Press</button>
    <input
      id="link"
      aria-label="Link"
      value={link}
      onChange={event => {
        setLink(event.target.value);
        if (event.target.value) tourNote('typed', true);
      }}
    />
    <TourLayer plan={PLAN} who="me" onLeave={onLeave} />
  </main>;
}

/** jsdom lays nothing out, so nothing is ever on screen: here, the page's two controls are. */
function layOut() {
  const boxOf = (element: Element) => {
    const at = element.id === 'press' ? { left: 100, top: 120 } : element.id === 'link' ? { left: 480, top: 320 } : { left: 0, top: 0 };
    return { ...at, x: at.left, y: at.top, width: 120, height: 40, right: at.left + 120, bottom: at.top + 40, toJSON: () => ({}) } as DOMRect;
  };
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    return (this.id === 'press' || this.id === 'link' ? [boxOf(this)] : []) as unknown as DOMRectList;
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return boxOf(this); });
}

afterEach(() => {
  vi.restoreAllMocks();
  endPractice();
  window.sessionStorage.clear();
  window.localStorage.clear();
});

describe('a practice run on screen', () => {
  it('opens on a card that says it is sample data, with a way to start and a way out', () => {
    const onLeave = vi.fn();
    beginPractice(PLAN);
    render(<Page onLeave={onLeave} />);
    const intro = screen.getByRole('dialog', { name: 'A quick practice run' });
    expect(intro.textContent).toContain('Sample data');
    expect(intro.textContent).toContain('On sample numbers.');
    expect(within(intro).getByRole('button', { name: 'Skip to my dashboard' })).toBeTruthy();
    // No bar and no hint until it is started.
    expect(screen.queryByRole('region', { name: 'Practice run' })).toBeNull();

    fireEvent.click(within(intro).getByRole('button', { name: 'Start practice' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    const bar = screen.getByRole('region', { name: 'Practice run' });
    expect(bar.textContent).toContain('Practice run · sample data');
    expect(bar.textContent).toContain('Do the one thing');
    expect(within(bar).getByRole('list', { name: 'Step 1 of 2' })).toBeTruthy();
    // Having begun it, they are not offered it again.
    expect(practiceSeen('test', 'me')).toBe(true);
    expect(onLeave).not.toHaveBeenCalled();
  });

  it('shows one hint at a time, at the thing to press, and moves on when it is pressed', async () => {
    layOut();
    beginPractice(PLAN);
    startPractice();
    render(<Page onLeave={() => undefined} />);
    const shown = () => Array.from(document.querySelectorAll('.tour-hint'), hint => hint.textContent);
    // The first hint waits for the bar to rise.
    await waitFor(() => expect(shown()).toEqual(['Press the button.']), { timeout: 2500 });
    // Said to a screen reader as well as shown.
    expect(screen.getByRole('status').textContent).toBe('Press the button.');
    // The ring sits round the button itself, and the page under the hint still takes the press.
    const ring = document.querySelector<HTMLElement>('.tour__ring')!;
    expect([ring.style.left, ring.style.top]).toEqual(['93px', '113px']);

    fireEvent.click(screen.getByRole('button', { name: 'Press' }));
    expect(screen.getByRole('status').textContent).toBe('Paste the link here.');
    // The old hint is gone the moment it is done with, and the next waits a beat for the page to answer the press.
    expect(shown()).toEqual([]);
    await waitFor(() => expect(shown()).toEqual(['Paste the link here. Use a sample link']), { timeout: 2000 });
    const steps = within(screen.getByRole('region', { name: 'Practice run' })).getByRole('list', { name: 'Step 2 of 2' });
    expect(Array.from(steps.children, item => item.className)).toEqual(['is-done', 'is-now']);
  });

  it('offers a way past typing, shows what the last press did, then closes on the way to their own dashboard', async () => {
    layOut();
    const onLeave = vi.fn();
    beginPractice(PLAN);
    startPractice();
    tourNote('pressed', true);
    render(<Page onLeave={onLeave} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Use a sample link' }, { timeout: 2500 }));
    // Typed as a person would, so the page's own handler saw it.
    expect((screen.getByRole('textbox', { name: 'Link' }) as HTMLInputElement).value).toBe('https://example.com/post');
    expect(practiceState().phase).toBe('done');

    // A beat with the page in view and every step done, before the card covers it; the last hint fades away.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(screen.getByRole('region', { name: 'Practice run' })).getByRole('list', { name: 'All 2 steps done' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    await waitFor(() => expect(document.querySelector('.tour-hint')).toBeNull());

    const outro = await screen.findByRole('dialog', { name: 'That’s the one to know' });
    expect(outro.textContent).toContain('Practice run finished');
    expect(screen.queryByRole('region', { name: 'Practice run' })).toBeNull();
    fireEvent.click(within(outro).getByRole('button', { name: 'Go to my dashboard' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(practiceState().plan).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says where the thing is when it is on another screen', async () => {
    // Nothing laid out: what the hint points at is not on this screen.
    beginPractice(PLAN);
    startPractice();
    render(<Page onLeave={() => undefined} />);
    const bar = screen.getByRole('region', { name: 'Practice run' });
    expect(bar.textContent).toContain('Do the one thing');
    await waitFor(() => expect(bar.textContent).toContain('The button is on the other page.'));
    expect(document.querySelector('.tour-hint')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('The button is on the other page.');
  });

  it('keeps the keyboard in the opening card while it covers the page', async () => {
    const user = userEvent.setup();
    beginPractice(PLAN);
    render(<Page onLeave={() => undefined} />);
    const start = screen.getByRole('button', { name: 'Start practice' });
    const skip = screen.getByRole('button', { name: 'Skip to my dashboard' });
    expect(document.activeElement).toBe(start);
    await user.tab();
    expect(document.activeElement).toBe(skip);
    // Past the last button it comes round to the first, never to the page behind.
    await user.tab();
    expect(document.activeElement).toBe(start);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(skip);
  });

  it('has nothing an accessibility check objects to: the cards, the bar with a hint, and the offer', async () => {
    layOut();
    beginPractice(PLAN);
    const run = render(<Page onLeave={() => undefined} />);
    expect(await axe(document.body)).toHaveNoViolations();
    fireEvent.click(screen.getByRole('button', { name: 'Start practice' }));
    await waitFor(() => expect(document.querySelector('.tour-hint')).not.toBeNull(), { timeout: 2500 });
    expect(await axe(document.body)).toHaveNoViolations();
    // The second hint brings a button of its own, which is inside the landmark too.
    fireEvent.click(screen.getByRole('button', { name: 'Press' }));
    expect(await screen.findByRole('button', { name: 'Use a sample link' }, { timeout: 2000 })).toBeTruthy();
    expect(await axe(document.body)).toHaveNoViolations();
    run.unmount();
    endPractice();

    // Somebody who has not seen the run: the offer, then the link it turns into.
    window.localStorage.clear();
    render(<TourOffer plan={PLAN} who="me" onStart={() => undefined} />);
    expect(await axe(document.body)).toHaveNoViolations();
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(await axe(document.body)).toHaveNoViolations();
  });

  it('leaves by Skip at any point: from the opening card, by Escape, and from the bar', () => {
    const onLeave = vi.fn();
    beginPractice(PLAN);
    const { unmount } = render(<Page onLeave={onLeave} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip to my dashboard' }));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(practiceState().plan).toBeNull();
    expect(practiceSeen('test', 'me')).toBe(true);
    unmount();

    beginPractice(PLAN);
    const second = render(<Page onLeave={onLeave} />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onLeave).toHaveBeenCalledTimes(2);
    second.unmount();

    beginPractice(PLAN);
    startPractice();
    render(<Page onLeave={onLeave} />);
    fireEvent.click(within(screen.getByRole('region', { name: 'Practice run' })).getByRole('button', { name: 'Skip to my dashboard' }));
    expect(onLeave).toHaveBeenCalledTimes(3);
    expect(practiceState().plan).toBeNull();
  });

  it('once the run is done, says a line about a thing they come across, once and with no ring', async () => {
    layOut();
    // No closing card: the page is theirs to look round, and a whisper waits on where they go.
    const { outro: _outro, intro: _intro, ...rest } = PLAN;
    const plan: TourPlan = {
      ...rest,
      id: 'look-round',
      steps: [PLAN.steps[0]!],
      after: { title: 'Now look around.', line: 'It is all yours.', leave: 'Go to my dashboard' },
      whispers: [{ id: 'link', text: 'Said once.', when: facts => facts['there'] === true, targets: ['#link'] }],
    };
    function Look() {
      return <main>
        <button type="button" id="press" onClick={() => tourNote('pressed', true)}>Press</button>
        <input id="link" aria-label="Link" defaultValue="" />
        <TourLayer plan={plan} who="me" onLeave={() => undefined} />
      </main>;
    }
    beginPractice(plan);
    render(<Look />);
    fireEvent.click(screen.getByRole('button', { name: 'Press' }));
    const bar = screen.getByRole('region', { name: 'Practice run' });
    await waitFor(() => expect(bar.textContent).toContain('Now look around.'), { timeout: 2500 });
    expect(document.querySelector('.tour-hint')).toBeNull();

    // They come to it: the line is said by the thing, which gets no ring, since nothing is asked.
    tourNote('there', true);
    await waitFor(() => expect(document.querySelector('.tour-hint')?.textContent).toBe('Said once.'), { timeout: 2500 });
    expect(document.querySelector('.tour__ring')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Said once.');

    // They move on, and it goes; coming back, it is not said again.
    tourNote('there', false);
    await waitFor(() => expect(document.querySelector('.tour-hint')).toBeNull());
    tourNote('there', true);
    await new Promise(resolve => setTimeout(resolve, 1400));
    expect(document.querySelector('.tour-hint')).toBeNull();
  }, 10000);

  it('lets the bar say a hint itself: it opens with the words, lays nothing over the page, and folds back up once they scroll', async () => {
    layOut();
    const { outro: _outro, intro: _intro, ...rest } = PLAN;
    const plan: TourPlan = {
      ...rest,
      id: 'in-bar',
      steps: [{
        id: 'scroll',
        task: 'Look through the page',
        hint: 'Scroll to the bottom.',
        inBar: true,
        targets: () => ['#press'],
        hush: (facts, shown) => !!shown && facts['scrollMoves'] !== shown['scrollMoves'],
        done: facts => facts['bottom'] === true,
        away: () => '',
      }],
      after: { title: 'Now look around.', line: 'It is all yours.', leave: 'Go to my dashboard' },
      whispers: [{ id: 'all', text: 'Scroll through all of it.', when: facts => facts['there'] === true, targets: [], inBar: true }],
    };
    function Scroll() {
      return <main>
        <button type="button" id="press">Press</button>
        <TourLayer plan={plan} who="me" onLeave={() => undefined} />
      </main>;
    }
    beginPractice(plan);
    render(<Scroll />);
    const drawer = () => document.querySelector<HTMLElement>('.tour-bar__drawer')!;
    await waitFor(() => expect(drawer().dataset.open).toBe('true'), { timeout: 2500 });
    expect(drawer().textContent).toBe('Scroll to the bottom.');
    expect(screen.getByRole('status').textContent).toBe('Scroll to the bottom.');
    expect(document.querySelector('.tour-hint')).toBeNull();
    expect(document.querySelector('.tour__ring')).toBeNull();
    expect(document.querySelector('.tour-bar__line')?.textContent).toBe('Look through the page');

    // They scroll: it folds back up, its words going with it, and scrolling more does not bring it back.
    tourNote('scrollMoves', 1);
    await waitFor(() => expect(drawer().dataset.open).toBe('false'));
    expect(drawer().textContent).toBe('Scroll to the bottom.');

    // Done: on the page it is about, the finished bar opens with a whisper of its own, until they scroll there too.
    tourNote('bottom', true);
    await waitFor(() => expect(document.querySelector('.tour-bar__title')?.textContent).toBe('Now look around.'), { timeout: 2500 });
    tourNote('there', true);
    await waitFor(() => expect(drawer().dataset.open).toBe('true'), { timeout: 2500 });
    expect(drawer().textContent).toBe('Scroll through all of it.');
    expect(document.querySelector('.tour-hint')).toBeNull();
    // It stays well past a whisper's few seconds while they have not scrolled.
    await new Promise(resolve => setTimeout(resolve, 600));
    expect(drawer().dataset.open).toBe('true');
    tourNote('scrollMoves', 2);
    await waitFor(() => expect(drawer().dataset.open).toBe('false'));
    tourNote('there', false);
    tourNote('there', true);
    await new Promise(resolve => setTimeout(resolve, 1400));
    expect(drawer().dataset.open).toBe('false');
  }, 12000);

  it('lets a whisper be somebody’s words with a way on: the card is pressed, and is not taken from under a pointer', async () => {
    layOut();
    const { outro: _outro, intro: _intro, ...rest } = PLAN;
    const onward = vi.fn();
    const plan: TourPlan = {
      ...rest,
      id: 'spoken',
      steps: [PLAN.steps[0]!],
      after: { title: 'Now look around.', line: 'It is all yours.', leave: 'Go to my dashboard' },
      whispers: [{
        id: 'said', text: '“Just what I wanted.”', by: 'One of 12 backers.', action: { label: 'See the rest', run: onward },
        when: () => true, targets: ['#link'], hold: 300,
      }],
    };
    function Look() {
      return <main>
        <button type="button" id="press" onClick={() => tourNote('pressed', true)}>Press</button>
        <input id="link" aria-label="Link" defaultValue="" />
        <TourLayer plan={plan} who="me" onLeave={() => undefined} />
      </main>;
    }
    beginPractice(plan);
    render(<Look />);
    fireEvent.click(screen.getByRole('button', { name: 'Press' }));
    // The words, who said them, and the way to the rest on a line under them.
    const card = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('.tour-hint');
      expect(found?.textContent).toBe('“Just what I wanted.”One of 12 backers. See the rest');
      return found!;
    }, { timeout: 4000 });
    expect(card.className).toContain('is-pressable');
    expect(screen.getByRole('status').textContent).toBe('“Just what I wanted.” One of 12 backers.');

    // Its few moments pass with the pointer on it, and it stays.
    fireEvent.pointerEnter(card);
    await new Promise(resolve => setTimeout(resolve, 700));
    expect(document.querySelector('.tour-hint')).toBe(card);
    // Its link is a button for a keyboard; a press there, as anywhere on the card, leads on once.
    fireEvent.click(within(card).getByRole('button', { name: 'See the rest' }));
    expect(onward).toHaveBeenCalledTimes(1);
    // Left alone again, it goes.
    fireEvent.pointerLeave(card);
    await waitFor(() => expect(document.querySelector('.tour-hint')).toBeNull(), { timeout: 2500 });
  }, 10000);

  it('on a phone, says somebody’s words in the bar itself, with their way on, and lays no card over the page', async () => {
    layOut();
    const width = window.innerWidth;
    window.innerWidth = 375;
    try {
      const { outro: _outro, intro: _intro, ...rest } = PLAN;
      const onward = vi.fn();
      const plan: TourPlan = {
        ...rest,
        id: 'spoken-phone',
        steps: [PLAN.steps[0]!],
        after: { title: 'Now look around.', line: 'It is all yours.', leave: 'Go to my dashboard' },
        whispers: [{
          id: 'said', text: '“Just what I wanted.”', by: 'One of 12 backers.', action: { label: 'See the rest', run: onward },
          when: () => true, targets: ['#press'], hold: 500,
        }],
      };
      function Look() {
        return <main>
          <button type="button" id="press" onClick={() => tourNote('pressed', true)}>Press</button>
          <input id="link" aria-label="Link" defaultValue="" />
          <TourLayer plan={plan} who="me" onLeave={() => undefined} />
        </main>;
      }
      beginPractice(plan);
      render(<Look />);
      fireEvent.click(screen.getByRole('button', { name: 'Press' }));
      const bar = screen.getByRole('region', { name: 'Practice run' });
      await waitFor(() => expect(bar.querySelector('.tour-bar__title')?.textContent).toBe('“Just what I wanted.”'), { timeout: 4000 });
      expect(document.querySelector('.tour-hint')).toBeNull();
      expect(bar.querySelector('.tour-bar__line')?.textContent).toBe('One of 12 backers. See the rest');
      fireEvent.click(within(bar).getByRole('button', { name: 'See the rest' }));
      expect(onward).toHaveBeenCalledTimes(1);
      // The way out is there throughout, and once the words have had their moment the bar says the page is theirs again.
      expect(within(bar).getByRole('button', { name: 'Go to my dashboard' })).toBeTruthy();
      await waitFor(() => expect(bar.querySelector('.tour-bar__title')?.textContent).toBe('Now look around.'), { timeout: 2500 });
      expect(bar.querySelector('.tour-bar__line')?.textContent).toBe('It is all yours.');
    } finally {
      window.innerWidth = width;
    }
  }, 10000);

  it('lets a whisper follow them: with its thing out of sight it is said from the bar, with no arrow, and the page is not moved to it', async () => {
    // The button is on screen, and the bar at the foot of the window; what the whisper is about is a long way down the page.
    const at = (left: number, top: number) => ({ left, top, x: left, y: top, width: 120, height: 40, right: left + 120, bottom: top + 40, toJSON: () => ({}) }) as DOMRect;
    const boxOf = (element: Element) => (element.id === 'press' ? at(100, 120) : element.id === 'far' ? at(100, 5000) : element.classList.contains('tour-bar') ? at(300, 700) : at(0, 0));
    vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
      return (this.id === 'press' || this.id === 'far' ? [boxOf(this)] : []) as unknown as DOMRectList;
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return boxOf(this); });
    const brought = vi.fn();
    const proto = Element.prototype as { scrollIntoView?: unknown };
    proto.scrollIntoView = brought;
    try {
      const { outro: _outro, intro: _intro, ...rest } = PLAN;
      const plan: TourPlan = {
        ...rest,
        id: 'follows',
        steps: [PLAN.steps[0]!],
        after: { title: 'Now look around.', line: 'It is all yours.', leave: 'Go to my dashboard' },
        whispers: [{ id: 'far', text: 'Said from the bar.', when: () => true, targets: ['#far'], docks: true }],
      };
      function Look() {
        return <main>
          <button type="button" id="press" onClick={() => tourNote('pressed', true)}>Press</button>
          <p id="far">A long way down</p>
          <TourLayer plan={plan} who="me" onLeave={() => undefined} />
        </main>;
      }
      beginPractice(plan);
      render(<Look />);
      fireEvent.click(screen.getByRole('button', { name: 'Press' }));
      await waitFor(() => expect(document.querySelector('.tour-hint')?.textContent).toBe('Said from the bar.'), { timeout: 5000 });
      // It points at nothing: it is not about anything on this screen.
      expect(document.querySelector('.tour__arrow')).toBeNull();
      expect(document.querySelector('.tour__ring')).toBeNull();
      expect(screen.getByRole('status').textContent).toBe('Said from the bar.');
      // And they are left where they were: nothing scrolled the page to bring its thing up.
      expect(brought).not.toHaveBeenCalled();
    } finally {
      delete proto.scrollIntoView;
    }
  }, 10000);

  it('draws nothing when no run of its plan is under way', () => {
    render(<Page onLeave={() => undefined} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Practice run' })).toBeNull();
    // And what the page says while nothing is running goes nowhere.
    fireEvent.click(screen.getByRole('button', { name: 'Press' }));
    expect(practiceState()).toMatchObject({ plan: null, facts: {} });
  });

  it('hangs a demo’s bar from the top of a wide window from its first step; a practice run’s, and a phone’s, stay at the foot', () => {
    const { outro: _outro, intro: _intro, ...rest } = PLAN;
    const demo: TourPlan = { ...rest, id: 'demo-top', kind: 'demo', steps: [PLAN.steps[0]!], after: { title: 'Now look around.', line: 'It is all yours.', leave: 'Go to my dashboard' } };
    const barOf = (plan: TourPlan) => {
      beginPractice(plan);
      if (plan.intro) startPractice();
      const { unmount } = render(<main><button type="button" id="press">Press</button><TourLayer plan={plan} who="me" onLeave={() => undefined} /></main>);
      const bar = document.querySelector('.tour-bar');
      const said = { classes: bar?.className ?? null, step: bar?.querySelector('.tour-bar__steps')?.getAttribute('aria-label') ?? null };
      unmount();
      endPractice();
      return said;
    };
    // The user, 2026-11-20: "put this at the top of the screen instead of bottom".
    expect(barOf(demo)).toEqual({ classes: 'tour-bar is-top', step: 'Step 1 of 1' });
    expect(barOf(PLAN)).toEqual({ classes: 'tour-bar', step: 'Step 1 of 2' });
    // On a phone the top is the header's.
    const width = window.innerWidth;
    window.innerWidth = 375;
    try {
      expect(barOf(demo)).toEqual({ classes: 'tour-bar', step: 'Step 1 of 1' });
    } finally {
      window.innerWidth = width;
    }
  });

  it('keeps a hint under a bar hung from the top of the window', () => {
    // Beside the menu's button, in the window's top corner, a hint would sit level with it, where the bar now is.
    const button = { left: 30, top: 40, width: 30, height: 30 };
    const card = { width: 300, height: 100 };
    expect(placeHint(button, card, { width: 1280, height: 800 })).toMatchObject({ side: 'right', top: 16 });
    // With the bar's lower edge as its ceiling it sits under that, still beside the button, and may use the foot of the window.
    expect(placeHint(button, card, { width: 1280, height: 800, floor: 784, ceiling: 88 })).toMatchObject({ side: 'right', top: 88 });
    expect(placeHint({ left: 600, top: 760, width: 120, height: 30 }, card, { width: 1280, height: 800, floor: 784, ceiling: 88 }, 'left').top).toBe(684);
  });

  it('puts a hint over its thing first when the step asks, and beside it when there is no room over it', () => {
    const pill = { left: 1000, top: 450, width: 110, height: 44 };
    const card = { width: 300, height: 100 };
    const view = { width: 1440, height: 900, floor: 884, ceiling: 100 };
    expect(placeHint(pill, card, view).side).toBe('left');
    const over = placeHint(pill, card, view, undefined, 80, undefined, 'above');
    expect(over.side).toBe('above');
    expect(over.top + card.height).toBe(pill.top - 80);
    expect(placeHint({ ...pill, top: 150 }, card, view, undefined, 80, undefined, 'above').side).toBe('left');
  });
});

describe('the offer on somebody’s own dashboard', () => {
  it('offers the run once, and takes Start as having seen it', () => {
    const onStart = vi.fn();
    render(<TourOffer plan={PLAN} who="me" onStart={onStart} />);
    const offer = screen.getByRole('region', { name: 'Practice run' });
    expect(offer.textContent).toContain('New here?');
    expect(offer.textContent).toContain('one-minute practice run on sample data');
    fireEvent.click(within(offer).getByRole('button', { name: 'Start' }));
    expect(onStart).toHaveBeenCalledTimes(1);
    expect(practiceSeen('test', 'me')).toBe(true);
  });

  it('turns into a small link once it has been turned down, and stays one', () => {
    const onStart = vi.fn();
    const first = render(<TourOffer plan={PLAN} who="me" onStart={onStart} />);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText('New here?')).toBeNull();
    expect(screen.getByRole('button', { name: 'Practice run' })).toBeTruthy();
    expect(onStart).not.toHaveBeenCalled();
    first.unmount();

    // The next visit: no card again, only the link, which starts it whenever they like.
    render(<TourOffer plan={PLAN} who="me" onStart={onStart} />);
    expect(screen.queryByText('New here?')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Practice run' }));
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it('is offered again to somebody else on the same device', () => {
    const mine = render(<TourOffer plan={PLAN} who="me" onStart={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    mine.unmount();
    render(<TourOffer plan={PLAN} who="another" onStart={() => undefined} />);
    expect(screen.getByRole('region', { name: 'Practice run' }).textContent).toContain('New here?');
  });

  it('ends a run left open when their own dashboard opens', () => {
    beginPractice(PLAN);
    startPractice();
    render(<TourOffer plan={PLAN} who="me" onStart={() => undefined} />);
    expect(practiceState().plan).toBeNull();
  });
});
