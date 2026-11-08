/** Local microphone visualization only: no audio is stored or sent anywhere. */
export function startVoiceMeter(
  bars: HTMLElement[],
  isPaused: () => boolean,
  existingStream?: MediaStream,
): () => void {
  let disposed = false;
  let frame = 0;
  let stream: MediaStream | undefined;
  let context: AudioContext | undefined;
  let source: MediaStreamAudioSourceNode | undefined;
  let analyser: AnalyserNode | undefined;
  const levels = bars.map(() => .06);
  const flatten = () => bars.forEach(bar => { bar.style.transform = 'scaleY(0.06)'; });
  flatten();

  const release = () => {
    source?.disconnect();
    analyser?.disconnect();
    if (stream && !existingStream) stream.getTracks().forEach(track => track.stop());
    if (context && context.state !== 'closed') void context.close().catch(() => {});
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
      context = new AudioContext();
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = .65;
      source.connect(analyser);
      // Do not connect to the destination: microphone audio must never play back.
      await context.resume();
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
