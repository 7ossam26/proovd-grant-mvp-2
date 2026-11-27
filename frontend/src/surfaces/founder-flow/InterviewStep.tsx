import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
/** Interview selection uses the existing booking endpoint; confirmation and discounts stay server-owned. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import type { MeetingProvider } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { StatePanel, NO_ACTION } from '../../components/index.js';
import { bookInterview, rescheduleInterview, FounderRequestError, type WorkspaceState } from '../founder/api.js';
import { InterviewEmbed } from '../founder/InterviewBooking.js';
import { stageRelayIn } from '../../components/anim.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { bonusReturn } from './bonusReturn.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import { useSetupWorkspace } from './useSetup.js';
import { DiscountPill } from './DiscountPill.js';
import { InterviewWheel } from './InterviewWheel.js';
import './interview.css';

const PLATFORMS = [
  { id: 'google_meet', icon: 'meet', label: 'Google Meet' },
  { id: 'zoom', icon: 'zoom', label: 'Zoom' },
  { id: 'microsoft_teams', icon: 'teams', label: 'Teams' },
] as const;
// U.S. states and territories. Separate Arizona/Hawaii choices preserve their
// year-round offsets instead of applying Denver/Adak daylight-saving rules.
const ZONES = [
  ['America/New_York', 'Eastern'], ['America/Chicago', 'Central'],
  ['America/Denver', 'Mountain'], ['America/Phoenix', 'Arizona'],
  ['America/Los_Angeles', 'Pacific'], ['America/Anchorage', 'Alaska'],
  ['America/Adak', 'Aleutian'], ['Pacific/Honolulu', 'Hawaii'],
  ['America/Puerto_Rico', 'Atlantic'], ['Pacific/Pago_Pago', 'Samoa'],
  ['Pacific/Guam', 'Chamorro'],
];
const HOURS = Array.from({ length:12 }, (_, index) => index + 8);
const DURATIONS = ['10', '15', '30'];
function dateKey(at: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(at);
  const part = (type: string) => parts.find((value) => value.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function dateLabel(key: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone:'UTC', weekday:'short', month:'short', day:'numeric' }).format(new Date(`${key}T12:00:00Z`));
}
function timeLabel(hour: number) { return `${hour % 12 || 12}:00 ${hour < 12 ? 'AM' : 'PM'}`; }
/** Resolve wall-clock time in the chosen zone, including its offset on that date. */
function scheduledInstant(key: string, hour: number, timezone: string) {
  const wall = Date.parse(`${key}T${String(hour).padStart(2, '0')}:00:00Z`);
  let instant = wall;
  const formatter = new Intl.DateTimeFormat('en-GB', { timeZone:timezone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hourCycle:'h23' });
  for (let pass = 0; pass < 3; pass++) {
    const parts = formatter.formatToParts(new Date(instant));
    const n = (type: string) => Number(parts.find((value) => value.type === type)!.value);
    const represented = Date.UTC(n('year'), n('month') - 1, n('day'), n('hour'), n('minute'), n('second'));
    const correction = wall - represented;
    instant += correction;
    if (!correction) break;
  }
  return new Date(instant);
}
export function InterviewStep() {
  const { campaignId = '' } = useParams();
  const setup = useSetupWorkspace(campaignId);

  if (setup.failure) {
    return (
      <FlowPage pageId="interview" param={campaignId}>
        <div className="ff-int__failure">
          <StatePanel
            state="We could not open your campaign"
            whatHappened={setup.failure}
            next="Reload the page. Nothing you have saved is affected — this is only about reading it back."
            owner="Proovd"
            nextUpdate="As soon as you reload"
            action={NO_ACTION}
            reference={campaignId}
            getHelp={{ href: '/support' }}
            ring
          />
        </div>
      </FlowPage>
    );
  }

  if (!setup.state) {
    return <SurfaceLoading subject="your interview" reference="Your campaign" />;
  }

  return (
    <FlowPage pageId="interview" param={campaignId}>
      <InterviewScreen campaignId={campaignId} state={setup.state} refresh={setup.refresh} />
    </FlowPage>
  );
}

