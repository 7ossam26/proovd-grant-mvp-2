import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { supportMailto } from '../../features/public/states.js';
import { PerformanceChart } from '../founder/FounderHome.js';
import { CampaignPicker } from '../founder/FounderHomeCampaignPick.js';
import { FounderHomeMenu } from '../founder/FounderHomeMenu.js';
import { HomeHead } from '../founder/FounderHomeHead.js';
import { FounderMoneyScreen } from '../founder/FounderHomeMoney.js';
import { FounderPayoutsScreen } from '../founder/FounderHomePayouts.js';
import { HomeKitProvider, type HeadPanel, type MenuPage } from '../founder/home-kit.js';
import { AdminRequestError } from '../../features/admin/api.js';
import { invalidateSession } from '../../lib/session.js';
import { creatorSignOut, fetchAccountPayouts, startAccountPayouts, type AccountPayouts } from '../creator/api.js';
import { TourOffer } from '../tour/TourLayer.js';
import { CREATOR_TOUR, creatorPracticePath } from '../tour/tours.js';
import { InviteGate, inviteGsap } from './InviteChrome.js';
import { beginCreatorPractice, forgetAccount, invitePath, useInvite, type Invite, type InviteDetails, type InviteProfile } from './invite.js';
import { CreatorHomeSettings } from './CreatorHomeSettings.js';
import { ALL_CAMPAIGNS, asCreatorPage, creatorKit, creatorSeriesFor, homePath, isCreatorPage, type CreatorPage } from './creator-home-data.js';
import { decisionFor, pitchesFor, runningFor, type Pitch } from './pitches.js';
import { glintWhileVisible } from '../founder/FounderHomeLeaderboard.js';
import { CampaignCard, revealCampaigns } from './CampaignCard.js';
import { CampaignManage } from './CampaignManage.js';
import { CreatorResources } from './CreatorResources.js';
import { endPartnership, hasEnded } from './campaign-manage-data.js';
import { PitchCard, pitchSpan, revealPitches } from './PitchCard.js';
import '../founder/founder-home.css';
import './creator-home.css';
import { PageRail } from '../founder/FounderHomePageRail.js';

/**
 * The Creator's homepage, behind the founder homepage's menu icon: Pitches
 * (the founder pitches waiting), Management (the campaigns they're running,
 * each with a page of its own), Money made and Payouts (the founder's own
 * pages, in the Creator's words and numbers), and Resources (how to sell
 * Proovd, and guides for every campaign).
 *
 * A real account's homepage (2026-11-16) is its own matches: Pitches are the
 * Founders still waiting for its answer, Management the ones it accepted, and
 * Payouts its own Stripe setup through `/api/creator/payouts`.
 *
 * It offers a practice run (2026-11-16, `surfaces/tour`): the same homepage on
 * sample campaigns at `/creator-invitation/practice/home`, with one task to do
 * and one hint at a time. Skipping or finishing comes back here.
 *
 * Their picture in the head opens their settings (2026-11-20,
 * `CreatorHomeSettings`): what is on file about them, and the way to sign out.
 */
export function CreatorHomeStep() {
  const { token = '', page, campaign } = useParams();
  const gate = useInvite(token);
  return <InviteGate {...gate} stage="after-account" subject="your homepage">
    {ready => <CreatorHome invite={ready} asked={isCreatorPage(page) ? page : null} campaignId={page === 'management' ? campaign ?? null : null} />}
  </InviteGate>;
}

