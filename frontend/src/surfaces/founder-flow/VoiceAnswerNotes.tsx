import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { MobileAnswerEditor } from './MobileAnswerEditor.js';
import { speechSupported, startSpeech, type SpeechSession } from './speech.js';
import './problem-review.css';
import './positioning.css';
import { PositioningMicIcon } from './PositioningMicIcon.js';
import { PositioningRecordingControls } from './PositioningRecordingControls.js';

export type VoiceAnswerNotesProps = {
  value: string;
  onChange: (value: string) => void;
  onDone: () => void;
  review: HTMLElement;
  origin: DOMRect;
  label: string;
  placeholder: string;
  transcribe: (audio: Blob) => Promise<{ text: string }>;
  portReady: boolean;
  previewMic?: boolean;
  startDictation?: boolean;
};
export function VoiceAnswerNotes({ value, onChange, onDone, review, origin, transcribe, label, placeholder, portReady, previewMic = false, startDictation = false }: VoiceAnswerNotesProps) {
  const [state, setState] = useState<'idle' | 'starting' | 'listening' | 'working'>('idle');
  const [message, setMessage] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const captureBase = useRef(value);
  const attempt = useRef(0);
  const live = useRef<SpeechSession | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(true);
  const latest = useRef(value);
  latest.current = value;
  useEffect(() => {
    mounted.current = true;
    let cancelled = false;
    // Wait until the editor is mounted; cancel the discarded StrictMode mount.
    if (startDictation) queueMicrotask(() => { if (!cancelled) void dictate(); });
    return () => {
      cancelled = true;
      attempt.current++;
      mounted.current = false;
      live.current?.abandon();
      const media = recorder.current;
      if (media?.state !== 'inactive') media?.stop();
      media?.stream.getTracks().forEach(track => track.stop());
    };
  }, []);
  useEffect(() => {
    if (state !== 'listening' || paused) return;
    const timer = window.setInterval(() => setSeconds(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [state, paused]);

  function stop() {
    if (previewMic) { setState('idle'); return; }
    live.current?.stop();
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
  }
  function pause() {
    if (paused) { live.current?.resume(); if (recorder.current?.state === 'paused') recorder.current.resume(); }
    else { live.current?.pause(); if (recorder.current?.state === 'recording') recorder.current.pause(); }
    setPaused(!paused);
  }
  function retry() {
    attempt.current++;
    live.current?.abandon(); live.current = null;
    const media = recorder.current;
    if (media) { media.onstop = null; if (media.state !== 'inactive') media.stop(); media.stream.getTracks().forEach(track => track.stop()); recorder.current = null; }
    latest.current = captureBase.current;
    onChange(captureBase.current);
    void dictate(true);
  }
  async function dictate(restarting = false) {
    if (!restarting && state !== 'idle') return;
    const session = ++attempt.current;
    const current = () => mounted.current && session === attempt.current;
    captureBase.current = latest.current;
    setPaused(false); setSeconds(0);
    // Local phone preview only: exercise the UI without opening any audio device.
    if (previewMic) { setMessage(null); setState('listening'); return; }
    if (!window.isSecureContext) {
      setMessage('This test link uses HTTP, so the browser blocks microphone access. Tap the text and use your keyboard’s microphone, or open a trusted HTTPS test link.');
      return;
    }
    setMessage(null);
    setState('starting');
    const base = latest.current.trimEnd();
    const update = (words: string) => { if (current()) onChange([base, words.trim()].filter(Boolean).join(' ')); };
    if (speechSupported()) {
      live.current = startSpeech({
        onListening: () => { if (current()) setState('listening'); },
        onText: update,
        onRefused: reason => {
          if (!current()) return;
          live.current = null; setState('idle');
          setMessage(reason === 'denied' ? 'Allow microphone and speech recognition access in your browser settings, then try again.' : 'Voice input could not start. You can still use the microphone on your keyboard.');
        },
        onEnded: () => { if (current()) { live.current = null; setState('idle'); } },
      });
      if (live.current) return;
    }
    if (!portReady || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setState('idle'); setMessage('Voice input is unavailable in this browser. Tap the text and use your keyboard’s microphone.'); return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!current()) { stream.getTracks().forEach(track => track.stop()); return; }
      let media: MediaRecorder;
      try { media = new MediaRecorder(stream); }
      catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
      recorder.current = media;
      const parts: Blob[] = [];
      media.ondataavailable = event => { if (event.data.size) parts.push(event.data); };
      media.onstop = () => {
        stream.getTracks().forEach(track => track.stop()); recorder.current = null;
        if (!current()) return;
        setState('working');
        void transcribe(new Blob(parts, { type: media.mimeType || 'audio/webm' }))
          .then(({ text }) => update(text))
          .catch(() => { if (current()) setMessage('We couldn’t transcribe that recording. Your typed text is still here.'); })
          .finally(() => { if (current()) setState('idle'); });
      };
      media.start(); setState('listening');
    } catch { if (!current()) return; setState('idle'); setMessage('Microphone access was unavailable. Check your browser permission and try again.'); }
  }

  return <MobileAnswerEditor value={value} label={label} review={review} origin={origin}
    placeholder={placeholder}
    autoFocus={!startDictation}
    message={message ?? (state === 'listening' ? (previewMic ? null : 'Listening…') : state === 'working' ? 'Turning your recording into text…' : null)}
    onChange={onChange} onDone={onDone} onFinish={stop} readOnly={!previewMic && state !== 'idle'} doneDisabled={!previewMic && state !== 'idle'}
    footer={<div className="ff-note__voice-stage" data-active={state !== 'idle'}>
    <div className="ff-note__recording" aria-hidden={state === 'idle'} inert={state === 'idle'} data-paused={paused || undefined} data-preview={previewMic || undefined} onPointerDown={event => event.preventDefault()}>
      <div className="ff-position__wave" aria-hidden="true">{Array.from({length:40},(_, index) => <span className="ff-position__bar" key={index} style={{'--wave-delay': `${-(index % 7) * .13}s`, '--wave-peak': .3 + (index * 7 % 10) / 14} as CSSProperties} />)}</div>
      <span className="ff-position__level">{paused ? 'PAUSED' : state === 'working' ? 'PROCESSING' : 'LISTENING'} — {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</span>
      <PositioningRecordingControls paused={paused} onPause={pause} onDone={stop} onRetry={retry} disabled={state !== 'listening'} finishLabel="Finish dictation" />
    </div><button type="button" className="ff-position__say ff-note__mic" aria-hidden={state !== 'idle'} inert={state !== 'idle'} onPointerDown={event => event.preventDefault()} onClick={() => void dictate()}
      aria-label="Start dictation">
      <PositioningMicIcon />
    </button></div>} />;
}