function InterviewScreen({ campaignId, state, refresh }: {
  campaignId: string; state: WorkspaceState;
  refresh: (promise: Promise<{ workspace: WorkspaceState }>) => Promise<void>;
}) {
  const { leaveToPage } = useFlowNav();
  const [params] = useSearchParams();
  const { fromReview, backPage } = bonusReturn(params);
  const interview = state.interview;
  const booking = interview.booking;
  const [now] = useState(() => new Date());
  // Older bookings from elsewhere display the same instant in Eastern time;
  // their stored time stays untouched unless the founder selects a new time.
  const [timezone, setTimezone] = useState(ZONES.some(([zone]) => zone === booking?.timezone) ? booking!.timezone! : 'America/New_York');
  const [platform, setPlatform] = useState<MeetingProvider | null>((PLATFORMS.find((entry) => entry.id === booking?.provider)?.id) ?? null);
  const [day, setDay] = useState<string | null>(booking?.scheduledAt ? dateKey(new Date(booking.scheduledAt), timezone) : null);
  const [hour, setHour] = useState<number | null>(booking?.scheduledAt ? Number(new Intl.DateTimeFormat('en-GB', { timeZone:timezone, hour:'2-digit', hourCycle:'h23' }).format(new Date(booking.scheduledAt))) : null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [needPlatform, setNeedPlatform] = useState(false);
  const [duration, setDuration] = useState('15');
  const phone = usePhoneLayout();
  const [selectedHere, setSelectedHere] = useState(false);
  const [celebration, setCelebration] = useState(0);
  const saving = useRef<Promise<boolean> | null>(null);
  // The entrance: pill, title, the three ways to meet popping in, the
  // wheels drifting up (never scaled: they measure their own rows), Next.
  const stageRoot = useRef<HTMLDivElement>(null);
  const arrival = useRef(flowDirection());
  useLayoutEffect(() => stageRelayIn(stageRoot.current, arrival.current ?? 1, ['pill', 'head', 'hint', 'cta']), []);
  const live = selectedHere || !!booking && ['selected', 'confirmed'].includes(booking.status);
  const locked = state.listingPaid;
  const disabled = busy || locked;
  const bookedDay = booking?.scheduledAt ? dateKey(new Date(booking.scheduledAt), timezone) : null;
  const bookedHour = booking?.scheduledAt ? Number(new Intl.DateTimeFormat('en-GB', { timeZone:timezone, hour:'2-digit', hourCycle:'h23' }).format(new Date(booking.scheduledAt))) : null;
  const timeChanged = live && (day !== bookedDay || hour !== bookedHour);
  const days = useMemo(() => {
    const today = new Date(`${dateKey(now, timezone)}T12:00:00Z`);
    return Array.from({ length:14 }, (_, index) => {
      const at = new Date(today); at.setUTCDate(at.getUTCDate() + index + 1);
      const key = at.toISOString().slice(0,10);
      return { key, label:index === 0 ? 'Tomorrow' : dateLabel(key) };
    });
  }, [now, timezone]);

  async function save(selectedPlatform: MeetingProvider, selectedDay: string, selectedHour: number) {
    if (disabled) return false;
    if (saving.current) return saving.current;
    setBusy(true); setFailure(null);
    const at = scheduledInstant(selectedDay, selectedHour, timezone);
    const work = refresh(live && booking
      ? rescheduleInterview(campaignId, booking.id, at.toISOString())
      : bookInterview(campaignId, { meetingProvider:selectedPlatform, scheduledAt:at.toISOString(), timezone }))
      .then(() => { setSelectedHere(true); setCelebration((value) => value + 1); return true; })
      .catch((error: unknown) => {
        const detail = error instanceof FounderRequestError ? [error.detail.whatHappened, error.detail.next].filter(Boolean).join(' ') : '';
        setFailure(detail || 'We could not save that time. Please try again.');
        return false;
      }).finally(() => { setBusy(false); saving.current = null; });
    saving.current = work;
    return work;
  }
  function pickPlatform(value: MeetingProvider) {
    setPlatform(current => current === value ? null : value); setFailure(null); setNeedPlatform(false);
  }
  function pickDay(value: string | null) {
    setDay(value); setFailure(null);
  }
  function pickHour(value: string | null) {
    setHour(value === null ? null : Number(value)); setFailure(null);
  }
  async function next() {
    if (saving.current) { if (!await saving.current) return; }
    // The optional interview can be skipped only when nothing is selected.
    // Any partial selection must be completed before saving or navigating.
    else if (!locked && (platform !== null || day !== null || hour !== null) && (!platform || day === null || hour === null)) {
      const missing = [!platform && 'a meeting platform', day === null && 'a day', hour === null && 'a time'].filter(Boolean);
      setNeedPlatform(!platform);
      setFailure(`Choose ${missing.join(' and ')} before continuing.`);
      return;
    }
    else if (!locked && (!live || timeChanged)) {
      if (platform && day && hour !== null && !await save(platform, day, hour)) return;
    }
    leaveToPage(fromReview ? backPage : 'story', 1);
  }
  const dateOptions = days.map((entry) => ({ value:entry.key, label:entry.label, accessibleLabel:dateLabel(entry.key) }));
  // Keep the saved row in place while scrolling away from it, including dates
  // outside the current two-week window. Removing it would shift every slot.
  if (bookedDay && !dateOptions.some((entry) => entry.value === bookedDay)) dateOptions.unshift({ value:bookedDay, label:dateLabel(bookedDay), accessibleLabel:dateLabel(bookedDay) });
  return <div className="ff-interview" ref={stageRoot}>
    <FlowPageHeader as="header" className="ff-interview__top">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <HelpDrawer pageId="interview" param={campaignId} trigger={<button type="button" className="ff-interview__help">Help</button>} />
    </FlowPageHeader>
    <div className="ff-interview__content">

      <FlowHeading guides={0} discount={<DiscountPill fee={state.fee} item="interview" className="ff-interview__pill" celebration={celebration} />}><h1 data-stage-anim="head">Book your founder interview</h1></FlowHeading>
      <div className="ff-interview__scheduler">
        <div className="ff-interview__platforms" role="group" aria-label="Choose how to meet" data-attention={needPlatform || undefined}>
          {PLATFORMS.map((entry) => <button key={entry.id} type="button" aria-label={entry.label} title={entry.label} aria-pressed={platform === entry.id} disabled={disabled || live} data-stage-each onClick={() => pickPlatform(entry.id)}><PlatformIcon kind={entry.icon} /></button>)}
        </div>
        <div className="ff-interview__calendar" data-stage-anim="hint">
          <div className="ff-interview__settings">
            {(() => {
              const durationSelect = <select aria-label="Interview duration" value={duration} disabled={disabled} onChange={(event) => setDuration(event.target.value)}>
                {DURATIONS.map((minutes) => <option key={minutes} value={minutes}>{minutes} min</option>)}
              </select>;
              const zoneOptions = ZONES.map(([zone, label]) => {
                const at = day ? scheduledInstant(day, 12, zone!) : now;
                const short = new Intl.DateTimeFormat('en-US', { timeZone:zone, timeZoneName:'short' }).formatToParts(at).find((part) => part.type === 'timeZoneName')?.value;
                return { zone, text:`${label} (${short})` };
              });
              const zoneSelect = <select aria-label="Interview timezone" value={timezone} disabled={disabled || live} onChange={(event) => { setTimezone(event.target.value); setDay(null); setHour(null); setFailure(null); setNeedPlatform(false); }}>
                {zoneOptions.map((option) => <option key={option.zone} value={option.zone}>{option.text}</option>)}
              </select>;
              if (!phone) return <>{durationSelect}{zoneSelect}</>;
              // Phones: each shows its value with the chevron right beside it,
              // and the native select lies invisible over the pair, so a tap
              // still opens the iPhone's own picker.
              const chevron = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>;
              return <>
                <label className="ff-interview__picker"><span>{duration} min</span>{chevron}{durationSelect}</label>
                <label className="ff-interview__picker"><span>{zoneOptions.find((option) => option.zone === timezone)?.text ?? timezone}</span>{chevron}{zoneSelect}</label>
              </>;
            })()}
          </div>
          <div className="ff-interview__wheels">
            <div className="ff-interview__selection" aria-hidden="true" />
            <InterviewWheel label="Pick a date" options={dateOptions} value={day} disabled={disabled} onChange={pickDay} />
            <InterviewWheel label="Pick a time" options={HOURS.map((value) => ({ value:String(value), label:timeLabel(value) }))} value={hour === null ? null : String(hour)} disabled={disabled} onChange={pickHour} />
          </div>
        </div>
      </div>
      <div className="ff-interview__status" role="status" aria-live="polite">
        {busy ? 'Saving your time...' : failure ? failure : locked ? 'Your listing fee is paid, so your interview selection is locked.' : timeChanged ? 'New time selected. Press Next to save.' : live ? booking?.status === 'confirmed' ? 'Your interview is confirmed.' : 'Time selected. Awaiting confirmation.' : ''}
        {failure && platform && day && hour !== null && <button type="button" onClick={() => void save(platform,day,hour)}>Try again</button>}
      </div>
      <button type="button" className="ff-interview__next" data-stage-anim="cta" aria-label={fromReview ? 'Next - back to Last look' : 'Next - your story'} disabled={busy} onClick={() => void next()}>Next</button>
      {interview.embed.available && interview.embed.eventTypeLink && interview.embed.reference && !live && !locked && <details className="ff-interview__embed"><summary>Book it on the calendar instead</summary><InterviewEmbed eventTypeLink={interview.embed.eventTypeLink} reference={interview.embed.reference} /></details>}
    </div>
    <FlowBackButton type="button" className="ff-interview__back" disabled={busy} aria-label={fromReview ? 'Back to Last look' : 'Back to Your brand colours'} onClick={() => leaveToPage(fromReview ? backPage : 'color', -1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>Back</FlowBackButton>
  </div>;
}
function PlatformIcon({ kind }: { kind: string }) {
  if (kind === 'meet') {
    return (
      <svg viewBox="0 0 87 72" width="92" height="75" aria-hidden="true">
        <path fill="#00832d" d="M49.5 36l8.53 9.75 11.47 7.33 2-17.02-2-16.64-11.69 6.44z" />
        <path fill="#0066da" d="M0 51.5V66c0 3.315 2.685 6 6 6h14.5l3-10.96-3-9.54-9.95-3z" />
        <path fill="#e94235" d="M20.5 0L0 20.5l10.55 3 9.95-3 2.95-9.41z" />
        <path fill="#2684fc" d="M20.5 20.5H0v31h20.5z" />
        <path
          fill="#00ac47"
          d="M82.6 8.68L69.47 19.42v33.66l13.19 10.79c1.97 1.54 4.85.13 4.85-2.37V11c0-2.54-2.95-3.93-4.91-2.32zM49.5 36v15.5h-29V72h43c3.315 0 6-2.685 6-6V53.08z"
        />
        <path fill="#ffba00" d="M63 0H20.5v20.5h29V36l20-16.57V6c0-3.315-2.685-6-6-6z" />
      </svg>
    );
  }
  if (kind === 'zoom') {
    return (
      <svg viewBox="0 0 48 48" width="92" height="92" aria-hidden="true">
        <rect width="48" height="48" rx="11" fill="#2D8CFF" />
        <text x="24" y="28" textAnchor="middle" fill="#fff" fontFamily="Arial,sans-serif" fontSize="13" letterSpacing="-.6">zoom</text>
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" width="92" height="92" aria-hidden="true">
      <circle cx="35" cy="14" r="6.5" fill="#7B83EB" />
      <rect x="6" y="14" width="26" height="22" rx="4" fill="#5059C9" />
      <path fill="#fff" d="M11.5 19.5h15v3.7h-5.7v11.3h-3.6V23.2h-5.7z" />
    </svg>
  );
}