function CreatorHome({ invite: read, asked, campaignId }: { invite: Invite; asked: CreatorPage | null; campaignId: string | null }) {
  const navigate = useNavigate();
  // Who they are once their settings have changed it: shown at once, on every page, ahead of the next read.
  const [changed, setChanged] = useState<InviteProfile | null>(null);
  const invite = useMemo(() => (changed ? { ...read, profile: changed } : read), [read, changed]);
  const change = useCallback(async (patch: InviteDetails) => { setChanged(await read.change(patch)); }, [read]);
  // Out, and to the sign-in page, whether or not Proovd could be reached to say so (as the Founder's does).
  const signOut = useCallback(() => {
    void creatorSignOut().catch(() => undefined).finally(() => {
      invalidateSession();
      forgetAccount();
      void navigate('/signin', { replace: true });
    });
  }, [navigate]);
  const pitches = pitchesFor(invite);
  // The campaigns being run: the sample's mock ones, then any pitch accepted on this visit; not one the Creator has ended.
  const active = [...runningFor(invite), ...pitches.filter(pitch => decisionFor(invite, pitch) === 'accept')].filter(pitch => !hasEnded(invite, pitch));
  // The bare homepage opens on whatever's waiting: pitches to answer, or else the campaigns being run.
  const page: CreatorPage = asked ?? (pitches.some(pitch => !decisionFor(invite, pitch)) ? 'pitches' : 'management');
  // A campaign's own page, under Management; one that isn't being run any more is Management itself.
  const managed = page === 'management' && campaignId ? active.find(pitch => pitch.id === campaignId) ?? null : null;
  const activeKey = active.map(pitch => pitch.id).join();
  const running = active.filter(pitch => pitch.running);
  const earning = running.length > 0;
  const waiting = pitches.filter(pitch => !decisionFor(invite, pitch)).length;
  // Money made covers every campaign being run until one is picked on it; the pick holds for the visit.
  const [campaign, setCampaign] = useState(ALL_CAMPAIGNS);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seriesOf = useMemo(() => creatorSeriesFor(running, campaign), [activeKey, campaign]);
  // Money made has the Creator's performance under its first screen, as Reach
  // has the founder's, and a campaign picker on every screen when there's more
  // than one running; the menu counts the pitches still waiting beside Pitches.
  const kit = useMemo(() => {
    const drawn = creatorKit(invite, active, campaign);
    // Their picture is a button: it opens their settings, which keep what they change and sign them out.
    const settings = (panel: HeadPanel) => <CreatorHomeSettings {...panel} profile={invite.profile} sample={invite.sample} onChange={change} onSignOut={signOut} />;
    const base = { ...drawn, head: { avatar: drawn.head?.avatar ?? '/assets/avatar.webp', settings } };
    const menu = base.menu.map(section => (section.page === 'pitches' && waiting > 0 ? { ...section, count: waiting } : section));
    if (!earning) return { ...base, menu };
    const campaigns = running.length > 1 ? {
      value: campaign,
      rows: [{ value: ALL_CAMPAIGNS, label: 'All campaigns' }, ...running.map(pitch => ({ value: pitch.id, label: pitch.product }))],
      onPick: setCampaign,
    } : undefined;
    // The chart's days are drawn from the sample's own; a real account has its totals, not a day-by-day record.
    if (!invite.sample) return { ...base, menu, money: { ...base.money, campaigns } };
    const lead = <PerformanceChart title="Your performance" seriesOf={seriesOf} picker={<CampaignPicker tone="dark" className="home-stat__pick" />} />;
    return { ...base, menu, money: { ...base.money, campaigns, lead } };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite, activeKey, earning, waiting, campaign, seriesOf, change, signOut]);
  const go = (next: MenuPage) => { void navigate(homePath(invite.token, asCreatorPage(next))); };
  const homeId = `creator-${invite.token}`;

  let content: ReactNode;
  if (page === 'money') {
    content = earning
      ? <FounderMoneyScreen campaignId={homeId} shopName="" onPage={next => go(next)} />
      : <CreatorFrame page="money" onPage={go}><Empty
          title="Money made"
          line="Nothing made yet. Accept a pitch, post, and what you earn shows up here."
          action="See your pitches"
          to={homePath(invite.token, 'pitches')}
        /></CreatorFrame>;
  } else if (page === 'payouts') {
    const payouts = <FounderPayoutsScreen campaignId={homeId} shopName="" onPage={next => go(next)} onBack={() => go('management')} />;
    // An account's payouts are its own Stripe's: the page opens once Stripe says they're set up.
    content = invite.account
      ? <AccountPayoutsGate onPage={go} setUp={<HomeKitProvider value={{ ...kit, payouts: { ...kit.payouts, alreadySetUp: true } }}>{payouts}</HomeKitProvider>} />
      : payouts;
  } else if (page === 'resources') {
    content = <CreatorFrame page="resources" onPage={go}><CreatorResources invite={invite} /></CreatorFrame>;
  } else if (managed) {
    // Its own frame, so it opens at its top rather than where Management was scrolled to.
    content = <CreatorFrame key={managed.id} page="management" onPage={go}><CampaignManage
      invite={invite}
      pitch={managed}
      running={running}
      onBack={() => go('management')}
      onResources={() => go('resources')}
      onEnd={async () => {
        await endPartnership(invite, managed);
        void navigate(homePath(invite.token, 'management'), { state: { ended: managed.product } });
      }}
    /></CreatorFrame>;
  } else {
    content = <CreatorFrame page={page} onPage={go}><Campaigns key={page} invite={invite} pitches={pitches} active={active} kind={page} /></CreatorFrame>;
  }
  return <HomeKitProvider value={kit}>
    {content}
    {/* Offered once on their own homepage, then kept as a small link in the corner; never on the run itself. */}
    {!invite.practice && <TourOffer
      plan={CREATOR_TOUR}
      who={invite.token}
      onStart={() => {
        beginCreatorPractice(invite);
        void navigate(creatorPracticePath());
      }}
    />}
  </HomeKitProvider>;
}

