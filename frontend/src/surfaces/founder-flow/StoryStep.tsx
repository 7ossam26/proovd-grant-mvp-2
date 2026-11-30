import { usePhoneLayout } from './usePhoneLayout.js';
import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
/** Responsive Story screen; existing autosave and speech/recording engines. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { VoiceAnswerNotes } from './VoiceAnswerNotes.js';
import { PositioningMicIcon } from './PositioningMicIcon.js';
import { ScrollMark } from './ScrollMark.js';
import { useParams, useSearchParams } from 'react-router';
import { founderAnswerNext, founderAnswerPrevious } from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { NO_ACTION, LoadFailure } from '../../components/index.js';
import { recIntro, sayHandoff, stageRelayIn } from '../../components/anim.js';
import { describeSaveState } from '../../lib/autosave.js';
import { transcribeStory, type WorkspaceState } from '../founder/api.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import { bonusReturn } from './bonusReturn.js';
import { speechSupported, startSpeech, type SpeechSession } from './speech.js';
import { useSetupWorkspace, type SetupWorkspace } from './useSetup.js';
import { DiscountPill } from './DiscountPill.js';
import { startVoiceMeter } from './voice-meter.js';
import './story.css';

const RELAY = ['pill', 'head', 'panel', 'cta'] as const;

const WAVE = Array.from({ length:72 }, (_, index) => index);

function clock(seconds: number): string {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function StoryStep() {
  const { campaignId = '' } = useParams();
  const setup = useSetupWorkspace(campaignId);

  if (setup.failure) {
    return (
      <FlowPage pageId="story" param={campaignId}>
        <div className="ff-story__failure">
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
    return <SurfaceLoading subject="your story" reference="Your campaign" />;
  }

  return (
    <FlowPage pageId="story" param={campaignId}>
      <StoryScreen campaignId={campaignId} setup={{ ...setup, state: setup.state }} />
    </FlowPage>
  );
}

type Phase = 'idle' | 'arming' | 'live' | 'paused' | 'working';

type Engine = 'speech' | 'port';

const REFUSAL: Record<string, string> = {
  denied:
    'Your browser blocked the microphone, so nothing was recorded. Allow it in the address bar to try again — or type your story instead, it is the same box either way.',
  no_microphone:
    'We could not reach a microphone, so nothing was recorded. Type your story instead — it is the same box either way.',
  unavailable:
    'Dictation stopped and nothing more was recorded. Anything already written down is still there — carry on typing, it is the same box either way.',
};

function StoryScreen({
  campaignId,
  setup,
}: {
  campaignId: string;
  setup: SetupWorkspace & { state: WorkspaceState };
}) {
  const { leaveToPage } = useFlowNav();
  const [params] = useSearchParams();
  const { fromReview, backPage } = bonusReturn(params);

  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  const { state, autosave } = setup;

  const [answer, setAnswer] = useState(state.story.text ?? '');
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseNow = useRef(phase);
  phaseNow.current = phase;
  const [celebration, setCelebration] = useState(0);
  const celebrated = useRef(false);
  const [seconds, setSeconds] = useState(0);

  const [attempt, setAttempt] = useState(0);

  const [session, setSession] = useState(0);
  const [alert, setAlert] = useState<string | null>(null);

  const recorder = useRef<{ media: MediaRecorder; drop: boolean } | null>(null);
  const chunks = useRef<Blob[]>([]);

  const speech = useRef<SpeechSession | null>(null);
  const base = useRef('');
  const engine = useRef<Engine>('speech');

  const [speechReady] = useState(speechSupported);

  const granted = useRef(false);
  useEffect(() => {
    const permissions = navigator.permissions as Permissions | undefined;
    if (!permissions?.query) return;
    let cancelled = false;
    permissions

      .query({ name: 'microphone' as PermissionName })
      .then((result) => {
        if (cancelled) return;
        granted.current = result.state === 'granted';
        result.onchange = () => {
          granted.current = result.state === 'granted';
        };
      })
      .catch(() => {

      });
    return () => {
      cancelled = true;
    };
  }, []);

  const latest = useRef(answer);
  latest.current = answer;

  const phone = usePhoneLayout();
  const [noteOrigin, setNoteOrigin] = useState<DOMRect | null>(null);
  const [noteDictation, setNoteDictation] = useState(false);
  function openNotes(dictate = false) {
    if (state.listingPaid) return;
    const panel = root.current?.querySelector('.ff-story-v2__panel');
    if (panel) { setNoteDictation(dictate); setNoteOrigin(panel.getBoundingClientRect()); }
  }
  useLayoutEffect(() => { if (!phone) return stageRelayIn(root.current, direction.current ?? 1, RELAY); }, [phone]);

  useLayoutEffect(() => {
    if (session === 0) return;
    return recIntro(root.current);
  }, [session]);

  useEffect(() => {
    if (phase !== 'live') return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    return () => {
      recorder.current?.media.stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      speech.current?.abandon();
      speech.current = null;
    };
  }, []);

  const status = describeSaveState(autosave.state);
  const locked = state.listingPaid;
  const dictation = state.transcription;

  const portReady = !dictation || dictation.available;

  const canDictate = !locked && (speechReady || portReady);
  const recording = phase === 'live' || phase === 'paused';
  useEffect(() => {
    if (!recording || !root.current) return;
    return startVoiceMeter(Array.from(root.current.querySelectorAll<HTMLElement>('[data-voice-wave]')), () => phaseNow.current !== 'live', recorder.current?.media.stream);
  }, [recording, session]);
  useEffect(() => {
    if (autosave.state.status === 'saved' && answer.trim() && !celebrated.current) {
      celebrated.current = true;
      setCelebration((value) => value + 1);
    }
  }, [autosave.state.status, answer]);

  const previous = founderAnswerPrevious('story');
  const next = founderAnswerNext('story');
  const backId = fromReview ? backPage : (previous?.pageId ?? 'last-look');
  const forwardId = fromReview ? backPage : (next?.pageId ?? 'last-look');

  function change(nextText: string) {
    setAnswer(nextText);
    autosave.queue({ storyText: nextText });
  }

  function write(nextText: string) {
    latest.current = nextText;
    change(nextText);
    window.requestAnimationFrame(() => {
      const el = field.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  function append(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const head = latest.current.trimEnd();
    write(head ? head + ' ' + trimmed : trimmed);
  }

  function say() {
    if (phone) { openNotes(true); return; }
    if (phase !== 'idle' || !canDictate) return;
    beginHandoff();
  }

  function beginHandoff() {
    setAlert(null);
    setPhase('arming');
    base.current = latest.current;
    engine.current = speechReady ? 'speech' : 'port';
    if (engine.current === 'speech') {

      const armed = startLiveRun();
      if (armed) sayHandoff(root.current, armed);
      return;
    }
    startPortRun();
  }

  function toIdle() {
    setAttempt((n) => n + 1);
    setPhase('idle');
  }

  function enterRecording() {
    setSeconds(0);
    setSession((n) => n + 1);
    setPhase('live');
  }

  function startLiveRun(): (() => void) | null {

    let animated = false;

    let open = granted.current;
    let entered = false;
    let fallback = 0;

    const enter = () => {
      if (entered || !animated || !open || !mine()) return;
      entered = true;
      window.clearTimeout(fallback);
      enterRecording();
    };

    let self: SpeechSession | null = null;
    const mine = () => self !== null && speech.current === self;

    const live = startSpeech({
      onListening: () => {
        open = true;
        enter();
      },
      onText: (heard) => {
        if (!mine()) return;
        const nextText = heard
          ? base.current
            ? base.current + ' ' + heard
            : heard
          : base.current;
        write(nextText);
      },
      onRefused: (reason) => {
        if (!mine()) return;
        speech.current = null;
        toIdle();
        setAlert(REFUSAL[reason] ?? REFUSAL.unavailable!);
      },
      onEnded: () => {
        if (!mine()) return;
        speech.current = null;
        toIdle();
      },
    });

    if (!live) {

      if (portReady) {
        engine.current = 'port';
        startPortRun();
        return null;
      }
      toIdle();
      setAlert(REFUSAL.unavailable!);
      return null;
    }
    self = live;
    speech.current = live;

    return () => {
      animated = true;
      enter();

      fallback = window.setTimeout(() => {
        if (entered || !mine()) return;
        open = true;
        enter();
      }, 1200);
    };
  }

  function startPortRun() {

    let pending: Promise<MediaStream | null> | null = null;
    const acquire = () => {
      pending ??= navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream): MediaStream | null => stream)
        .catch(() => null);
      return pending;
    };

    sayHandoff(root.current, () => {
      void acquire().then((stream) => {
        if (!stream) {
          toIdle();
          setAlert(REFUSAL.denied!);
          return;
        }
        const media = new MediaRecorder(stream);
        const own = { media, drop: false };
        chunks.current = [];
        media.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.current.push(event.data);
        };
        media.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          const parts = chunks.current;
          chunks.current = [];
          if (recorder.current === own) recorder.current = null;
          if (own.drop) return;
          const blob = new Blob(parts, { type: media.mimeType || 'audio/webm' });
          setPhase('working');
          void transcribeStory(campaignId, blob)
            .then(({ text }) => append(text))
            .catch(() =>
              setAlert(
                'We could not turn that recording into words, so nothing was added. Type your story instead — it is the same box either way.',
              ),
            )
            .finally(toIdle);
        };
        recorder.current = own;
        media.start();
        enterRecording();
      });
    });

    void acquire();
  }

  function pauseToggle() {
    if (engine.current === 'speech') {
      const live = speech.current;
      if (!live) return;
      if (phase === 'live') {
        live.pause();
        setPhase('paused');
      } else if (phase === 'paused') {
        live.resume();
        setPhase('live');
      }
      return;
    }
    const media = recorder.current?.media;
    if (!media) return;
    if (phase === 'live') {
      media.pause();
      setPhase('paused');
    } else if (phase === 'paused') {
      media.resume();
      setPhase('live');
    }
  }

  function done() {
    if (engine.current === 'speech') {
      speech.current?.stop();
      return;
    }
    const own = recorder.current;
    if (!own) return;
    own.drop = false;
    own.media.stop();
  }

  function retry() {
    if (engine.current === 'speech') {
      speech.current?.abandon();
      speech.current = null;
      write(base.current);
    } else {
      const own = recorder.current;
      if (own) {
        own.drop = true;
        own.media.stop();
      }
      recorder.current = null;
    }
    setPhase('idle');
    setAttempt((n) => n + 1);
    setSeconds(0);

    window.requestAnimationFrame(() => beginHandoff());
  }

  function forward() {
    if (engine.current === 'speech') speech.current?.abandon();
    else if (recorder.current) {
      recorder.current.drop = true;
      recorder.current.media.stop();
    }
    void autosave.flush().finally(() => leaveToPage(forwardId, 1));
  }

  const backTitle = fromReview ? 'Last look' : 'Your interview';
  return <div className="ff-story-v2" ref={root} data-recording={recording || undefined}>
    <FlowPageHeader as="header" className="ff-story-v2__top">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <HelpDrawer pageId="story" param={campaignId} trigger={<button type="button" className="ff-story-v2__help">Help</button>} />
    </FlowPageHeader>
    <div className="ff-story-v2__stage">
      <div className="ff-story-v2__col" data-kb-group data-kb-anchor>

        <FlowHeading guides={5} discount={<div className="ff-story-v2__discount" hidden={!state.story.text?.trim() && !celebration}><DiscountPill fee={state.fee} item="story" className="ff-story-v2__pill" celebration={celebration} /></div>}><h1 data-stage-anim="head" data-prob-part="head">We want to know your Story</h1></FlowHeading>
        <div className="ff-story-v2__panel" data-prob-part="panel" data-guide-reveal data-stage-anim="panel" data-rec={recording ? 'on' : undefined}>
          <textarea ref={field} className="ff-story-v2__field" data-slim-scroll="1" aria-label="Your story" placeholder="So it all started when..." value={answer} readOnly={locked || recording || phone}
            onPointerDown={event => { if (phone && !locked && !recording) { event.preventDefault(); openNotes(); } }}
            onFocus={() => { if (phone && !locked && !recording) openNotes(); }}
            onChange={(event) => change(event.target.value)} />
          <ScrollMark field={field} value={answer} />
          {recording ? <>
            <div className="ff-story-v2__overlay" aria-hidden="true">
              <div className="ff-story-v2__wave">{WAVE.map((index) => <span key={index} className="ff-story-v2__bar" data-voice-wave="1" />)}</div>
              <span className="ff-story-v2__level">{phase === 'paused' ? 'PAUSED' : 'LISTENING'} — {clock(seconds)}</span>
            </div>
            <div className="ff-story-v2__rec" data-rec-row="1">
              <div className="ff-story-v2__ctl"><button type="button" aria-label={phase === 'paused' ? 'Resume' : 'Pause'} onClick={pauseToggle}>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{phase === 'paused' ? <path d="M8 5l11 7-11 7z" /> : <><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></>}</svg>
              </button><span>{phase === 'paused' ? 'Resume' : 'Pause'}</span></div>
              <div className="ff-story-v2__ctl"><button type="button" className="ff-story-v2__done" aria-label="Done" onClick={done}><svg viewBox="0 0 64 54" fill="currentColor" aria-hidden="true"><path d="M51.831 0L63.176 11.345L21.3447 53.2301L0 31.2893L9.19771 22.8065L21.3447 34.053L51.831 0Z" /></svg></button><span>Done</span></div>
              <div className="ff-story-v2__ctl"><button type="button" aria-label="Retry" onClick={retry}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M19 11a7 7 0 1 0-7 8h7m-4-4 4 4-4 4" /></svg></button><span>Retry</span></div>
            </div>
          </> : (canDictate || phone && !locked) ? <div className="ff-story-v2__mic-row" data-say-row="1" key={attempt}>
            <button type="button" className="ff-story-v2__say" aria-label={phase === 'working' ? 'Transcribing your story' : 'Say it instead'} data-say-btn="1" disabled={phase !== 'idle'} onClick={say}>
              {phone ? <PositioningMicIcon /> : <svg viewBox="0 0 30 45" fill="currentColor" aria-hidden="true"><rect x="7" y="1" width="16" height="29" rx="8" /><path d="M3 19v5a12 12 0 0 0 24 0v-5h-2v5a10 10 0 0 1-20 0v-5zM14 36h2v7h-2zM5 42h20v2H5z" /></svg>}
            </button>
          </div> : null}
        </div>
        {!recording && <button type="button" className="ff-story-v2__next" data-prob-part="cta" data-guide-reveal data-stage-anim="cta" data-say-next="1" aria-label={fromReview ? 'Next – back to Last look' : 'Next – your socials'} disabled={phase !== 'idle'} onClick={forward}>{phase === 'working' ? 'Working…' : 'Next'}</button>}
        <div className="ff-story-v2__sub" data-guide-reveal>
          {locked && <p>Your listing fee is paid, so this answer and the fee it earned are locked. You can read your story here; changing it is a support request.</p>}
          <p className="ff-story-v2__status" role="status" aria-live="polite" data-state={phase === 'working' ? 'working' : autosave.state.status === 'failed' ? 'failed' : 'quiet'}>{phase === 'working' ? 'Turning your recording into words.' : status}</p>
          {alert && <p role="alert">{alert}</p>}
        </div>
      </div>
    </div>
    <FlowBackButton type="button" className="ff-story-v2__back" aria-label={`Back to ${backTitle}`} onClick={() => leaveToPage(backId, -1)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg>Back</FlowBackButton>
    {phone && noteOrigin && root.current && createPortal(
      <VoiceAnswerNotes value={answer} onChange={write} onDone={() => setNoteOrigin(null)}
        review={root.current} origin={noteOrigin} label="Your story" placeholder="So it all started when..."
        transcribe={audio => transcribeStory(campaignId, audio)} portReady={portReady}
        startDictation={noteDictation}
        previewMic={/^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)$/.test(window.location.hostname)} />,
      document.body,
    )}
  </div>;
}
