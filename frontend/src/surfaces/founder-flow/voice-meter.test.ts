import { afterEach, describe, expect, it, vi } from 'vitest';
import { startVoiceMeter } from './voice-meter.js';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup() {
  let volume = 0;
  let frame: FrameRequestCallback | undefined;
  const stop = vi.fn();
  const stream = { getTracks: () => [{ stop }] } as unknown as MediaStream;
  const close = vi.fn().mockResolvedValue(undefined);
  const connect = vi.fn();
  const analyser = {
    fftSize: 1024, frequencyBinCount: 512, smoothingTimeConstant: 0,
    getFloatTimeDomainData: (data: Float32Array) => data.fill(volume),
    getByteFrequencyData: (data: Uint8Array) => data.fill(volume ? 255 : 0),
    disconnect: vi.fn(),
  };
  vi.stubGlobal('AudioContext', class {
    state = 'running'; sampleRate = 48000; close = close;
    createMediaStreamSource() { return { connect, disconnect: vi.fn() }; }
    createAnalyser() { return analyser; }
    resume() { return Promise.resolve(); }
  });
  const getUserMedia = vi.fn().mockResolvedValue(stream);
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frame = callback; return 1; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => { frame = undefined; });
  const bars = Array.from({ length: 72 }, () => document.createElement('span'));
  return { bars, stream, stop, close, getUserMedia, connect,
    tick: (level: number) => { volume = level; frame?.(0); },
    height: () => Number(bars[36]!.style.transform.match(/[\d.]+/)![0]),
  };
}

describe('microphone waveform', () => {
  it('responds to actual samples, settles in silence, and flattens on pause', async () => {
    const meter = setup();
    let paused = false;
    const dispose = startVoiceMeter(meter.bars, () => paused);
    await vi.waitFor(() => expect(meter.connect).toHaveBeenCalledOnce());
    meter.tick(0);
    expect(meter.height()).toBeCloseTo(.06);
    meter.tick(.15);
    expect(meter.height()).toBeGreaterThan(.4);
    for (let i = 0; i < 40; i++) meter.tick(0);
    expect(meter.height()).toBeCloseTo(.06, 2);
    meter.tick(.15);
    paused = true;
    meter.tick(.15);
    expect(meter.height()).toBeCloseTo(.06);
    dispose();
    expect(meter.stop).toHaveBeenCalledOnce();
    expect(meter.close).toHaveBeenCalledOnce();
  });

  it('reuses the recorder stream without stopping its tracks', async () => {
    const meter = setup();
    const dispose = startVoiceMeter(meter.bars, () => false, meter.stream);
    await vi.waitFor(() => expect(meter.connect).toHaveBeenCalledOnce());
    dispose();
    expect(meter.getUserMedia).not.toHaveBeenCalled();
    expect(meter.stop).not.toHaveBeenCalled();
    expect(meter.close).toHaveBeenCalledOnce();
  });

  it('releases a microphone that resolves after leaving the screen', async () => {
    const meter = setup();
    let grant: (stream: MediaStream) => void = () => {};
    meter.getUserMedia.mockImplementation(() => new Promise(resolve => { grant = resolve; }));
    const dispose = startVoiceMeter(meter.bars, () => false);
    dispose();
    grant(meter.stream);
    await vi.waitFor(() => expect(meter.stop).toHaveBeenCalledOnce());
    expect(meter.connect).not.toHaveBeenCalled();
  });
});