/* ── An account's payouts ────────────────────────────────────────────────── */

/** What Stripe needs, in a line, for each state it can be in. */
function payoutLine(payouts: AccountPayouts): string {
  if (payouts.state === 'more_information_required') {
    return payouts.missingRequirements.length
      ? `Stripe needs a little more before it can pay you: ${payouts.missingRequirements.join(', ').replace(/[._]/g, ' ')}.`
      : 'Stripe needs a little more before it can pay you.';
  }
  if (payouts.state === 'under_review') return 'Stripe is checking what you sent. There’s nothing to do for now.';
  if (payouts.state === 'restricted') return 'Stripe has restricted payouts on this account. Contact Proovd and a person will help.';
  return 'Your cut is paid through Stripe, straight to your bank. Set it up once and every payout lands there.';
}

/**
 * Payouts for a real account: its own Stripe setup, from `/api/creator/payouts`.
 * Set up, it opens the Payouts page; otherwise it says what Stripe needs and
 * sends them to Stripe for it — never the pitch build's stand-in "all set".
 */
function AccountPayoutsGate({ onPage, setUp }: { onPage: (page: MenuPage) => void; setUp: ReactNode }) {
  const [payouts, setPayouts] = useState<AccountPayouts | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  useEffect(() => {
    let live = true;
    fetchAccountPayouts()
      .then(({ payouts: read }) => { if (live) setPayouts(read); })
      .catch(() => { if (live) setProblem('Your payout setup couldn’t be read. Reload to try again.'); });
    return () => { live = false; };
  }, []);
  if (payouts?.state === 'complete') return <>{setUp}</>;

  const open = async () => {
    if (opening) return;
    setOpening(true);
    setProblem(null);
    try {
      const { url } = await startAccountPayouts();
      window.location.assign(url);
    } catch (caught: unknown) {
      setProblem(caught instanceof AdminRequestError
        ? [caught.detail.whatHappened ?? caught.detail.title, caught.detail.next].filter(Boolean).join(' ')
        : 'Stripe couldn’t be opened. Try again.');
      setOpening(false);
    }
  };
  const canStart = payouts && payouts.state !== 'under_review' && payouts.state !== 'restricted';
  return <CreatorFrame page="payouts" onPage={onPage}>
    <div className="ci-home__empty ci-home__empty--page">
      <h1 className="sr-only">Payouts</h1>
      <p>{payouts ? payoutLine(payouts) : problem ? '' : 'Reading your payout setup…'}</p>
      {canStart && <button type="button" className="ci-card__go" disabled={opening} onClick={() => void open()}>
        {opening ? 'Opening Stripe…' : payouts.state === 'not_started' ? 'Set up payouts with Stripe' : 'Finish with Stripe'}
      </button>}
      {payouts?.state === 'restricted' && <a className="ci-card__go" href={supportMailto('My payouts are restricted')}>Contact Proovd</a>}
      {problem && <p className="ci-home__problem" role="alert">{problem}</p>}
    </div>
  </CreatorFrame>;
}

/** The homepage's frame, as the founder's draws it: the menu icon top left and HELP top right. */
function CreatorFrame({ page, onPage, children }: { page: CreatorPage; onPage: (page: MenuPage) => void; children: ReactNode }) {
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="home ci-home">
    <PageRail />
    <div className="home__stage ci-home__stage">
      <div className="home__pins ci-home__pins">
        <HomeHead campaignId="" shopName="" menuButton={menuButton} menuOpen={menuOpen} onOpenMenu={() => setMenuOpen(true)} />
        <div className="home__dock">
          <a className="home__help" href={supportMailto('Help with my Proovd creator homepage')} aria-label="Get help"><span>?</span></a>
        </div>
        <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page={page} onPage={onPage} />
      </div>
      <div className="ci-home__body">{children}</div>
    </div>
  </div>;
}

