import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useParams } from 'react-router';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { SurfaceLoading } from '../../features/public/states.js';
import {
  dobCellPop,
  dobMonthsFade,
  dobPanelClose,
  dobPanelOpen,
  dobPanelPlace,
  dobYearsPage,
  stageRelayIn,
} from '../../components/anim.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import './details.css';
import { DetailsBirthday } from './DetailsBirthday.js';
import { DetailsPhone, phoneParts } from './DetailsPhone.js';
import { DetailsPhoneUs } from './DetailsPhoneUs.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { prefetchMatchChannels, preloadMatchArtwork } from './MatchStep.js';
import {
  fetchFounderDetails,
  saveFounderDetails,
  FounderRequestError,
  type FounderDetails,
} from '../founder/api.js';

/** `verifyIntro`'s fixed list, filtered to what this page has. */
const RELAY = ['art', 'panel', 'cta'] as const;

/* ── The copy, verbatim ────────────────────────────────────────────────────
   Every string below is the reference's own. `Next` is not in §33.11.4's
   `OBJECTLESS_CTA_LABELS`; `Back` is, and is answered by the accessible name
   rather than by overriding the reference's visible word. */

const GREETING = 'Good to have you!';
const NAME_LABEL = 'Username:';
const PHONE_LABEL = 'Phone Number:';

/**
 * A saved number with more digits than a number has opens as empty boxes, to be typed again (2026-11-30). The
 * owner did not want the page to say "Your saved phone number has extra digits": the Admin's box no longer lets one
 * in (`FounderPhoneInput`), and the phone may be left empty, so an old one is quietly dropped rather than explained.
 */
function usableSavedPhone(saved: string | null | undefined): string {
  const { national, international } = phoneParts(saved ?? '');
  return national.length > (international ? 15 : 10) ? '' : saved ?? '';
}
const DOB_LABEL = 'Birthdate:';
const DOB_EMPTY = 'Pick your date of birth';
const CLEAR = 'Clear';
const CTA_LABEL = 'Match me';
/** Not the reference's — it has a record in memory and no username to be missing. */
const NAME_ABSENT = 'Not on file yet';
/** Phones: the empty username in the headline reads as a word to fill in. */
const NAME_PLACEHOLDER = 'username';

/* ── The calendar's own vocabulary ─────────────────────────────────────────
   `this.MONTHS` and the two shorter lists, verbatim. */

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];
/** `['S','M','T','W','T','F','S']` — Sunday first, as `getDay()` counts. */
const DOWS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
/** `dobBase`'s floor, and `dobYears`' page size. */
const YEAR_FLOOR = 1940;
const YEAR_PAGE = 12;
const MINIMUM_FOUNDER_AGE = 18;

interface View {
  y: number;
  m: number;
}

