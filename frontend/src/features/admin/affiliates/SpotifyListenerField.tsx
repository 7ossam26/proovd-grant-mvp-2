import { useId, useState } from 'react';
import { SHOWCASE_LIMITS } from '@proovd/shared';

const number = String.raw`((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?[KMB]?)`;
const labelFirst = new RegExp('^Spotify audience[\\s:]+' + number + '$', 'i');
const numberFirst = new RegExp('^' + number + '[\\s:]+Spotify audience$', 'i');

export function SpotifyListenerField({ value, disabled, published, onChange }: {
  value?: string | null; disabled?: boolean; published?: boolean; onChange: (audience: string) => void;
}) {
  const help = useId();
  const [problem, setProblem] = useState('');
  return <div className="add-affiliate-audience">
    <label>Spotify listeners
      <input value={value ?? ''} disabled={disabled} maxLength={SHOWCASE_LIMITS.audience} autoComplete="off"
        placeholder="e.g. 12,500 monthly listeners" aria-describedby={help}
        onChange={event => { setProblem(''); onChange(event.target.value); }}
        onPaste={event => {
          const text = event.clipboardData.getData('text/plain').trim();
          const otherMetric = /\b(?:plays?|downloads?|streams?|followers?|ratings?|subscribers?)\b/i.test(text);
          if (!otherMetric && !/\bSpotify audience\b/i.test(text) && !/[\r\n]/.test(text)) return;
          event.preventDefault();
          const match = labelFirst.exec(text) ?? numberFirst.exec(text);
          if (!match) { setProblem('Copy the Spotify audience total for one reporting period.'); return; }
          setProblem('');
          onChange(match[1] + ' listeners');
        }} />
    </label>
    <small id={help} aria-live="polite">{problem || (published ? 'From the publisher’s show description.' :
      'You can paste the show’s Spotify audience total from Spotify for Creators → Analytics → Audience.')}</small>
  </div>;
}