/* ── Pitches and Management ─────────────────────────────────────────────── */

/**
 * Pitches: the founder pitches still waiting for an answer. Management: the
 * campaigns the Creator has accepted. Two pages of the menu, each its own list.
 */
function Campaigns({ invite, pitches, active, kind }: { invite: Invite; pitches: readonly Pitch[]; active: readonly Pitch[]; kind: 'pitches' | 'management' }) {
  const navigate = useNavigate();
  const list = useRef<HTMLElement>(null);
  const shown = kind === 'pitches' ? pitches.filter(pitch => !decisionFor(invite, pitch)) : active;
  // Back from ending a partnership: Management says so above what's left.
  const location = useLocation();
  const ended = kind === 'management' ? (location.state as { ended?: string } | null)?.ended ?? null : null;

  // The pitches open out of their founders' faces; Management's cards on screen as it opens arrive; an empty page's line settles in.
  useLayoutEffect(() => {
    const gsap = inviteGsap();
    const items = list.current?.querySelectorAll('[data-home-in]');
    if (!gsap || !items?.length) return;
    const pitchCards = list.current?.querySelector<HTMLElement>('.ci-pitches');
    if (pitchCards) return revealPitches(pitchCards);
    const campaignCards = list.current?.querySelector<HTMLElement>('.ci-campaigns');
    if (campaignCards) {
      const undoArrival = revealCampaigns(campaignCards);
      // The medals' highlights sweep while they're on screen, as on the podium, but resting longer between passes.
      const stopGlints = glintWhileVisible(campaignCards, '.ci-ccard__mark--medal', '.ci-ccard__rank--medal', { ringRest: 1.8, pillEvery: 3 });
      return () => { undoArrival(); stopGlints(); };
    }
    gsap.fromTo(items, { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.65, ease: 'power3.out', stagger: 0.08, clearProps: 'transform,opacity,visibility' });
  }, [kind]);

  const open = (pitch: Pitch) => void navigate(invitePath('pitch', invite.token, pitches.indexOf(pitch) + 1));
  // Managing a campaign opens its own page.
  const manage = (pitch: Pitch) => void navigate(homePath(invite.token, 'management', pitch.id));

  return <section className="ci-match-home" ref={list} aria-labelledby="ci-campaigns-title">
    <h1 className="sr-only" id="ci-campaigns-title">{kind === 'pitches' ? 'Pitches' : 'Management'}</h1>
    {ended && <p className="ci-home__ended" role="status">Your partnership with {ended} has ended.</p>}
    {kind === 'management' && shown.length === 0 && <div className="ci-home__empty" data-home-in>
      <ArrowToMenu />
      <p>There are no active campaigns right now, Take a look at the pitches tab and come back once you find a fit!</p>
    </div>}
    {kind === 'pitches' && shown.length === 0 && <div className="ci-home__empty ci-home__empty--plain" data-home-in>
      <p>You’ve answered every pitch. New ones land here as founders match with you.</p>
    </div>}
    {kind === 'pitches' && shown.length > 0 && <ul className="ci-pitches">
      {shown.map((pitch, index) => <li key={pitch.id} className={pitchSpan(index, shown.length) || undefined} data-home-in>
        <PitchCard pitch={pitch} onOpen={() => open(pitch)} />
      </li>)}
    </ul>}
    {kind === 'management' && shown.length > 0 && <ul className="ci-campaigns">
      {shown.map(pitch => <li key={pitch.id} data-home-in>
        <CampaignCard invite={invite} pitch={pitch} onManage={() => manage(pitch)} />
      </li>)}
    </ul>}
  </section>;
}

/** The dashed arrow from the empty Management page up to the menu, where Pitches is. */
function ArrowToMenu() {
  return <svg className="ci-home__arrow ci-home__arrow--menu" viewBox="0 0 240 472" aria-hidden="true">
    <path d="M226 462C210 300 120 140 16 12" fill="none" stroke="#0a84ff" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="9 9" />
    <path d="M20 29 16 12 33 17" fill="none" stroke="#0a84ff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

function Empty({ title, line, action, to }: { title: string; line: string; action: string; to: string }) {
  const navigate = useNavigate();
  return <div className="ci-home__empty ci-home__empty--page">
    <h1 className="sr-only">{title}</h1>
    <p>{line}</p>
    <button type="button" className="ci-card__go" onClick={() => void navigate(to)}>{action}</button>
  </div>;
}
