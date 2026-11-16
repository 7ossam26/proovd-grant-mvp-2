/**
 * Local microphone visualization only: no audio is stored or sent anywhere.
 *
 * One AudioContext serves the page, made ahead of time (2026-11-17).
 * Creating the first AudioContext in a page holds the main thread while the
 * browser starts its audio engine: 290–295ms in Chrome on Windows, measured
 * (a second one takes 20–30ms, and a context with no output device costs the
 * same). The meter used to make its own the moment the recording view
 * mounted, in the middle of that view's entrance, so the hand-off froze for a
 * third of a second and then jumped. Now the page warms one while nothing is
 * moving (`warmVoiceMeter`), the press resumes it inside its own gesture
 * (`wakeVoiceMeter`, which is also what lets it run), every recording on the
 * page reuses it, and the page closes it as it goes (`closeVoiceMeter`).
 */
let shared: AudioContext | null = null;

/** The page's meter context, made now if it does not exist yet. */
export function warmVoiceMeter(): AudioContext | null {
  if (shared && shared.state !== 'closed') return shared;
  if (typeof AudioContext === 'undefined') return null;
  try {
    shared = new AudioContext();
  } catch {
    shared = null;
  }
  return shared;
}

/** In the press: running from here on (cheap once warm). */
export function wakeVoiceMeter(): void {
  void warmVoiceMeter()?.resume().catch(() => undefined);
}

/** The page is going: its audio engine goes with it. */
export function closeVoiceMeter(): void {
  const context = shared;
  shared = null;
  if (context && context.state !== 'closed') void context.close().catch(() => undefined);
}

export function startVoiceMeter(
  bars: HTMLElement[],
  isPaused: () => boolean,
  existingStream?: MediaStream,
  /** The bars stay flat this long after the call, while the recording view's
   *  entrance plays; the microphone is still asked for at once. */
  options: { delayMs?: number } = {},
): () => void {
  let disposed = false;
  let frame = 0;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  const begun = performance.now();
  const levels = bars.map(() => .06);
  const flatten = () => bars.forEach(bar => { bar.style.transform = 'scaleY(0.06)'; });
  flatten();

  // The shared context stays open for the next recording; only this meter's
  // own nodes and stream go.
  const release = () => {
    source?.disconnect();
    analyser?.disconnect();
    if (stream && !existingStream) stream.getTracks().forEach(track => track.stop());
    source = undefined;
    analyser = undefined;
    stream = undefined;
    context = undefined;
  };

  async function start() {
    if (!bars.length || typeof AudioContext === 'undefined') return;
    try {
      stream = existingStream ?? await navigator.mediaDevices.getUserMedia({ audio: true });
      if (disposed) { release(); return; }
      const wait = (options.delayMs ?? 0) - (performance.now() - begun);
      if (wait > 0) await new Promise(resolve => window.setTimeout(resolve, wait));
      if (disposed) { release(); return; }
      context = warmVoiceMeter() ?? undefined;
      if (!context) { release(); return; }
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = .65;
      source.connect(analyser);
      // Do not connect to the destination: microphone audio must never play back.
      if (context.state !== 'running') await context.resume();
      if (disposed) { release(); return; }
      const samples = new Float32Array(analyser.fftSize);
      const frequencies = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (disposed || !analyser || !context) return;
        analyser.getFloatTimeDomainData(samples);
        analyser.getByteFrequencyData(frequencies);
        const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
        const amplitude = Math.min(1, Math.max(0, rms - .008) * 12);
        const paused = isPaused();
        bars.forEach((bar, index) => {
          // Speech-frequency bands, arranged symmetrically around the center.
          const distance = Math.abs(index - (bars.length - 1) / 2) / Math.max(1, (bars.length - 1) / 2);
          const hz = 150 * (4000 / 150) ** distance;
          const bin = Math.min(frequencies.length - 1, Math.round(hz * analyser!.fftSize / context!.sampleRate));
          const target = paused ? .06 : .06 + .94 * amplitude * Math.sqrt(frequencies[bin]! / 255);
          levels[index] = paused ? .06 : levels[index]! + (target - levels[index]!) * (target > levels[index]! ? .5 : .18);
          bar.style.transform = `scaleY(${levels[index]!.toFixed(3)})`;
        });
        frame = window.requestAnimationFrame(tick);
      };
      frame = window.requestAnimationFrame(tick);
    } catch {
      // Dictation can still work without Web Audio. Never fake microphone activity.
      release();
      flatten();
    }
  }
  void start();
  return () => {
    disposed = true;
    window.cancelAnimationFrame(frame);
    release();
    flatten();
  };
}
