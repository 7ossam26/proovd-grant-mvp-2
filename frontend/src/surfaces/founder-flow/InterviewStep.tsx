import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
/** Interview selection uses the existing booking endpoint; confirmation and discounts stay server-owned. */
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import type { MeetingProvider } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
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
// IANA zone.tab locations, including US territories.
const ZONES = {
  'United States': [
    'America/New_York', 'America/Chicago', 'America/Denver', 'America/Los_Angeles',
    'America/Phoenix', 'America/Anchorage', 'Pacific/Honolulu', 'America/Adak',
    'America/Detroit', 'America/Kentucky/Louisville', 'America/Kentucky/Monticello',
    'America/Indiana/Indianapolis', 'America/Indiana/Vincennes', 'America/Indiana/Winamac',
    'America/Indiana/Marengo', 'America/Indiana/Petersburg', 'America/Indiana/Vevay',
    'America/Indiana/Tell_City', 'America/Indiana/Knox', 'America/Menominee',
    'America/North_Dakota/Center', 'America/North_Dakota/New_Salem', 'America/North_Dakota/Beulah',
    'America/Boise', 'America/Juneau', 'America/Sitka', 'America/Metlakatla', 'America/Yakutat',
    'America/Nome', 'America/Puerto_Rico', 'America/St_Thomas', 'Pacific/Pago_Pago',
    'Pacific/Guam', 'Pacific/Saipan', 'Pacific/Midway', 'Pacific/Wake',
  ],
  Canada: [
    'America/St_Johns', 'America/Halifax', 'America/Toronto', 'America/Winnipeg',
    'America/Regina', 'America/Edmonton', 'America/Vancouver', 'America/Whitehorse',
    'America/Glace_Bay', 'America/Moncton', 'America/Goose_Bay', 'America/Blanc-Sablon',
    'America/Iqaluit', 'America/Atikokan', 'America/Resolute', 'America/Rankin_Inlet',
    'America/Swift_Current', 'America/Cambridge_Bay', 'America/Inuvik', 'America/Creston',
    'America/Dawson_Creek', 'America/Fort_Nelson', 'America/Dawson',
  ],
};
const zoneNames: Record<string,string> = {
  'America/New_York':'Eastern New York', 'America/Chicago':'Central Chicago',
  'America/Denver':'Mountain Denver', 'America/Los_Angeles':'Pacific Los Angeles',
  'America/St_Johns':"Newfoundland St. John's", 'America/Halifax':'Atlantic Halifax',
  'America/Toronto':'Eastern Toronto', 'America/Winnipeg':'Central Winnipeg',
  'America/Edmonton':'Mountain Edmonton', 'America/Vancouver':'Pacific Vancouver',
};
function zoneName(zone:string) { return zoneNames[zone] ?? zone.split('/').slice(1).join(' ').replace(/_/g,' '); }
const SLOT_MINUTES = Array.from({ length:12 }, (_, index) => (index + 8) * 60);
const DURATIONS = ['10', '15', '30'];
function dateKey(at: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(at);
  const part = (type: string) => parts.find((value) => value.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
function dateLabel(key: string) {
  return new Intl.DateTimeFormat('en-US', { timeZone:'UTC', weekday:'short', month:'short', day:'numeric' }).format(new Date(`${key}T12:00:00Z`));
}
function localMinutes(at:Date, timezone:string) {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone:timezone, hour:'2-digit', minute:'2-digit', hourCycle:'h23' }).format(at);
  const [hours, minutes] = time.split(':');
  return Number(hours) * 60 + Number(minutes);
}
function timeLabel(minutes:number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2,'0')} ${hour < 12 ? 'AM' : 'PM'}`;
}
/** Resolve wall-clock time in the chosen zone, including its offset on that date. */
function scheduledInstant(key: string, minutes: number, timezone: string) {
  const wall = Date.parse(`${key}T00:00:00Z`) + minutes * 60000;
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
          <LoadFailure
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
  const [timezone, setTimezone] = useState(() => {
    const zones = Object.values(ZONES).flat();
    const preferred = booking?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    return zones.includes(preferred) ? preferred : 'America/New_York';
  });
  const [platform, setPlatform] = useState<MeetingProvider | null>((PLATFORMS.find((entry) => entry.id === booking?.provider)?.id) ?? null);
  const [day, setDay] = useState<string | null>(booking?.scheduledAt ? dateKey(new Date(booking.scheduledAt), timezone) : null);
  const [minutes, setMinutes] = useState<number | null>(booking?.scheduledAt ? localMinutes(new Date(booking.scheduledAt), timezone) : null);
  const zoneOffsets = useMemo(() => {
    const at = day ? scheduledInstant(day, minutes ?? 720, timezone) : now;
    return Object.fromEntries(Object.values(ZONES).flat().map(zone => {
      const parts = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(at);
      const offset = parts.find(part => part.type === 'timeZoneName')!.value.replace('GMT', 'UTC');
      return [zone, offset];
    }));
  }, [day, minutes, timezone, now]);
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
  const bookedMinutes = booking?.scheduledAt ? localMinutes(new Date(booking.scheduledAt), timezone) : null;
  const timeChanged = live && (day !== bookedDay || minutes !== bookedMinutes);
  const days = useMemo(() => {
    const today = new Date(`${dateKey(now, timezone)}T12:00:00Z`);
    return Array.from({ length:14 }, (_, index) => {
      const at = new Date(today); at.setUTCDate(at.getUTCDate() + index + 1);
      const key = at.toISOString().slice(0,10);
      return { key, label:index === 0 ? 'Tomorrow' : dateLabel(key) };
    });
  }, [now, timezone]);

  async function save(selectedPlatform: MeetingProvider, selectedDay: string, selectedMinutes: number) {
    if (disabled) return false;
    if (saving.current) return saving.current;
    setBusy(true); setFailure(null);
    const at = scheduledInstant(selectedDay, selectedMinutes, timezone);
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
  function pickMinutes(value: string | null) {
    setMinutes(value === null ? null : Number(value)); setFailure(null);
  }
  async function next() {
    if (saving.current) { if (!await saving.current) return; }
    // The optional interview can be skipped only when nothing is selected.
    // Any partial selection must be completed before saving or navigating.
    else if (!locked && (platform !== null || day !== null || minutes !== null) && (!platform || day === null || minutes === null)) {
      const missing = [!platform && 'a meeting platform', day === null && 'a day', minutes === null && 'a time'].filter(Boolean);
      setNeedPlatform(!platform);
      setFailure(`Choose ${missing.join(' and ')} before continuing.`);
      return;
    }
    else if (!locked && (!live || timeChanged)) {
      if (platform && day && minutes !== null && !await save(platform, day, minutes)) return;
    }
    leaveToPage(fromReview ? backPage : 'story', 1);
  }
  const dateOptions = days.map((entry) => ({ value:entry.key, label:entry.label, accessibleLabel:dateLabel(entry.key) }));
  const times = [...new Set([...SLOT_MINUTES, ...[minutes, bookedMinutes].filter((v): v is number => v !== null)])].sort((a,b)=>a-b);
  function changeZone(zone:string) {
    if (day && minutes !== null) {
      const instant = live && !timeChanged && booking?.scheduledAt ? new Date(booking.scheduledAt) : scheduledInstant(day,minutes,timezone);
      setDay(dateKey(instant,zone));
      setMinutes(localMinutes(instant,zone));
    }
    setTimezone(zone);
    setFailure(null);
  }
  // Keep the saved row in place while scrolling away from it, including dates
  // outside the current two-week window. Removing it would shift every slot.
  if (bookedDay && !dateOptions.some((entry) => entry.value === bookedDay)) dateOptions.unshift({ value:bookedDay, label:dateLabel(bookedDay), accessibleLabel:dateLabel(bookedDay) });
  if (day && !dateOptions.some(entry => entry.value === day)) dateOptions.push({ value:day, label:dateLabel(day), accessibleLabel:dateLabel(day) });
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
              const zoneSelect = <select aria-label="Interview timezone" value={timezone} disabled={busy} onChange={event => changeZone(event.target.value)}>
                {Object.entries(ZONES).map(([country,zones]) => <optgroup key={country} label={country}>
                  {zones.map(zone => <option key={zone} value={zone}>{zoneName(zone)} ({zoneOffsets[zone]})</option>)}
                </optgroup>)}
              </select>;
              if (!phone) return <>{durationSelect}{zoneSelect}</>;
              // Phones: each shows its value with the chevron right beside it,
              // and the native select lies invisible over the pair, so a tap
              // still opens the iPhone's own picker.
              const chevron = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>;
              return <>
                <label className="ff-interview__picker"><span>{duration} min</span>{chevron}{durationSelect}</label>
                <label className="ff-interview__picker"><span>{zoneName(timezone)}</span>{chevron}{zoneSelect}</label>
              </>;
            })()}
          </div>
          <div className="ff-interview__wheels">
            <div className="ff-interview__selection" aria-hidden="true" />
            <InterviewWheel label="Pick a date" options={dateOptions} value={day} disabled={disabled} onChange={pickDay} />
            <InterviewWheel label="Pick a time" options={times.map((value) => ({ value:String(value), label:timeLabel(value) }))} value={minutes === null ? null : String(minutes)} disabled={disabled} onChange={pickMinutes} />
          </div>
        </div>
      </div>
      <div className="ff-interview__status" role="status" aria-live="polite">
        {busy ? 'Saving your time...' : failure ? failure : locked ? 'Your listing fee is paid, so your interview selection is locked.' : timeChanged ? 'New time selected. Press Next to save.' : live ? booking?.status === 'confirmed' ? 'Your interview is confirmed.' : 'Time selected. Awaiting confirmation.' : ''}
        {failure && platform && day && minutes !== null && <button type="button" onClick={() => void save(platform,day,minutes)}>Try again</button>}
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

/** Same calendar and local clock as the interview. Only server-offered UTC instants are bookable. */
export function DemoCalendar({ slots, service, busy, error, back, confirm, reload, reschedule }: {
  slots:string[]; service:string; busy:boolean; error:string; back:()=>void;
  confirm:(slot:string,service:string)=>void; reload:()=>void; reschedule:boolean;
}) {
  const phone = usePhoneLayout();
  const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [zone, setZone] = useState(local);
  const [platform, setPlatform] = useState(service);
  const [day, setDay] = useState<string|null>(null);
  const [slot, setSlot] = useState<string|null>(null);
  const zones = Array.from(new Set([local, ...Object.values(ZONES).flat()]));
  const days = [...new Set(slots.map(value=>dateKey(new Date(value),zone)))];
  const available = slots.filter(value=>dateKey(new Date(value),zone)===day);
  const title = reschedule ? 'Reschedule product demo' : 'Book Product Demo';
  const picker = <select aria-label="Demo time zone" value={zone} disabled={busy} onChange={e=>{
    const next=e.target.value;
    setZone(next);setDay(slot ? dateKey(new Date(slot),next) : null);
  }}>{zones.map(id=><option key={id} value={id}>{id.replaceAll('_',' ')}</option>)}</select>;
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>stageRelayIn(root.current,1,['head','hint','cta']),[]);
  return <div className="ff-interview" ref={root}>
    <FlowPageHeader as="header" className="ff-interview__top">
      <img src="/assets/proovd-logo.svg" alt="Proovd"/>
      <HelpDrawer pageId="interview" param="" topicOverride={{title,body:"Start on the live site. Show the full address and run customer tasks chosen by the reviewer. A demo earns no interview discount."}} trigger={<button type="button" className="ff-interview__help">Help</button>} />
    </FlowPageHeader>
    <div className="ff-interview__content">
      <h1 data-stage-anim="head">{title}</h1>
      <div className="ff-interview__scheduler">
        <div className="ff-interview__platforms" role="group" aria-label="Choose how to meet">
          {PLATFORMS.map(p=><button key={p.id} type="button" title={p.label} aria-label={p.label} aria-pressed={platform===p.label} disabled={busy} onClick={()=>setPlatform(p.label)}><PlatformIcon kind={p.icon}/></button>)}
        </div>
        <div className="ff-interview__calendar" data-stage-anim="hint">
          <div className="ff-interview__settings">
            <span>30 min</span>
            {phone ? <label className="ff-interview__picker"><span>{zoneName(zone)}</span>{picker}</label> : picker}
          </div>
          <div className="ff-interview__wheels">
            <div className="ff-interview__selection" aria-hidden="true" />
            <InterviewWheel label="Pick a date" options={days.map(value=>({value,label:dateLabel(value)}))} value={day} disabled={busy} onChange={value=>{setDay(value); if(value!==day)setSlot(null)}}/>
            <InterviewWheel label="Pick a time" options={available.map(value=>({value,label:timeLabel(localMinutes(new Date(value),zone))}))} value={slot} disabled={!day||busy} onChange={setSlot}/>
          </div>
        </div>
      </div>
      <div className="ff-interview__status" role={error?'alert':'status'}>
        {error || (!slots.length ? "No appointments are available." : !platform ? "Choose how to meet." : slot ? platform + " · " + new Date(slot).toLocaleString(undefined,{timeZone:zone,dateStyle:"medium",timeStyle:"short"}) : "Choose a date and time.")}
        {(error || !slots.length) && <button type="button" onClick={reload}>Refresh times</button>}
      </div>
      <button type="button" className="ff-interview__next" disabled={busy || !slot || !platform} onClick={()=>slot && confirm(slot,platform)}>{busy?'Booking...':reschedule?'Confirm new time':'Book demo'}</button>
    </div>
    <FlowBackButton type="button" className="ff-interview__back" disabled={busy} onClick={back}>Back</FlowBackButton>
  </div>;
}
