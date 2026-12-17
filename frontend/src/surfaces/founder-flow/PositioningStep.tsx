import { FlowBackButton, FlowPageHeader } from './FlowMobileChrome.js';
/** Competitor positioning: responsive reference layout with existing autosave and dictation. */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { PositioningNotes } from './PositioningNotes.js';
import { PositioningMicIcon } from './PositioningMicIcon.js';
import { PositioningRecordingControls } from './PositioningRecordingControls.js';
import { ScrollMark } from './ScrollMark.js';
import { usePhoneLayout } from './usePhoneLayout.js';
import './problem-review.css';
import { Link, useParams } from 'react-router';
import {
  VETTING_STEPS,
  founderFlowPage,
  founderFlowPath,
} from '@proovd/shared';
import { SurfaceLoading } from '../../features/public/states.js';
import { recEnter, recHandoff, recIntro, recOutro, sayReturn, stageRelayIn } from '../../components/anim.js';
import { describeSaveState } from '../../lib/autosave.js';
import { useAutosave } from '../../lib/useAutosave.js';
import { invalidateSession, readSession } from '../../lib/session.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import {
  DraftRequestError,
  fetchVetting,
  saveVetting,
  submitVetting,
  transcribeAudio,
  type VettingPatch,
  type VettingState,
} from '../draft/api.js';
import { FlowPage, HelpDrawer, flowDirection, useFlowNav } from './FlowPage.js';
import './positioning.css';
import { speechSupported, startSpeech, type SpeechSession } from './speech.js';
import { closeVoiceMeter, startVoiceMeter, wakeVoiceMeter, warmVoiceMeter } from './voice-meter.js';

/** The recording view's entrance (recEnter's waveform, 0.42s) plays before the
 *  voice meter connects, so nothing else runs on the main thread under it. */
const METER_AFTER_ENTRANCE_MS = 480;
/** How long after arrival the page warms the meter's audio engine. */
const METER_WARM_AFTER_MS = 2500;

const STEP = VETTING_STEPS.find((step) => step.id === 'competition')!;

/** The two answers this screen depends on, and the page that owns each. */
const EARLIER = [
  { key: 'problem' as const, pageId: 'problem' },
  { key: 'solution' as const, pageId: 'solution' },
];

const RELAY = ['head', 'panel', 'cta'] as const;

const WAVE = Array.from({ length: 72 }, (_, index) => index);

