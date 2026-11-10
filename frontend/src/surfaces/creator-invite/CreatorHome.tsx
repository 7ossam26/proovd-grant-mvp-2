import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { supportMailto } from '../../features/public/states.js';
import { PerformanceChart } from '../founder/FounderHome.js';
import { FounderHomeMenu } from '../founder/FounderHomeMenu.js';
import { FounderMoneyScreen } from '../founder/FounderHomeMoney.js';
import { FounderPayoutsScreen } from '../founder/FounderHomePayouts.js';
import { HomeKitProvider, type MenuPage } from '../founder/home-kit.js';
import { InviteGate, inviteGsap } from './InviteChrome.js';
import { invitePath, useInvite, type Invite } from './invite.js';
import { asCreatorPage, creatorKit, creatorSeries, homePath, isCreatorPage, resourcesFor, type CreatorPage } from './creator-home-data.js';
import { decisionFor, pitchesFor, type Pitch } from './pitches.js';
import { EffortBar, FounderFace } from './PitchStep.js';
import '../founder/founder-home.css';
import './creator-home.css';

/**
 * The Creator's homepage, behind the founder homepage's menu icon: Matching /
 * Management (the campaigns they're running, and the pitches waiting), Money
 * made and Payouts (the founder's own pages, in the Creator's words and
 * numbers), and Resources (what each founder hands over for posting).
 */
export function CreatorHomeStep() {
  const { token = '', page } = useParams();
  const { invite, unavailable } = useInvite(token);
  return <InviteGate invite={invite} unavailable={unavailable} subject="your homepage">
    {ready => <CreatorHome invite={ready} page={isCreatorPage(page) ? page : 'matching'} />}
  </InviteGate>;
}

function CreatorHome({ invite, page }: { invite: Invite; page: CreatorPage }) {
  const navigate = useNavigate();
  const pitches = pitchesFor(invite);
  const active = pitches.filter(pitch => decisionFor(invite, pitch) === 'accept');
  const activeKey = active.map(pitch => pitch.id).join();
  const earning = invite.sample && active.length > 0;
  // Money made opens on the Creator's performance, as Reach does on the founder's.
  const kit = useMemo(() => {
    const base = creatorKit(invite, active);
    return earning ? { ...base, money: { ...base.money, lead: <PerformanceChart title="Your performance" seriesOf={creatorSeries} /> } } : base;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invite, activeKey, earning]);
  const go = (next: MenuPage) => { void navigate(homePath(invite.token, asCreatorPage(next))); };
  const homeId = `creator-${invite.token}`;

  let content: ReactNode;
  if (page === 'money') {
    content = earning
      ? <FounderMoneyScreen campaignId={homeId} shopName={kit.head?.title ?? ''} onPage={next => go(next)} />
      : <CreatorFrame page="money" onPage={go}><Empty
          title="Money made"
          line="Nothing made yet. Accept a pitch, post, and what you earn shows up here."
          action="See your pitches"
          to={homePath(invite.token, 'matching', 'pitches')}
        /></CreatorFrame>;
  } else if (page === 'payouts') {
    content = <FounderPayoutsScreen campaignId={homeId} shopName={kit.head?.title ?? ''} onPage={next => go(next)} onBack={() => go('matching')} />;
  } else if (page === 'resources') {
    content = <CreatorFrame page="resources" onPage={go}><Resources invite={invite} active={active} /></CreatorFrame>;
  } else {
    content = <CreatorFrame page="matching" onPage={go}><Matching invite={invite} pitches={pitches} /></CreatorFrame>;
  }
  return <HomeKitProvider value={kit}>{content}</HomeKitProvider>;
}

/** The homepage's frame, as the founder's draws it: the menu icon top left and HELP top right. */
function CreatorFrame({ page, onPage, children }: { page: CreatorPage; onPage: (page: MenuPage) => void; children: ReactNode }) {
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  return <div className="home ci-home">
    <div className="home__stage ci-home__stage">
      <div className="home__pins ci-home__pins">
        <header className="home__head">
          <button type="button" className="home__toggle" ref={menuButton} aria-label="Open menu" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)}>
            <img src="/assets/founder-home/sidebar-toggle.svg" alt="" />
          </button>
          <a className="ci-home__help" href={supportMailto('Help with my Proovd creator homepage')}>HELP</a>
        </header>
        <FounderHomeMenu open={menuOpen} onClosed={() => setMenuOpen(false)} returnFocusTo={menuButton} page={page} onPage={onPage} />
      </div>
      <div className="ci-home__body">{children}</div>
    </div>
  </div>;
}

