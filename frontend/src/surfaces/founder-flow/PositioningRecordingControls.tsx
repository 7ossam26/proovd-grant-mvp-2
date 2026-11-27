export function PositioningRecordingControls({ paused, onPause, onDone, onRetry, disabled = false, finishLabel = 'Done' }: {
  paused: boolean; onPause: () => void; onDone: () => void; onRetry: () => void; disabled?: boolean; finishLabel?: string;
}) {
  return <div className="ff-position__rec" data-stage-anim="cta" data-rec-row="1">
    <span className="ff-position__ctl">
      <button type="button" className="ff-position__ghost" aria-label={paused ? 'Resume' : 'Pause'} onClick={onPause} disabled={disabled}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{paused ? <path d="M8 5l11 7-11 7z" /> : <><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></>}</svg>
      </button><span className="ff-position__ctl-label">{paused ? 'Resume' : 'Pause'}</span>
    </span>
    <span className="ff-position__ctl">
      <button type="button" className="ff-position__done" aria-label={finishLabel} onClick={onDone} disabled={disabled}>
        <svg viewBox="0 0 64 54" fill="currentColor" aria-hidden="true"><path d="M51.831 0L63.176 11.345L21.3447 53.2301L0 31.2893L9.19771 22.8065L21.3447 34.053L51.831 0Z" /></svg>
      </button><span className="ff-position__ctl-label">Done</span>
    </span>
    <span className="ff-position__ctl">
      <button type="button" className="ff-position__ghost is-retry" aria-label="Retry" onClick={onRetry} disabled={disabled}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11A8 8 0 1 0 12 20h8" /><polyline points="16 16 20 20 16 24" /></svg>
      </button><span className="ff-position__ctl-label">Retry</span>
    </span>
  </div>;
}