/** `cTime`, verbatim: `Math.floor(s/60)+':'+String(s%60).padStart(2,'0')`. */
function clock(seconds: number): string {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

/**
 * A server refusal, said in full.
 *
 * The three parts are three different facts and only the last two are any use:
 * the title names the act that failed, `whatHappened` says why, and `next` says
 * what to do about it — §27.1's first two questions and its fifth. Rendering
 * the title alone is how a screen comes to report `That was not submitted` at
 * somebody while holding the sentence that would have unstuck them.
 */
function refusalText(error: unknown): string {
  const fallback = 'That did not go through. Everything you have written is saved.';
  if (!(error instanceof DraftRequestError)) {
    return error instanceof Error && error.message ? error.message : fallback;
  }
  const parts = [
    error.detail.title,
    error.detail.whatHappened,
    error.detail.next,
  ].filter((part): part is string => typeof part === 'string' && part.trim() !== '');
  return parts.length ? parts.join(' ') : fallback;
}

export function PositioningStep() {
  const { token = '' } = useParams();
  const [loaded, setLoaded] = useState<VettingState | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchVetting(token)
      .then((state) => {
        if (!cancelled) setLoaded(state);
      })
      .catch(() => {
        if (!cancelled) setUnavailable(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (unavailable) return <LinkUnavailable />;
  if (!loaded) return <SurfaceLoading subject="your answers" reference="Your invitation link" />;

  return (
    <FlowPage pageId="positioning" param={token}>
      <CompetScreen token={token} loaded={loaded} />
    </FlowPage>
  );
}

/** Where the recorder is. `arming` keeps the say-row on screen while the
 *  browser asks for the microphone, so the handoff and the permission prompt
 *  can run at the same time without either waiting for the other.
 *
 *  `working` belongs to the port engine alone — it is the wait while a finished
 *  recording is transcribed. The live engine has already written the words by
 *  the time `Done` is pressed, so it goes straight back to `idle`. */
type Phase = 'idle' | 'arming' | 'live' | 'paused' | 'working';

/**
 * Which of the two dictation engines a recording is running on.
 *
 *  `speech` — the browser's own recognition. Words arrive while somebody
 *             speaks, which is the reference's behaviour.
 *  `port`   — `POST /transcribe`. One recording in, one transcript out.
 *
 * Chosen per recording rather than once for the page, so a browser that has
 * both keeps the live one and a browser that has neither never shows the
 * microphone at all.
 */
type Engine = 'speech' | 'port';

/** What a refusal sounds like to somebody who has just pressed record. Every
 *  one of them ends the same way, because the answer is always the same: the
 *  box below is still there and still theirs. */
const REFUSAL: Record<string, string> = {
  denied:
    'Your browser blocked the microphone, so nothing was recorded. Allow it in the address bar to try again — or type your answer instead, it is the same box either way.',
  no_microphone:
    'We could not reach a microphone, so nothing was recorded. Type your answer instead — it is the same box either way.',
  unavailable:
    'Dictation stopped and nothing more was recorded. Anything already written down is still there — carry on typing, it is the same box either way.',
};

type PilotPositionProps = {
  title:string; initial:string; busy:boolean; error:string; correction?:string;
  change:(answer:string)=>void; confirm:(answer:string)=>Promise<void>;
  edit:(step:string)=>void;
};
export function PilotPositioning(props:PilotPositionProps) {
  return <CompetScreen token="" pilot={props} loaded={{
    competition:props.initial,completeness:{problem:true,solution:true,competition:!!props.initial},
    transcription:{available:false,absentBecause:'Use browser dictation or type your answer.'}
  }}/>;
}
function CompetScreen({ token, loaded, pilot }: { token: string; loaded: Pick<VettingState,'competition'|'completeness'|'transcription'>; pilot?:PilotPositionProps }) {
  const { leave } = useFlowNav();
  const root = useRef<HTMLDivElement>(null);

  const field = useRef<HTMLTextAreaElement>(null);
  const phone = usePhoneLayout();
  const [noteOrigin, setNoteOrigin] = useState<DOMRect | null>(null);
  const [noteDictation, setNoteDictation] = useState(false);
  function openNotes(dictate = false) {
    const panel = root.current?.querySelector('.ff-position__panel');
    if (panel) { setNoteDictation(dictate); setNoteOrigin(panel.getBoundingClientRect()); }
  }
  const transcript = useRef<HTMLDivElement>(null);
  /** The first empty earlier answer's link — where `Next` puts focus. */
  const missingLink = useRef<HTMLAnchorElement>(null);

  // Read once, during the first render: `FlowPage` resets the module value in
  // its own layout effect, and a later re-render would read the reset.
  const direction = useRef<1 | -1 | null>(null);
  if (direction.current === null) direction.current = flowDirection();

  const [answer, setAnswer] = useState(loaded.competition ?? '');
  const [interim, setInterim] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const phaseNow = useRef(phase);
  phaseNow.current = phase;
  const [seconds, setSeconds] = useState(0);
  /** Bumped whenever the say-row must come back with no GSAP left on it. */
  const [attempt, setAttempt] = useState(0);
  /** Bumped for each recording, so `recIntro` runs once per session and not on
   *  every pause. */
  const [session, setSession] = useState(0);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState<string | null>(null);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  /**
   * The live recorder, and whether the audio it is holding is wanted.
   *
   * `drop` lives on the SESSION rather than in a ref of its own, and that is a
   * real bug fixed rather than a preference: `MediaRecorder.stop()` fires
   * `onstop` as a task, and `retry` schedules the next recording on the very
   * next frame. With one shared flag the new session could clear it before the
   * old session's `onstop` had read it — and the recording a person had just
   * discarded would be transcribed and appended anyway, which is the exact
   * opposite of what they pressed. Each `onstop` closes over its own object.
   */
  const recorder = useRef<{ media: MediaRecorder; drop: boolean } | null>(null);
  const chunks = useRef<Blob[]>([]);

  /** The live engine's session, and the text the box held when it began.
   *
   *  `base` is what makes `Retry` exact. `speech.ts` reports everything heard
   *  so far rather than a delta, so the box is always `base + heard` — and
   *  throwing a recording away is writing `base` back, which cannot take a
   *  word the Founder typed with it. */
  const speech = useRef<SpeechSession | null>(null);
  const base = useRef('');
  const engine = useRef<Engine>('speech');

  /** Decided once. A browser does not grow the API mid-session, and asking on
   *  every render would run a `window` lookup inside the recording loop. */
  const [speechReady] = useState(speechSupported);

  /**
   * Whether the microphone permission is ALREADY granted, asked once on mount.
   *
   * It decides how long the handoff waits, and both answers are right for their
   * own case. Granted: the microphone opens in a few tens of milliseconds, so
   * the controls appear the instant the animation ends — the reference's own
   * timing, with no dead beat. Not granted (or unknown): a permission prompt is
   * about to appear and may sit there for as long as somebody takes to read it,
   * so the controls wait for the microphone to actually open. `LISTENING —
   * 0:04` counting up behind an unanswered dialogue box would be the §1.4
   * failure on the one line whose whole job is to say what is happening.
   */
  const granted = useRef(false);
  useEffect(() => {
    const permissions = navigator.permissions as Permissions | undefined;
    if (!permissions?.query) return;
    let cancelled = false;
    permissions
      // `microphone` is not in the standard `PermissionName` union, and asking
      // for it throws on a browser that does not know it — hence both the cast
      // and the catch.
      .query({ name: 'microphone' as PermissionName })
      .then((result) => {
        if (cancelled) return;
        granted.current = result.state === 'granted';
        result.onchange = () => {
          granted.current = result.state === 'granted';
        };
      })
      .catch(() => {
        // Unknowable here. Treated as not granted, which waits — the safe side.
      });
    return () => {
      cancelled = true;
    };
  }, []);
  /** The live answer, for the recorder callbacks, which close over their own
   *  render's `answer` otherwise and would append onto a stale copy. */
  const latest = useRef(answer);
  latest.current = answer;

  const autosave = useAutosave<VettingPatch>(
    useCallback((patch: VettingPatch) => saveVetting(token, patch), [token]),
  );

  // The phone's bookshelf coordinates headline → book → form as one entrance.
  useLayoutEffect(() => {
    if (!phone) return stageRelayIn(root.current, direction.current ?? 1, RELAY);
  }, [phone]);

  // The recording controls and the waveform announce themselves — once per
  // recording, after the row has mounted — and the waveform then stays alive
  // until the row goes. The teardown is what stops an infinite tween outliving
  // its element.
  useLayoutEffect(() => {
    if (session === 0) return;
    const controls = recIntro(root.current);
    const view = recEnter(root.current);
    return () => {
      controls();
      view();
    };
  }, [session]);

  /** Done is pressed: the recording view is leaving (`recOutro`). */
  const leaving = useRef(false);
  /** The say-row's next mount follows a recording and gets `sayReturn`. */
  const returning = useRef(false);
  /** Done gave the screen back before the live engine reported its end. */
  const handedBack = useRef(false);

  // `tickSecs`: one second at a time, and a pause holds the number where it is.
  useEffect(() => {
    if (phase !== 'live') return;
    const id = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  // Nothing keeps a microphone open past this page — on either engine.
  useEffect(() => {
    return () => {
      recorder.current?.media.stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      speech.current?.abandon();
      speech.current = null;
    };
  }, []);

  const status = describeSaveState(autosave.state);
  const missing = EARLIER.filter((entry) => !loaded.completeness[entry.key]);
  /**
   * The first earlier answer that is still empty, if any.
   *
   * §9 submits all three together and `submitVetting` refuses a short set by
   * name, so while one of these is empty there is nothing this screen can
   * submit — and the one direction that still carries the flow forward is the
   * screen that owns the empty one. `Next` goes there.
   */
  const nextMissing = missing[0] ?? null;
  const dictation = loaded.transcription;
  /** The port, as the vetting read reports it. Absent means an older payload,
   *  which is treated as configured — the request is the thing that decides. */
  const portReady = !dictation || dictation.available;
  /** The microphone is offered when EITHER engine can run. Gating it on the
   *  port alone hid the entire recording state on every deployment where
   *  transcription is unconfigured, which is this one. */
  const canDictate = speechReady || portReady;
  const recording = phase === 'live' || phase === 'paused';
  // The first frame without the recording view: the microphone and Next come
  // back (once — the port engine mounts the row again when its words land).
  useLayoutEffect(() => {
    if (recording || !returning.current) return;
    returning.current = false;
    sayReturn(root.current);
  }, [recording, attempt]);
  useEffect(() => {
    if (!recording || !root.current) return;
    const bars = Array.from(root.current.querySelectorAll<HTMLElement>('[data-voice-wave]'));
    return startVoiceMeter(bars, () => phaseNow.current !== 'live', recorder.current?.media.stream, { delayMs: METER_AFTER_ENTRANCE_MS });
  }, [recording, session]);
  // The meter's audio engine is started while the page is still (2026-11-17):
  // the first one in a page holds the main thread for ~290ms (voice-meter.ts),
  // and it used to start in the middle of the hand-off, which then froze and
  // jumped. Once the arrival has played and the browser is idle, unless the
  // box is being typed in (a held keystroke would show it); sooner if the
  // microphone is pointed at, focused or pressed (its own handlers below).
  useEffect(() => {
    if (phone || !canDictate) return;
    let idle = 0;
    const warmIfStill = () => {
      if (document.activeElement !== field.current) warmVoiceMeter();
    };
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(warmIfStill, { timeout: 2000 });
      else warmIfStill();
    }, METER_WARM_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      if (idle) window.cancelIdleCallback?.(idle);
    };
  }, [canDictate, phone]);
  useEffect(() => closeVoiceMeter, []);
  useLayoutEffect(() => {
    const el = transcript.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [answer, recording]);

  function change(next: string) {
    setAnswer(next);
    if (pilot) pilot.change(next);
    else autosave.queue({ competition: next });
  }

  /**
   * `change`, plus the two things dictation needs on top of typing.
   *
   * The caller's own copy of the answer moves with it, because a recognition
   * callback runs BETWEEN renders and `latest` is assigned during one — without
   * this the next word would be appended onto a copy one word old. And the box
   * scrolls to the newest words, which is the reference's own
   * `ta.scrollTop = ta.scrollHeight` after every `runDict` tick.
   *
   * Every keystroke of it goes through the same 700ms autosave typing uses, so
   * a fast talker produces one save rather than one per word.
   */
  function write(next: string) {
    latest.current = next;
    change(next);
    window.requestAnimationFrame(() => {
      const el = field.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }

  /** The port's transcript lands as ordinary text at the end of what is already
   *  there. The live engine writes through `write` directly, because it is
   *  replacing its own tail rather than adding to the end. */
  function append(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    const head = latest.current.trimEnd();
    write(head ? head + ' ' + trimmed : trimmed);
  }

  /** `sayHandoff` — the animation runs and the microphone is asked for at the
   *  same time, and the recording starts only when both have landed. */
  /** Pointing at, focusing or pressing the microphone warms the meter's audio
   *  engine, if the page has not already (see the effect above). */
  function warmMeter() {
    if (!phone && canDictate) warmVoiceMeter();
  }

  /** The click. Guards on the phase, then hands off to `beginHandoff`. */
  function say() {
    if (phone) { openNotes(true); return; }
    if (!window.isSecureContext) { setAlert('Voice input needs a secure HTTPS connection. You can use your keyboard microphone here.'); return; }
    if (phase !== 'idle' || !canDictate) return;
    beginHandoff();
  }

  /**
   * The handoff and the recording, with NO phase guard.
   *
   * `retry` restarts from inside a render whose `phase` is still `live`, so a
   * guard here would read that stale value and silently do nothing — which is
   * exactly what it did before this was split out: Retry stopped the recording
   * and left the idle row sitting there. The guard belongs to the click, which
   * is the only place a person can start a second recorder by accident.
   */
  function beginHandoff() {
    // Inside the press: the meter's audio engine runs from here (warm already,
    // so this costs nothing; if it was not, the cost lands before the
    // animation starts, never inside it).
    wakeVoiceMeter();
    setAlert(null);
    setPhase('arming');
    base.current = latest.current;
    engine.current = speechReady ? 'speech' : 'port';
    if (engine.current === 'speech') {
      // The engine starts NOW, not at the end of the handoff.
      //
      // Opening a microphone takes real time — permission, device init, the
      // service handshake — and starting it in the animation's completion
      // callback put all of that AFTER the 0.38s handoff. The say-row had
      // already faded and the controls had not arrived, so there was a visible
      // blank beat of about a second with nothing on the screen at all. This is
      // the port engine's own `acquire()`-in-parallel arrangement, which was
      // written for exactly this and which the live path had not inherited.
      //
      // The controls then appear when BOTH have landed, which on any use after
      // the first is the instant the animation ends.
      const armed = startLiveRun();
      if (armed) recHandoff(root.current, armed);
      return;
    }
    startPortRun();
  }

  /** Back to the say-row with nothing left over.
   *
   *  The row is invisible and half-collapsed under GSAP's inline styles by the
   *  time any of this runs, so it comes back as a NEW element — `key={attempt}`
   *  — rather than being cleaned up in place. Nothing survives to disagree. */
  function toIdle() {
    // Refused before it started (the box was already growing and Next
    // folding away), or ended or refused while recording: the box, the
    // microphone and Next come back the same way, on one timeline.
    if (phaseNow.current === 'arming' || phaseNow.current === 'live' || phaseNow.current === 'paused') returning.current = true;
    setInterim('');
    setAttempt((n) => n + 1);
    setPhase('idle');
  }

  /** The recording state proper: the row, the waveform, and the timer from 0. */
  function enterRecording() {
    setSeconds(0);
    setSession((n) => n + 1);
    setPhase('live');
  }

  /**
   * The live engine. The reference's own experience: words appear in the box
   * while somebody is speaking.
   *
   * `heard` is everything this session has produced, never a delta, so the box
   * is always `base + heard` and a dropped callback cannot lose a word.
   */
  function startLiveRun(replayHandoff = true): (() => void) | null {
    handedBack.current = false;
    setInterim('');
    /**
     * Two signals have to land before the recording state appears, and neither
     * one alone is right.
     *
     * On the animation alone, the controls arrive over a microphone that may
     * still be opening and the clock counts seconds nobody recorded. On the
     * microphone alone they can arrive mid-handoff, while the say-row is still
     * collapsing. So: whichever is second.
     *
     * The engine also ends its own run after a stretch of silence and starts
     * again, so `onListening` fires more than once per recording — `entered`
     * is what stops the second one restarting the clock mid-sentence.
     */
    let animated = false;
    // Already granted means the microphone is a formality: do not make the
    // screen wait on it. See `granted` above for why the other case does.
    let open = granted.current;
    let entered = false;
    let fallback = 0;

    const enter = () => {
      if (entered || !animated || !open || !mine()) return;
      entered = true;
      window.clearTimeout(fallback);
      enterRecording();
    };

    /**
     * Every callback below asks whether it is still the LIVE session first.
     *
     * `Retry` abandons this one and starts the next on the very next frame, and
     * `abort` fires `onend` as a task — so without this the ending of the
     * recording somebody just discarded would arrive after its replacement had
     * begun and send the screen back to idle. It is the port engine's own
     * per-session `drop` flag, in the shape this API needs.
     */
    let self: SpeechSession | null = null;
    const mine = () => self !== null && speech.current === self;

    const session = startSpeech({
      onListening: () => {
        open = true;
        enter();
      },
      onText: (heard) => {
        if (!mine()) return;
        const next = heard ? (base.current ? base.current + ' ' + heard : heard) : base.current;
        write(next);
      },
      onInterim: (text) => { if (mine()) setInterim(text); },
      onRefused: (reason) => {
        if (!mine()) return;
        speech.current = null;
        // Already back on the typing screen after Done: say why, change nothing else.
        if (handedBack.current) handedBack.current = false;
        else toIdle();
        setAlert(REFUSAL[reason] ?? REFUSAL.unavailable!);
      },
      onEnded: () => {
        if (!mine()) return;
        speech.current = null;
        if (handedBack.current) {
          handedBack.current = false;
          return;
        }
        toIdle();
      },
    });

    if (!session) {
      // The API vanished between the check and the click. The port is the only
      // thing left, and if it is not configured either there is nothing to run.
      if (portReady) {
        engine.current = 'port';
        startPortRun(replayHandoff);
        return null;
      }
      toIdle();
      setAlert(REFUSAL.unavailable!);
      return null;
    }
    self = session;
    speech.current = session;

    // Handed to `sayHandoff` as its completion callback.
    return () => {
      animated = true;
      enter();
      // A browser that never reports the microphone opening must not leave
      // somebody on a blank screen. Long enough that it never pre-empts a real
      // `audiostart`, short enough that nobody sits waiting on it.
      fallback = window.setTimeout(() => {
        if (entered || !mine()) return;
        open = true;
        enter();
      }, 1200);
    };
  }

  /**
   * The port engine — one recording, one transcript, and a `working` wait in
   * between. Unchanged in every particular; it is now the fallback rather than
   * the only path.
   */
  function startPortRun(replayHandoff = true) {
    // The tween is created BEFORE the microphone is asked for, and the order is
    // load-bearing rather than tidy: `getUserMedia` can hold the main thread for
    // tens of milliseconds, and measured against the prototype frame by frame
    // that put the whole handoff ~85ms late — the mic had barely started
    // widening at 87ms where the reference was already a third of the way. A
    // time-based tween created first absorbs the same block by arriving at the
    // right progress on its first painted frame instead.
    //
    // `acquire` is memoised because `sayHandoff` calls back SYNCHRONOUSLY when
    // motion is off, which is before the line below it has run.
    let pending: Promise<MediaStream | null> | null = null;
    const acquire = () => {
      pending ??= navigator.mediaDevices
        .getUserMedia({ audio: true })
        .then((stream): MediaStream | null => stream)
        .catch(() => null);
      return pending;
    };

    const start = () => {
      void acquire().then((stream) => {
        if (!stream) {
          toIdle();
          setAlert(REFUSAL.denied!);
          return;
        }
        const media = new MediaRecorder(stream);
        const session = { media, drop: false };
        chunks.current = [];
        media.ondataavailable = (event) => {
          if (event.data.size > 0) chunks.current.push(event.data);
        };
        media.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          const parts = chunks.current;
          chunks.current = [];
          if (recorder.current === session) recorder.current = null;
          if (session.drop) return;
          const blob = new Blob(parts, { type: media.mimeType || 'audio/webm' });
          setPhase('working');
          void transcribeAudio(token, blob)
            .then(({ text }) => append(text))
            .catch(() =>
              setAlert(
                'We could not turn that recording into words, so nothing was added. Type your answer instead — it is the same box either way.',
              ),
            )
            .finally(toIdle);
        };
        recorder.current = session;
        media.start();
        enterRecording();
      });
    };

    if (replayHandoff) {
      recHandoff(root.current, start);

      // …and asked for immediately after, so the prompt and the 0.38s handoff run
      // at the same time rather than one after the other. On a second visit the
      // permission is already granted and the stream is there before the mic has
      // finished widening, which is the reference's own instant handoff.
      void acquire();
    } else {
      start();
    }
  }

  /**
   * `cPauseToggle`. The engine itself pauses, so what the screen says and what
   * the microphone is doing cannot come apart — the reference's `pauseDict`
   * clears the word timer rather than only relabelling the button.
   *
   * The seconds follow `phase` (`tickSecs` ignores anything but `live`), and
   * the waveform deliberately does NOT stop: `pauseDict` sets the flag and
   * re-binds, and `loops()`' own `el.__l` guard leaves the running tweens
   * alone. A still waveform over a paused recording would be a second way of
   * saying the same thing, and the reference says it once, in the label.
   */
  function pauseToggle() {
    if (engine.current === 'speech') {
      const session = speech.current;
      if (!session) return;
      if (phase === 'live') {
        session.pause();
        setPhase('paused');
      } else if (phase === 'paused') {
        session.resume();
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

  /** `cDone`. On the live engine the words are already in the box, so this only
   *  stops listening. On the port it starts the one round trip.
   *
   *  The recording view leaves first (`recOutro`, ~0.45s) while it is still on
   *  screen, and the recorder stops when it has: stopping first unmounted the
   *  whole view in one frame. */
  function done() {
    if (leaving.current) return;
    leaving.current = true;
    recOutro(root.current, () => {
      leaving.current = false;
      returning.current = true;
      // The live engine finishes on its own clock (up to 250ms, speech.ts),
      // and the screen used to sit on an empty mint box until it did. It goes
      // back now (2026-11-17); the session stays open for the last words,
      // which land in the box like any others.
      const live = engine.current === 'speech' && speech.current !== null;
      stopRecording();
      if (live && speech.current) {
        handedBack.current = true;
        toIdle();
      }
    });
  }

  function stopRecording() {
    if (engine.current === 'speech') {
      speech.current?.stop();
      return;
    }
    const session = recorder.current;
    if (!session) return;
    session.drop = false;
    session.media.stop();
  }

  /**
   * `cRetry` — this recording is thrown away and a new one begins.
   *
   * The reference clears the whole answer (`ans[id]={...,text:''}`) because
   * there the whole answer came from dictation. Here it restores what the box
   * held when this recording STARTED, which is the same thing scoped correctly:
   * every word this recording put in goes, and no word the Founder typed does.
   */
  function retry() {
    setAlert(null);
    if (engine.current === 'speech') {
      speech.current?.abandon();
      speech.current = null;
      write(base.current);
      const armed = startLiveRun(false);
      // Retry in the reference calls startDict directly. The recording row
      // never disappears and the microphone handoff never plays a second time;
      // only enterRecording's recIntro is replayed for the fresh session.
      armed?.();
    } else {
      const session = recorder.current;
      if (session) {
        session.drop = true;
        session.media.stop();
      }
      recorder.current = null;
      startPortRun(false);
    }
    setSeconds(0);
  }

  /**
   * `Next`, and it always answers.
   *
   * It used to be `disabled` whenever the box was empty or an earlier answer
   * was, and `.ff-position__next:disabled` renders identically to the live
   * control — full brand fill, full opacity, only the cursor differs. So a
   * Founder pressed a button that looked exactly as pressable as it ever does
   * and NOTHING happened: §27.1's "what can I do now", answered by a control
   * that does not respond, with the reason 11 stage-scaled pixels below it.
   *
   * The guards are right and the silence was not, so each refusal is said out
   * loud where the control is instead of being expressed as an inert button:
   *
   *   nothing typed here    say so, and put the caret in the box
   *   an earlier answer     §9 submits all three together, so the way forward
   *     still empty         is the screen that owns the empty one. Next goes
   *                         there rather than nowhere.
   *
   * `busy` stays a real `disabled`, because it is the one state where a second
   * press would do something wrong rather than nothing — and it lasts as long
   * as one request.
   *
   * The server re-decides both regardless (§1.1): `submitVetting` refuses a
   * short answer set by name, and that refusal is what a Founder reads if this
   * screen's own copy of the question is ever wrong.
   */
  async function submit() {
    if (busy) return;

    if (!answer.trim()) {
      setAlert(
        'Write your positioning first — who else solves this, and why somebody would choose you. Next submits all your answers once it is here.',
      );
      field.current?.focus({ preventScroll: true });
      return;
    }

    if (nextMissing) {
      /*
        Answered by moving focus to the link that resolves it — not by
        navigating, and not by a second paragraph.

        It used to `leave` for the page owning the empty answer, and that closed
        a ring: problem → solution → reach → campaign type → email → code → the
        two confirms → positioning → back to problem, round for as long as
        somebody kept pressing Next, and `visuals` was never reached.

        The first correction stated the refusal in an alert of its own, and a
        Founder reported the result: two messages saying the same thing, because
        the list below the column already names every empty answer and is
        rendered before Next is ever pressed. So that list is the one message —
        it says what it blocks — and Next puts the caret on the way out of it.
        Announced to a screen reader, visible to everybody else.
      */
      missingLink.current?.focus({ preventScroll: true });
      return;
    }

    setBusy(true);
    setAlert(null);
    try {
      if (pilot) return await pilot.confirm(answer);
      await autosave.flush();
      const result = await submitVetting(token);
      if (result.submittedAt) {
        // Submission may establish the account cookie. The next route must
        // ask the server again instead of reusing a pre-invitation identity.
        invalidateSession();
          const session = await readSession();
          if (session.status !== 'authenticated' || session.account.role !== 'founder') {
            setNeedsSignIn(session.status === 'anonymous');
            setAlert(session.status === 'anonymous'
              ? 'Your answers are saved. This browser is not signed in to your account. If you used the earlier test password screen, set your password in the browser where you are already signed in, then sign in here.'
              : 'Your answers are saved, but we could not confirm your Founder session. Please try again.');
            return;
          }
          if (result.passwordReady === false) {
            leave(founderFlowPath('draft-password', token), -1);
            return;
          }
          // The old token-addressed match/claim result pair left this part of
        // the flow on 2026-08-20, so submission goes straight on to the first
        // campaign-addressed page. The new Match route comes later, after Details.
        // The submit response carries the campaign id for exactly this hop.
        leave(founderFlowPath('visuals', result.campaignId), 1);
        return;
      }
      setAlert('That did not go through. Everything you have written is saved.');
    } catch (error) {
      // The server re-decides what the screen decided, and its refusal is what
      // a Founder reads (§1.1). It names the answer or the path that is
      // missing; nothing here paraphrases it.
      //
      // `error.message` is only the TITLE — `That was not submitted` — and the
      // title is the one part that says nothing. The server had already
      // answered "You have not chosen a campaign path yet" and "Go back and
      // pick…" and both were being dropped on the floor, which left somebody
      // pressing a button that failed for a reason the product knew and would
      // not tell them (§27.1: what happened, and what next).
      setAlert(refusalText(error));
    } finally {
      setBusy(false);
    }
  }

  const backButton = (<FlowBackButton type="button" className="ff-position__back" aria-label={pilot ? "Back to your solution" : "Back to your password"} disabled={busy || phase !== 'idle'} onClick={async () => {
        setBusy(true);
        try {
          if (pilot) return pilot.edit('solution');
          await autosave.flush();
          leave(founderFlowPath('draft-password', token), -1);
        } catch (error) {
          setAlert(refusalText(error));
        } finally {
          setBusy(false);
        }
      }}><span className="ff-position__back-label"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7" /></svg> Back</span></FlowBackButton>);

  return (
    <div className="ff-position" ref={root} data-recording={recording || phase === 'arming' || undefined}>
      {!pilot?.correction && backButton}

      <FlowPageHeader className="ff-position__top" role="navigation" aria-label="Page navigation">
        {/* Not a link. A draft address is not a site, and the way out of a
            Founder's own half-finished form should not be the brand. */}
        <img className="ff-position__logo" src="/assets/proovd-logo.svg" alt="Proovd" />
        <HelpDrawer
          pageId="positioning"
          topicOverride={pilot && {title:pilot.title, body:"Type your answer or use browser dictation. You can edit the transcript before continuing."}}
          param={token}
          trigger={
            <button type="button" className="ff-position__help">
              Help
            </button>
          }
        />
      </FlowPageHeader>

      <div className="ff-position__stage" data-page-stage="1">
        <div className="ff-position__col" data-kb-group data-kb-anchor>
          <div className="ff-position__heading-row">
          <h1 className="ff-position__head" data-stage-anim="head" data-prob-part="head">
            {pilot ? pilot.title : <>Lets talk about your <span className="ff-position__heading-end">competitors...<span className="ff-position__required" aria-hidden="true">*</span></span></>}
          </h1>
          <span className="ff-position__guide-dock" data-position-guide-dock data-flow-guide-dock aria-hidden="true" />
          </div>

          {pilot?.correction && <p className="pilot-fix" data-stage-anim="panel">{pilot.correction}</p>}
          {/* `arming`: the box takes its recording shape from the press, while
              the microphone opens; `on` also hands the words to the live
              transcript. */}
          <div className="ff-position__panel" data-stage-anim="panel" data-prob-part="panel" data-rec={recording ? 'on' : phase === 'arming' ? 'arming' : undefined}>
            <textarea
              className="ff-position__field"
              data-slim-scroll="1"
              ref={field}
              // A 315px box with no label is unusable with a screen reader, and
              // an `aria-label` renders nothing. The reference gives it none.
              aria-label={pilot?.title ?? STEP.title}
              placeholder={pilot ? "Your answer" : "My direct competitors are x, y, z. My indirect\ncompetitors are 1, 2, 3."}
              required
              readOnly={recording || phone}
              onPointerDown={event => { if (phone && !recording) { event.preventDefault(); openNotes(); } }}
              onFocus={() => { if (phone && !recording) openNotes(); }}
              tabIndex={recording ? -1 : undefined}
              value={answer}
              onChange={(event) => change(event.target.value)}
            />
            <ScrollMark field={field} value={answer} hidden={recording} />
            {recording && <div className="ff-position__transcript" ref={transcript} aria-hidden="true">
              {interim && answer.endsWith(interim) ? <>{answer.slice(0, -interim.length)}<span>{interim}</span></> : answer}
            </div>}

            {!recording && <div className="ff-position__mic-row" data-say-row="1" key={attempt}>
              <button type="button" className="ff-position__say" data-say-btn="1" aria-label={phone || canDictate ? 'Say it instead' : 'Voice input unavailable'} title={phone || canDictate ? 'Say it instead' : 'Voice input is unavailable in this browser'} disabled={(!phone && !canDictate) || phase !== 'idle'} onPointerEnter={warmMeter} onPointerDown={warmMeter} onFocus={warmMeter} onClick={say}>
                <PositioningMicIcon />
              </button>
            </div>}
            {recording ? (
              <div className="ff-position__overlay" aria-hidden="true">
                <span className="ff-position__meter">
                  <span className="ff-position__level">
                    {phase === 'paused' ? 'PAUSED' : 'LISTENING'} — {clock(seconds)}
                  </span>
                </span>
                <span className="ff-position__wave">
                  {WAVE.map((index) => (
                    <span
                      key={index}
                      data-voice-wave="1"
                      className="ff-position__bar"
                    />
                  ))}
                </span>
              </div>
            ) : null}
          {recording && <PositioningRecordingControls paused={phase === 'paused'} onPause={pauseToggle} onDone={done} onRetry={retry} />}
          </div>
          {!recording && (
            <div
              className="ff-position__row"
              data-stage-anim="cta"

              key={attempt}
            >
              <button
                type="button"
                className="ff-position__next"
                data-say-next="1"
                aria-label={pilot?.correction ? 'Resubmit' : "Next — submit your answers and continue to campaign visuals"}
                disabled={busy || !answer.trim()}
                onClick={() => void submit()}
              >
                {pilot?.correction ? 'Resubmit' : 'Next'}
              </button>
            </div>
          )}

          {/* Absolutely positioned below the column, so nothing here can move
              the composition by a pixel. The reference has none of it, and each
              line is behaviour rather than decoration: the failure state §1.1
              requires, the missing earlier answer this screen depends on, and
              the one permanent consequence of the control above it. */}
          <div className="ff-position__sub">
            <p
              className="ff-position__status"
              role="status"
              aria-live="polite"
              data-state={
                phase === 'working'
                  ? 'working'
                  : autosave.state.status === 'failed'
                    ? 'failed'
                    : 'quiet'
              }
            >
              {/* The failure's own reason is `describeSaveState`'s job now —
                  it was fixed there rather than here, because all twelve
                  autosaving surfaces were dropping it. */}
              {phase === 'working'
                ? 'Turning your recording into words. Nothing is written for you, and the recording is not kept.'
                : pilot ? null : status}
            </p>

            {pilot && !pilot.correction && phase === 'idle' && <nav aria-label="Edit earlier answers" className="pilot-earlier">
              {['problem','solution','website'].map(key=><button key={key} type="button" disabled={busy} onClick={()=>pilot.edit(key)}>Edit {key}</button>)}
            </nav>}
            {alert || pilot?.error ? (
              <p className="ff-position__alert" role="alert">
                {alert || pilot?.error}
                {needsSignIn && <> <Link to={`/signin?next=${encodeURIComponent(founderFlowPath('positioning', token))}`}>Sign in to continue</Link> · <Link to="/reset-password">Reset your password</Link></>}
              </p>
            ) : null}

            {missing.length > 0 ? (
              /* The one message about this, and it says what it BLOCKS rather
                 than only what is missing — Next has nothing else to add.
                 `?from=positioning` is the return contract: filling the answer
                 comes straight back here instead of walking the seven screens
                 between them, one of which mints a new six-digit code. */
              <p className="ff-position__alert" role="alert">
                One earlier answer is still empty:{' '}
                {missing.map((entry, index) => {
                  const page = founderFlowPage(entry.pageId);
                  return (
                    <span key={entry.key}>
                      {index > 0 ? ', ' : null}
                      <a
                        ref={index === 0 ? missingLink : undefined}
                        href={`${founderFlowPath(entry.pageId, token)}?from=positioning`}
                      >
                        {page?.title ?? entry.pageId}
                      </a>
                    </span>
                  );
                })}
                . Your three answers are submitted together, so Next cannot go
                until it is filled in — it brings you straight back here, and
                everything you have written is saved.
              </p>
            ) : null}

          </div>
        </div>
      </div>
      {phone && noteOrigin && root.current && createPortal(
        <PositioningNotes value={answer} onChange={write} onDone={() => setNoteOrigin(null)}
          review={root.current} origin={noteOrigin} token={token} portReady={portReady}
          startDictation={noteDictation}
          previewMic={/^(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+)$/.test(window.location.hostname)} />,
        document.body,
      )}
    </div>
  );
}