/* ── Matching / Management ──────────────────────────────────────────────── */

function Matching({ invite, pitches }: { invite: Invite; pitches: readonly Pitch[] }) {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const active = pitches.filter(pitch => decisionFor(invite, pitch) === 'accept');
  const waiting = pitches.filter(pitch => !decisionFor(invite, pitch));
  const [tab, setTab] = useState<'active' | 'pitches'>(() => (search.get('tab') === 'pitches' ? 'pitches' : 'active'));
  const switcher = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState({ left: 0, width: 0 });

  // The green fill slides under whichever tab is picked.
  useLayoutEffect(() => {
    const on = switcher.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (on) setPill({ left: on.offsetLeft, width: on.offsetWidth });
  }, [tab]);

  // The tab's content settles in, card after card.
  useLayoutEffect(() => {
    const gsap = inviteGsap();
    const items = list.current?.querySelectorAll('[data-home-in]');
    if (!gsap || !items?.length) return;
    gsap.fromTo(items, { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.65, ease: 'power3.out', stagger: 0.08, clearProps: 'transform,opacity,visibility' });
  }, [tab]);

  const pick = (next: 'active' | 'pitches') => {
    setTab(next);
    void navigate(homePath(invite.token, 'matching', next), { replace: true });
  };
  const open = (pitch: Pitch, application = false) => {
    const n = pitches.indexOf(pitch) + 1;
    void navigate(invitePath(application ? 'application' : 'pitch', invite.token, n));
  };

  return <section className="ci-match-home" aria-labelledby="ci-match-title">
    <h1 className="sr-only" id="ci-match-title">Matching and management</h1>
    <div className="ci-switch" ref={switcher} role="tablist" aria-label="Your campaigns">
      <span className="ci-switch__pill" aria-hidden="true" style={{ left: pill.left, width: pill.width }} />
      <button type="button" role="tab" aria-selected={tab === 'active'} aria-controls="ci-home-panel" onClick={() => pick('active')}>Active</button>
      <button type="button" role="tab" aria-selected={tab === 'pitches'} aria-controls="ci-home-panel" onClick={() => pick('pitches')}>
        Pitches{waiting.length > 0 && <span className="ci-switch__count" aria-label={`${waiting.length} waiting`}>{waiting.length}</span>}
      </button>
    </div>

    <div className="ci-home__panel" id="ci-home-panel" role="tabpanel" ref={list} key={tab}>
      {tab === 'active' && active.length === 0 && <div className="ci-home__empty" data-home-in>
        <ArrowUp />
        <p>There are no active campaigns right now, Take a look at the pitches tab and come back once you find a fit!</p>
      </div>}
      {tab === 'pitches' && waiting.length === 0 && <div className="ci-home__empty ci-home__empty--plain" data-home-in>
        <p>You’ve answered every pitch. New ones land here as founders match with you.</p>
      </div>}
      {((tab === 'active' && active.length > 0) || (tab === 'pitches' && waiting.length > 0)) && <ul className="ci-cards">
        {(tab === 'active' ? active : waiting).map(pitch => <li key={pitch.id} className="ci-card" data-home-in>
          <div className="ci-card__who">
            <span className="ci-card__face"><FounderFace pitch={pitch} /></span>
            <div>
              <h2>{pitch.product}{pitch.founder && <span> by {pitch.founder}</span>}</h2>
              {tab === 'active' && <span className="ci-card__state">Accepted</span>}
            </div>
          </div>
          {pitch.tagline && <p className="ci-card__tagline">{pitch.tagline}</p>}
          <div className="ci-card__terms">
            {pitch.commission != null && <span><b>{pitch.commission}%</b> per sale</span>}
            {pitch.effort && <span className="ci-card__effort">{pitch.effort} effort <EffortBar effort={pitch.effort} /></span>}
          </div>
          <div className="ci-card__actions">
            {tab === 'pitches'
              ? <button type="button" className="ci-card__go" onClick={() => open(pitch)}>See {pitch.product}’s pitch</button>
              : <>
                  <button type="button" className="ci-card__go" onClick={() => void navigate(homePath(invite.token, 'resources'))}>Open resources</button>
                  <button type="button" className="ci-card__link" onClick={() => open(pitch, true)}>{pitch.product}’s application</button>
                </>}
          </div>
        </li>)}
      </ul>}
    </div>
  </section>;
}