/** `dobPretty()` — `1 Jan 1990`. */
function pretty(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS_SHORT[Number(m[2]) - 1]} ${m[1]}`;
}

/** `dobView()` — the stored date's month, or the latest eligible month. */
function viewFor(iso: string | null): View {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  if (m) return { y: Number(m[1]), m: Number(m[2]) - 1 };
  const latest = /^(\d{4})-(\d{2})/.exec(latestEligibleBirthdate())!;
  return { y: Number(latest[1]), m: Number(latest[2]) - 1 };
}

/** `dobBase()` — the decade page a year falls on. */
function baseFor(year: number): number {
  return Math.max(
    YEAR_FLOOR,
    Math.floor((year - YEAR_FLOOR) / YEAR_PAGE) * YEAR_PAGE + YEAR_FLOOR,
  );
}

function isoOf(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

/** Latest selectable birthday for somebody who must already be 18. */
function latestEligibleBirthdate(): string {
  const today = new Date();
  const year = today.getFullYear() - MINIMUM_FOUNDER_AGE;
  const month = today.getMonth();
  const day = Math.min(today.getDate(), new Date(year, month + 1, 0).getDate());
  return isoOf(year, month, day);
}

/**
 * `dobAge()`, verbatim — and it decides one keystroke and nothing else.
 *
 * Three integers rather than a `Date` difference: `new Date('1990-01-31')`
 * parses as UTC midnight and reads as the 30th west of London, which on a
 * birthday is an off-by-one only some people would ever see.
 */
function ageFrom(iso: string | null): number | null {
  const m = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  if (!m) return null;
  const now = new Date();
  let age = now.getFullYear() - Number(m[1]);
  const months = now.getMonth() - (Number(m[2]) - 1);
  if (months < 0 || (months === 0 && now.getDate() < Number(m[3]))) age -= 1;
  return age;
}

/** What the page's picture shows for the profile picture on the account. */
function profileArt(avatar: string | null | undefined): { src: string; kind: 'avatar' | 'photo' | 'initial' } {
  const preset = avatar ? /^preset:(\d{2})$/.exec(avatar)?.[1] : undefined;
  if (preset) return { src: `/assets/avatars/cutout-${preset}.webp`, kind: 'avatar' };
  if (avatar?.startsWith('data:image/')) return { src: avatar, kind: 'photo' };
  return { src: '', kind: 'initial' };
}

/** No picture chosen yet: the first letter of their name, else of their username. */
function initialOf(details: FounderDetails): string {
  const from = (details.name ?? '').trim() || (details.username ?? '').replace(/^@/, '').trim();
  return (Array.from(from)[0] ?? '').toUpperCase();
}

export function DetailsStep() {
  const { campaignId = '' } = useParams();
  const [details, setDetails] = useState<FounderDetails | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFounderDetails(campaignId)
      .then(({ details: next }) => {
        if (!cancelled) setDetails(next);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setFailure(
          error instanceof FounderRequestError
            ? (error.detail.whatHappened ?? error.detail.title)
            : 'We could not read your details.',
        );
      });
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  // The match screen comes next: read its matches and its artwork now, so it
  // opens on them instead of a "Matches pending" stand-in.
  useEffect(() => {
    if (!campaignId || campaignId === 'reference') return;
    void prefetchMatchChannels(campaignId);
    void preloadMatchArtwork();
  }, [campaignId]);

  return (
    <FlowPage pageId="details" param={campaignId}>
      <Screen
        campaignId={campaignId}
        details={details}
        failure={failure}
        onDetails={setDetails}
      />
    </FlowPage>
  );
}

function Screen({
  campaignId,
  details,
  failure,
  onDetails,
}: {
  campaignId: string;
  details: FounderDetails | null;
  failure: string | null;
  onDetails: (next: FounderDetails) => void;
}) {
  const { leave, leaveToPage, swapToPage } = useFlowNav();
  const root = useRef<HTMLDivElement>(null);

  // Read once, during the first render: `FlowPage` resets the module value in
  // its own layout effect, and a later re-render would read the reset.
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  /* The typed value never comes back from the server (§9's rule): the box is
     the only copy of what was typed, and a save that raced a keystroke must not
     reinstate a digit somebody had just deleted. */
  const [username, setUsername] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const visiblePhone = phone ?? '';
  const phoneLayout = usePhoneLayout();
  const [dob, setDob] = useState<string | null>(null);
  const birthdaySave = useRef<Promise<boolean> | null>(null);
  const advancing = useRef(false);
  const eligibleBirthday = (ageFrom(dob) ?? -1) >= 18;
  const [saveError, setSaveError] = useState<string | null>(null);
  /*
    The boxes are filled once, from the first record read. The guard is state, not a ref (2026-11-30): a ref set
    during a render React then throws away (StrictMode renders twice) stayed set while the filling was lost, so the
    boxes opened empty over a username Admin had saved, and leaving the username box saved it as empty, wiping it.
    The owner, of Braden's: "the username is on file tho".
  */
  const [seeded, setSeeded] = useState(false);
  const relayed = useRef(false);

  if (details && !seeded) {
    setSeeded(true);
    setUsername(details.username ?? '');
    setPhone(usableSavedPhone(details.phone));
    setDob(details.dateOfBirth);
  }

  // The relay. It waits for the record, because the panel cannot travel before
  // there is a panel.
  useLayoutEffect(() => {
    if (!details || relayed.current) return;
    relayed.current = true;
    return stageRelayIn(root.current, direction.current ?? 1, RELAY);
  }, [details]);

  const save = useCallback(
    async (patch: { username?: string | null; phone?: string | null; dateOfBirth?: string | null }) => {
      try {
        const { details: next } = await saveFounderDetails(campaignId, patch);
        onDetails(next);
        setSaveError(null);
        return true;
      } catch (error) {
        setSaveError(
          error instanceof FounderRequestError
            ? (error.detail.whatHappened ?? error.detail.title)
            : 'We could not save that just now. It is still in the box — try again.',
        );
        return false;
      }
    },
    [campaignId, onDetails],
  );

  /** `helloNext`, plus the one flush the reference has no server to need. */
  const advance = useCallback(async () => {
    if (!eligibleBirthday || advancing.current) return;
    advancing.current = true;
    try {
      const saved = await birthdaySave.current;
      const patch = {
        ...((username ?? '') !== (details?.username ?? '') && { username }),
        ...((phone ?? '') !== (details?.phone ?? '') && { phone }),
        ...((saved === false || (!saved && dob !== details?.dateOfBirth)) && { dateOfBirth: dob }),
      };
      if (Object.keys(patch).length && !await save(patch)) return;
      swapToPage('match');
    } finally { advancing.current = false; }
  }, [eligibleBirthday, dob, username, phone, details, save, swapToPage]);

  /*
    `enterAdvance`, with its three exemptions and its `ctaState()` gate.

    Bound on `document` as it is there, so a keystroke anywhere on the page
    counts. A textarea is exempt in the reference and there is none here; the
    check is kept anyway, because it is what the rule IS rather than what this
    page happens to contain. The drawer and the calendar are read from the DOM
    — an open Radix dialog and a mounted `[data-cal]` are the same two facts
    `this.state.drawer` and `this.state.dobOpen` carry there.
  */
  useEffect(() => {
    if (!details) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || event.isComposing) return;
      const active = document.activeElement;
      if (active instanceof HTMLTextAreaElement || active?.closest('[role=combobox]') || active?.closest('[role=listbox]')) return;
      if (active?.closest('[role="dialog"]')) return;
      if (document.querySelector('[data-cal]')) return;

      const age = ageFrom(dob);
      const ok =
        !!details.name?.trim() && !!(phone ?? '').trim() && age !== null && age >= 18;
      if (!ok) return;
      advance();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [details, phone, dob, advance]);

  return (
    <div className="ff-hl" ref={root}>
      {/* The reference's own control, bottom-left. Its label names where it
          goes only to a screen reader: the visible word is `Back`. */}
      <FlowBackButton
        type="button"
        className="ff-hl__back"
        aria-label="Back to Your profile picture"
        onClick={() => leaveToPage('profile-picture', -1)}
      >
        <svg
          viewBox="0 0 24 24"
          width="11"
          height="11"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M15 5 8 12l7 7" />
        </svg>
        Back
      </FlowBackButton>

      <FlowPageHeader className="ff-hl__top">
        {/* Not a link. A draft address is not a site, and the way out of a
            Founder's own half-finished form should not be the brand. */}
        <img className="ff-hl__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer
          pageId="details"
          param={campaignId}
          trigger={
            <button type="button" className="ff-hl__help">
              Help
            </button>
          }
        />
      </FlowPageHeader>

      {failure ? (
        <div className="ff-hl__state">
          <LoadFailure
            state="We could not open your details"
            whatHappened={failure}
            next="Reload the page. Nothing you have saved is affected — this is only about reading it back."
            owner="Proovd"
            nextUpdate="As soon as you reload"
            action={NO_ACTION}
            reference={campaignId}
            getHelp={{ href: '/support' }}
            ring
          />
        </div>
      ) : !details ? (
        /* The reference holds its record in memory and never waits for one, so
           the loading state is ours. `Get help` is deliberately absent from it —
           a support control a fraction of a second into a read is one nobody
           needs — and on this screen it is in the chrome above regardless. */
        <div className="ff-hl__state">
          <SurfaceLoading subject="your details" reference="Your account" />
        </div>
      ) : (
        <div className="ff-hl__stage" data-page-stage="1">
          <div className="ff-hl__grid">
            {/* The profile picture from the step before: their own photo, or
                the avatar they chose standing on its cyan. Nothing chosen yet
                shows their initial. */}
            {profileArt(details.avatar).kind === 'initial'
              ? <div className="ff-hl__art ff-hl__art--initial" data-stage-anim="art" data-art="initial" aria-hidden="true">
                  <span>{initialOf(details)}</span>
                </div>
              : profileArt(details.avatar).kind === 'avatar'
              ? <div className="ff-hl__art" data-stage-anim="art" data-art="avatar">
                  <img className="ff-hl__art-figure" src={profileArt(details.avatar).src} alt="" />
                </div>
              : phoneLayout
              /* Phones: the whole picture at its own shape, filling the frame's
                 height, with a blurred copy of it filling the sides. */
              ? <div className="ff-hl__art ff-hl__art--fit" data-stage-anim="art" data-art={profileArt(details.avatar).kind ?? 'reference'}>
                  <img className="ff-hl__art-blur" src={profileArt(details.avatar).src} alt="" aria-hidden="true" />
                  <img className="ff-hl__art-photo" src={profileArt(details.avatar).src} alt="" />
                </div>
              : <img
                  className="ff-hl__art"
                  data-stage-anim="art"
                  data-art={profileArt(details.avatar).kind}
                  src={profileArt(details.avatar).src}
                  alt=""
                />}

            <div className="ff-hl__panel" data-kb-group data-stage-anim="panel">
              {/* Phones: the username is edited in the headline itself, so the
                  form loses a row and fits one screen. */}
              {phoneLayout ? (
                <h1 className="ff-hl__greet ff-hl__greet--name">
                  Good to have you,{' '}
                  <span className="ff-hl__greet-field" data-value={username || NAME_PLACEHOLDER}>
                    <input
                      id="ff-hl-username"
                      className="ff-hl__greet-input"
                      aria-label="Username"
                      size={1}
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="done"
                      value={username ?? ''}
                      placeholder={NAME_PLACEHOLDER}
                      onChange={(event) => setUsername(event.target.value)}
                      onBlur={(event) => {
                        if (event.target.value !== (details.username ?? '')) {
                          void save({ username: event.target.value });
                        }
                      }}
                    />
                  </span>!
                </h1>
              ) : (
                <h1 className="ff-hl__greet">{details.name?.trim() ? `Good to have you, ${details.name.trim().split(/\s+/)[0]}!` : GREETING}</h1>
              )}

              {!phoneLayout && <div className="ff-hl__row ff-hl__row--name">
                <label className="ff-hl__label" htmlFor="ff-hl-username">
                  {NAME_LABEL}
                </label>
                <input
                  id="ff-hl-username"
                  className="ff-hl__input"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  value={username ?? ''}
                  placeholder={NAME_ABSENT}
                  onChange={(event) => setUsername(event.target.value)}
                  onBlur={(event) => {
                    if (event.target.value !== (details.username ?? '')) {
                      void save({ username: event.target.value });
                    }
                  }}
                />
              </div>}

              <div className="ff-hl__row ff-hl__row--phone">
                <label className="ff-hl__label" id="ff-hl-phone-label" htmlFor="ff-hl-phone">
                  {PHONE_LABEL}
                </label>
                {/* Phones: always +1 (US or Canada), in three boxes like the email code's. */}
                {phoneLayout ? (
                  <DetailsPhoneUs value={visiblePhone} onChange={setPhone} onBlur={() => {
                    if ((phone ?? '') !== (details.phone ?? '')) void save({ phone });
                  }} />
                ) : (
                  <DetailsPhone value={visiblePhone} onChange={setPhone} onBlur={() => {
                    if ((phone ?? '') !== (details.phone ?? '')) void save({ phone });
                  }} />
                )}
              </div>

              <DetailsBirthday
                value={dob}
                onPick={(iso) => {
                  setDob(iso);
                  birthdaySave.current = Promise.resolve(birthdaySave.current).then(() => save({ dateOfBirth: iso }));
                }}
              />

              <button
                type="button"
                className="ff-hl__cta"
                data-stage-anim="cta"
                aria-label="Match me with creators"
                disabled={!eligibleBirthday}
                onClick={advance}
              >
                {CTA_LABEL}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Chrome, not composition: the reference's column is a fixed vertical
          rhythm and one more line moves everything, so a save that failed says
          so on the layer the Back control and the wordmark already occupy. */}
      {saveError ? (
        <p className="ff-hl__foot" role="alert">
          {saveError}{' '}
          <button type="button" className="ff-hl__foot-link" onClick={() => leave('/support')}>
            Get help
          </button>
        </p>
      ) : null}
    </div>
  );
}

/**
 * The birthdate row, and the calendar under it.
 *
 * The panel is the reference's structure exactly: a `height: 0` relative holder
 * as the panel's fifth child, an absolutely positioned `scale(2.6)` box inside
 * it, and the calendar authored in ordinary CSS pixels within that. The stage
 * is at ~0.368 and the box at 2.6, so the calendar renders at ~0.957 of its
 * natural size — which is how the prototype keeps a calendar legible on a page
 * whose type is authored at 54px. It is reproduced as the mechanism rather than
 * as the resulting numbers, because the resulting numbers are viewport-relative
 * (`--cell`, `--small` and the rest are `vw` clamps evaluated against the real
 * window, not the stage).
 */
function DobRow({
  value,
  onPick,
}: {
  value: string | null;
  onPick: (iso: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  /** `dobYearMode`. Reset to day mode on every open, as `dobToggle` does. */
  const [yearMode, setYearMode] = useState(false);
  const [view, setView] = useState<View | null>(null);
  const [base, setBase] = useState<number | null>(null);
  const [closing, setClosing] = useState(false);

  const field = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const months = useRef<HTMLDivElement>(null);
  const pageDir = useRef<1 | -1>(1);

  const current: View = view ?? viewFor(value);
  const decadeBase = base ?? baseFor(current.y);
  const latestEligible = latestEligibleBirthdate();
  const latestView = viewFor(latestEligible);
  const decadeMax =
    Math.floor((latestView.y - YEAR_FLOOR) / YEAR_PAGE) * YEAR_PAGE + YEAR_FLOOR;

  /* `dobToggle`'s open: the panel grows from the field's own height to its
     natural height over 0.45s `power3.out`, its rows fade in behind that on a
     0.045s stagger after 0.16s, and if the grown panel would reach past the
     fold it lifts inside the same movement. */
  useLayoutEffect(() => {
    if (!open || closing) return;
    return dobPanelOpen(panel.current, field.current);
  }, [open, closing]);

  /* `dobYearMode()` — centre the month scroller on the month in view and fade
     it in. */
  useLayoutEffect(() => {
    if (!open || closing) return;
    if (!yearMode) return;
    const box = months.current;
    if (!box) return;
    const cur = box.querySelector<HTMLElement>(`[data-month="${current.m}"]`);
    if (cur) box.scrollTop = cur.offsetTop - box.clientHeight / 2 + cur.offsetHeight / 2;
    dobMonthsFade(box);
    // The scroll position is set once per entry into year mode; `current.m` is
    // read at that moment and must not re-run the effect as the scroller moves.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, closing, yearMode]);

  /*
    `dobPlace()`, at the reference's own four call sites — after the year-mode
    toggle, after a year, after a month, and after a day. All four are the same
    fact, "the panel's content changed size", so here they are one effect over
    the mode and the month in view.

    It deliberately does NOT run on the first open: `dobPanelOpen`'s own
    measurement is the placement there, and re-placing on top of it would fight
    the growth tween. Without this the day-mode cap survives the swap and clips
    year mode — which is what the browser pass caught, as a missing `Clear`.
  */
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (!open || closing) {
      placed.current = false;
      return;
    }
    if (!placed.current) {
      placed.current = true;
      return;
    }
    dobPanelPlace(panel.current, field.current);
  }, [open, closing, yearMode, current.y, current.m, value]);

  const close = useCallback(
    (after?: () => void) => {
      setClosing(true);
      dobPanelClose(panel.current, field.current, () => {
        setClosing(false);
        setOpen(false);
        setYearMode(false);
        after?.();
      });
    },
    [],
  );

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    setYearMode(false);
    setView(current);
    setOpen(true);
  };

  /** `dobStep(dir)` — refuses to walk into a month for an under-18 birthday. */
  const step = (dir: 1 | -1) => {
    let m = current.m + dir;
    let y = current.y;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
    if (m > 11) {
      m = 0;
      y += 1;
    }
    if (
      y < YEAR_FLOOR ||
      y > latestView.y ||
      (y === latestView.y && m > latestView.m)
    ) {
      return;
    }
    setView({ y, m });
  };

  /** `dobPage(dir)`. */
  const page = (dir: 1 | -1) => {
    pageDir.current = dir;
    setBase(Math.min(decadeMax, Math.max(YEAR_FLOOR, decadeBase + dir * YEAR_PAGE)));
  };

  useLayoutEffect(() => {
    if (!open || !yearMode || base === null) return;
    dobYearsPage(panel.current, pageDir.current);
  }, [base, open, yearMode]);

  /** `dobPick(iso)` — the cell pops, then the panel shuts 300ms later. */
  const pick = (iso: string) => {
    if (iso > latestEligible) return;
    onPick(iso);
    setView(viewFor(iso));
    dobCellPop(panel.current);
    window.setTimeout(() => close(), 300);
  };

  /* `dobCells()` — one button per day of the month, the first one placed on the
     weekday column the month starts in. A future date is rendered and inert. */
  const start = new Date(current.y, current.m, 1).getDay();
  const dim = new Date(current.y, current.m + 1, 0).getDate();
  const cells = Array.from({ length: dim }, (_, i) => {
    const iso = isoOf(current.y, current.m, i + 1);
    return { d: i + 1, iso, sel: value === iso, blocked: iso > latestEligible };
  });

  const years = Array.from({ length: YEAR_PAGE }, (_, i) => {
    const y = decadeBase + i;
    return { y, on: y === current.y, off: y > latestView.y };
  });

  return (
    <>
      <div className="ff-hl__row ff-hl__row--dob">
        <span className="ff-hl__label" id="ff-hl-dob-label">
          {DOB_LABEL}
        </span>
        <button
          type="button"
          ref={field}
          data-dobfield="1"
          className={value ? 'ff-hl__dob is-set' : 'ff-hl__dob'}
          aria-labelledby="ff-hl-dob-label"
          aria-expanded={open}
          onClick={toggle}
        >
          {value ? pretty(value) : DOB_EMPTY}
          <svg
            viewBox="0 0 24 24"
            width="46"
            height="46"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="5" width="18" height="16" />
            <line x1="3" y1="10" x2="21" y2="10" />
            <line x1="8" y1="3" x2="8" y2="7" />
            <line x1="16" y1="3" x2="16" y2="7" />
          </svg>
        </button>
      </div>

      {/* The reference's `position: relative; height: 0` holder, so the panel
          costs the column nothing and overlays the button below it. */}
      <div className="ff-hl__calholder">
        <div className="ff-hl__calscale">
          <div className="ff-hl__calwrap">
            {open ? (
              <div
                className="ff-hl__cal"
                data-cal="1"
                ref={panel}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') {
                    event.stopPropagation();
                    close(() => field.current?.focus({ preventScroll: true }));
                  }
                }}
              >
                <div className="ff-hl__cal-head">
                  {!yearMode ? (
                    <button
                      type="button"
                      className="ff-hl__cal-arrow"
                      aria-label="Previous month"
                      onClick={() => step(-1)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="15 18 9 12 15 6" />
                      </svg>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="ff-hl__cal-month"
                    aria-expanded={yearMode}
                    onClick={() => setYearMode((was) => !was)}
                  >
                    {MONTHS[current.m]} {current.y}
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="#41ED98"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ transform: `rotate(${yearMode ? '180deg' : '0deg'})` }}
                      aria-hidden="true"
                    >
                      <polyline points="6 9 12 15 18 9" />
                    </svg>
                  </button>

                  {!yearMode ? (
                    <button
                      type="button"
                      className="ff-hl__cal-arrow"
                      aria-label="Next month"
                      onClick={() => step(1)}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <polyline points="9 6 15 12 9 18" />
                      </svg>
                    </button>
                  ) : null}
                </div>

                {yearMode ? (
                  <>
                    <div className="ff-hl__cal-decade">
                      <button
                        type="button"
                        className="ff-hl__cal-arrow"
                        aria-label="Earlier years"
                        onClick={() => page(-1)}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="15 18 9 12 15 6" />
                        </svg>
                      </button>
                      <span className="ff-hl__cal-decade-label">
                        {decadeBase} – {Math.min(decadeBase + 11, latestView.y)}
                      </span>
                      <button
                        type="button"
                        className="ff-hl__cal-arrow"
                        aria-label="Later years"
                        onClick={() => page(1)}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                    </div>

                    <div className="ff-hl__cal-years">
                      {years.map((y) => (
                        <button
                          key={y.y}
                          type="button"
                          data-year={y.y}
                          className={
                            y.on
                              ? 'ff-hl__cal-year is-on'
                              : y.off
                                ? 'ff-hl__cal-year is-off'
                                : 'ff-hl__cal-year'
                          }
                          aria-pressed={y.on}
                          disabled={y.off}
                          onClick={() => {
                            if (y.off) return;
                            setView({ y: y.y, m: current.m });
                            setYearMode(false);
                          }}
                        >
                          {y.y}
                        </button>
                      ))}
                    </div>

                    <div className="ff-hl__cal-monthwrap">
                      <div className="ff-hl__cal-months" ref={months}>
                        <div className="ff-hl__cal-months-pad">
                          {MONTHS.map((label, i) => {
                            const d = Math.abs(current.m - i);
                            return (
                              <button
                                key={label}
                                type="button"
                                data-month={i}
                                className={
                                  d === 0
                                    ? 'ff-hl__cal-mo is-on'
                                    : d === 1
                                      ? 'ff-hl__cal-mo is-near'
                                      : 'ff-hl__cal-mo'
                                }
                                onClick={() => {
                                  setView({ y: current.y, m: i });
                                  setYearMode(false);
                                }}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <span className="ff-hl__cal-rule ff-hl__cal-rule--a" />
                      <span className="ff-hl__cal-rule ff-hl__cal-rule--b" />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="ff-hl__cal-dows">
                      {DOWS.map((t, i) => (
                        <span key={`${t}${i}`} aria-hidden="true">
                          {t}
                        </span>
                      ))}
                    </div>

                    <div className="ff-hl__cal-cells">
                      {cells.map((cell, i) => (
                        <button
                          key={cell.iso}
                          type="button"
                          data-cell="1"
                          data-sel={cell.sel ? '1' : '0'}
                          className={
                            cell.sel
                              ? 'ff-hl__cal-cell is-sel'
                              : cell.blocked
                                ? 'ff-hl__cal-cell is-future'
                                : 'ff-hl__cal-cell'
                          }
                          style={i === 0 ? { gridColumnStart: start + 1 } : undefined}
                          aria-pressed={cell.sel}
                          aria-label={`${cell.d} ${MONTHS[current.m]} ${current.y}`}
                          disabled={cell.blocked}
                          onClick={() => {
                            if (cell.blocked) return;
                            pick(cell.iso);
                          }}
                        >
                          {cell.d}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                <div className="ff-hl__cal-foot">
                  <button
                    type="button"
                    className="ff-hl__cal-clear"
                    onClick={() => close(() => onPick(null))}
                  >
                    {CLEAR}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </>
  );
}

