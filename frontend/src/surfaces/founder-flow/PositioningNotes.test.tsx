import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PositioningNotes } from './PositioningNotes.js';
import { startSpeech, speechSupported } from './speech.js';

vi.mock('./speech.js', () => ({ speechSupported: vi.fn(() => true), startSpeech: vi.fn() }));
vi.mock('../../components/anim.js', () => ({ problemEditorTransition: vi.fn(() => () => {}) }));
vi.mock('../draft/api.js', () => ({ transcribeAudio: vi.fn() }));

describe('competitors Notes editor', () => {
  let review: HTMLDivElement;
  const onChange = vi.fn();
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('isSecureContext', true);
    vi.mocked(speechSupported).mockReturnValue(true);
    review = document.createElement('div'); document.body.append(review);
  });
  afterEach(() => { cleanup(); review.remove(); vi.unstubAllGlobals(); });
  function open(previewMic = false, startDictation = false) {
    return render(<PositioningNotes value="Existing answer" onChange={onChange} onDone={vi.fn()}
      review={review} origin={new DOMRect(20, 180, 350, 300)} token="local-test" portReady={false} previewMic={previewMic} startDictation={startDictation} />);
  }
  it('starts the outer-mic preview immediately and keeps the same mic in the footer', async () => {
    vi.stubGlobal('isSecureContext', false);
    open(true, true);
    await act(async () => { await Promise.resolve(); });
    const mic = screen.getByRole('button', { name: 'Finish dictation' });
    expect(screen.getByRole('button', {name: 'Pause'})).toBeEnabled();
    expect(mic.closest('.ff-note__footer')).not.toBeNull();
    expect(screen.getByRole('button', {name: 'Retry'})).toBeEnabled();
    expect(screen.getByRole('textbox')).not.toHaveFocus();
    expect(startSpeech).not.toHaveBeenCalled();
    fireEvent.click(mic);
    expect(screen.getByRole('button', { name: 'Start dictation' }).querySelector('svg')).toHaveAttribute('viewBox', '0 0 24 32');
  });
  it('previews the mic on HTTP without recording or changing the answer', () => {
    vi.stubGlobal('isSecureContext', false); open(true);
    fireEvent.click(screen.getByRole('button', { name: 'Start dictation' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();
    expect(startSpeech).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: 'Done' })).not.toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Finish dictation' }));
    expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
  });
  it('opens with the caret at the end and preserves typed changes', () => {
    open();
    const text = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(text.selectionStart).toBe(text.value.length);
    fireEvent.change(text, { target: { value: 'Updated answer' } });
    expect(onChange).toHaveBeenCalledWith('Updated answer');
  });
  it('provides the desktop pause, resume, retry and finish interactions in preview', () => {
    open(true);
    fireEvent.click(screen.getByRole('button', {name:'Start dictation'}));
    fireEvent.click(screen.getByRole('button', {name:'Pause'}));
    expect(screen.getByRole('button', {name:'Resume'})).toBeEnabled();
    fireEvent.click(screen.getByRole('button', {name:'Resume'}));
    fireEvent.click(screen.getByRole('button', {name:'Retry'}));
    expect(screen.getByRole('button', {name:'Pause'})).toBeEnabled();
    expect(onChange).toHaveBeenLastCalledWith('Existing answer');
    fireEvent.click(screen.getByRole('button', {name:'Finish dictation'}));
    expect(screen.getByRole('button', {name:'Start dictation'})).toBeEnabled();
    expect(startSpeech).not.toHaveBeenCalled();
  });
  it('explains HTTP microphone blocking without trying to record', () => {
    vi.stubGlobal('isSecureContext', false); open();
    fireEvent.click(screen.getByRole('button', { name: 'Start dictation' }));
    expect(screen.getByRole('alert').textContent).toContain('HTTP');
    expect(startSpeech).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
  });
  it('appends dictation, stops recording, and keeps Done unavailable until it finishes', () => {
    const stop = vi.fn(); const abandon = vi.fn();
    vi.mocked(startSpeech).mockReturnValue({ stop, abandon, pause: vi.fn(), resume: vi.fn() });
    const view = open();
    fireEvent.click(screen.getByRole('button', { name: 'Start dictation' }));
    const callbacks = vi.mocked(startSpeech).mock.calls[0]![0];
    act(() => { callbacks.onListening(); callbacks.onText('More competitors'); });
    expect(onChange).toHaveBeenLastCalledWith('Existing answer More competitors');
    expect(screen.getByRole('button', { name: 'Done' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Finish dictation' }));
    expect(stop).toHaveBeenCalledOnce();
    act(() => callbacks.onEnded());
    expect(screen.getByRole('button', { name: 'Done' })).not.toBeDisabled();
    view.unmount();
  });
  it('returns to editing after microphone permission is refused', () => {
    vi.mocked(startSpeech).mockReturnValue({ stop: vi.fn(), abandon: vi.fn(), pause: vi.fn(), resume: vi.fn() });
    open(); fireEvent.click(screen.getByRole('button', { name: 'Start dictation' }));
    act(() => vi.mocked(startSpeech).mock.calls[0]![0].onRefused('denied'));
    expect(screen.getByRole('alert').textContent).toContain('Allow microphone');
    expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
  });
});