/** The dashed arrow from the empty Active tab up to Pitches. */
function ArrowUp() {
  return <svg className="ci-home__arrow" viewBox="0 0 60 300" aria-hidden="true">
    <path d="M10 296C34 230 42 140 26 14" fill="none" stroke="#0a84ff" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="9 9" />
    <path d="M12 26 26 10l16 14" fill="none" stroke="#0a84ff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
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

/* ── Resources ─────────────────────────────────────────────────────────── */

function Resources({ invite, active }: { invite: Invite; active: readonly Pitch[] }) {
  const [pickedId, setPickedId] = useState(active[0]?.id ?? '');
  const [copied, setCopied] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pitch = active.find(item => item.id === pickedId) ?? active[0];

  useLayoutEffect(() => {
    const gsap = inviteGsap();
    const items = root.current?.querySelectorAll('[data-home-in]');
    if (!gsap || !items?.length) return;
    gsap.fromTo(items, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, ease: 'power3.out', stagger: 0.06, clearProps: 'transform,opacity,visibility' });
  }, [pitch?.id]);

  if (!pitch) return <Empty title="Resources" line="Resources open once you accept a pitch: every script, hook and content idea the founder made for you." action="See your pitches" to={homePath(invite.token, 'matching', 'pitches')} />;
  const kit = resourcesFor(pitch);
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(text); window.setTimeout(() => setCopied(current => (current === text ? null : current)), 1800); } catch { /* the text stays selectable */ }
  };

  return <div className="ci-res" ref={root}>
    <div className="ci-res__top" data-home-in>
      <h1>Resources</h1>
      {active.length > 1 && <div className="ci-res__pick" role="tablist" aria-label="Campaign">
        {active.map(item => <button key={item.id} type="button" role="tab" aria-selected={item.id === pitch.id} onClick={() => setPickedId(item.id)}>{item.product}</button>)}
      </div>}
    </div>
    <p className="ci-res__lead" data-home-in>Everything {pitch.founder ?? 'the founder'} made for posting about {pitch.product}. Copy it, change it, make it yours.</p>

    {kit && kit.hooks.length > 0 && <section className="ci-res__section" data-home-in>
      <h2>Hooks</h2>
      <ul className="ci-res__hooks">{kit.hooks.map(hook => <li key={hook}>
        <p>“{hook}”</p>
        <button type="button" onClick={() => void copy(hook)} aria-label={`Copy the hook: ${hook}`}>{copied === hook ? 'Copied' : 'Copy'}</button>
      </li>)}</ul>
    </section>}

    {kit && kit.scripts.length > 0 && <section className="ci-res__section" data-home-in>
      <h2>Scripts</h2>
      <div className="ci-res__scripts">{kit.scripts.map(script => <article key={script.title}>
        <h3>{script.title}</h3>
        <ol>{script.lines.map(line => <li key={line}>{line}</li>)}</ol>
        <button type="button" onClick={() => void copy(script.lines.join('\n'))} aria-label={`Copy the script: ${script.title}`}>{copied === script.lines.join('\n') ? 'Copied' : 'Copy script'}</button>
      </article>)}</div>
    </section>}

    {kit && kit.ideas.length > 0 && <section className="ci-res__section" data-home-in>
      <h2>Content ideas</h2>
      <ul className="ci-res__ideas">{kit.ideas.map(idea => <li key={idea.title}><h3>{idea.title}</h3><p>{idea.detail}</p></li>)}</ul>
    </section>}

    {(pitch.interview || pitch.shots.length > 0 || pitch.logo || pitch.colors.length > 0) && <section className="ci-res__section" data-home-in>
      <h2>Brand kit</h2>
      <div className="ci-res__assets">
        {pitch.interview && <a className="ci-res__asset" href={pitch.interview} download><img src={pitch.interview} alt="" /><span>Founder interview still</span></a>}
        {pitch.shots.map((shot, at) => <a key={shot} className="ci-res__asset ci-res__asset--shot" href={shot} download><img src={shot} alt="" /><span>Product shot {at + 1}</span></a>)}
        {pitch.logo && <a className="ci-res__asset ci-res__asset--logo" href={pitch.logo} download><span className="ci-res__logo"><img src={pitch.logo} alt="" /></span><span>Logo</span></a>}
      </div>
      {pitch.colors.length > 0 && <ul className="ci-res__colors" aria-label="Brand colours">{pitch.colors.map(color => <li key={color}>
        <span style={{ background: color }} />
        <button type="button" onClick={() => void copy(color)} aria-label={`Copy the colour ${color}`}>{copied === color ? 'Copied' : color.toUpperCase()}</button>
      </li>)}</ul>}
    </section>}

    {!kit && <p className="ci-res__lead" data-home-in>{pitch.founder ?? 'The founder'}’s scripts and hooks arrive here once your account is set up.</p>}
  </div>;
}
