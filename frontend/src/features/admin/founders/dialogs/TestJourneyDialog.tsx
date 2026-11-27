import { useState } from 'react';
import { AdminRequestError, restartFounderTestJourney, type TestJourneyRestartResult } from '../api.js';
import { Overlay } from './Overlay.js';

export function TestJourneyDialog({ prospectId, campaignId, name, onRestart, onClose }: {
  prospectId: string; campaignId: string; name: string; onRestart: () => void; onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TestJourneyRestartResult | null>(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function restart() {
    setBusy(true);
    setError('');
    try {
      const result = await restartFounderTestJourney(prospectId, campaignId);
      setResult(result);
      onRestart();
    } catch (cause) {
      setError(cause instanceof AdminRequestError ? cause.detail.whatHappened ?? cause.detail.title : 'Could not reach Proovd. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setNotice('Link copied.');
    } catch {
      setNotice('Open the invitation and copy its address.');
    }
  }

  return <Overlay label="Restart test journey" onClose={onClose}>
    <p className="dialog-kicker">Local testing</p>
    <h2>{result ? 'Your test invitations are ready' : `Restart the test journey for ${name}?`}</h2>
    {result ? <>
      <label htmlFor="test-journey-link">Founder invitation link</label>
      <div className="invite-link-row">
        <input id="test-journey-link" value={result.invitationUrl} readOnly onFocus={event => event.currentTarget.select()} />
        <button type="button" onClick={() => void copy(result.invitationUrl)}>Copy link</button>
      </div>
      {result.affiliates.length > 0 && <section>
        <h3>Affiliate invitations</h3>
        <ul>{result.affiliates.map(affiliate => <li key={affiliate.prospectId}>
          <strong>{affiliate.name}</strong>{' '}
          {affiliate.invitationUrl ? <>
            <a href={affiliate.invitationUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open invitation for ${affiliate.name}`}>Open invitation</a>{' '}
            <button type="button" aria-label={`Copy link for ${affiliate.name}`} onClick={() => void copy(affiliate.invitationUrl!)}>Copy link</button>
          </> : <span>{affiliate.shared === 'account' ? 'Uses their existing login.' : 'Use Copy link on their affiliate record.'}</span>}
        </li>)}</ul>
      </section>}
      {notice && <p role="status">{notice}</p>}
      <div className="dialog-actions">
        <a href={result.invitationUrl} target="_blank" rel="noopener noreferrer">Open test invitation</a>
        <button type="button" onClick={onClose}>Done</button>
      </div>
    </> : <>
      <p>The new invitation keeps the Invite page details, suggested picture, and affiliate selections. The previous run is archived and its link stops working.</p>
      <p>{name} and affiliates assigned only to this founder can sign up again with the same emails. Their old links and sessions expire.</p>
      <p>Every selected affiliate starts this campaign again at the same percentage. Affiliates on other active campaigns keep their shared login or invitation.</p>
      {error && <p role="alert">{error}</p>}
      <div className="dialog-actions">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button className="primary" type="button" disabled={busy} onClick={() => void restart()}>
          {busy ? 'Restarting…' : 'Restart and get link'}
        </button>
      </div>
    </>}
  </Overlay>;
}
