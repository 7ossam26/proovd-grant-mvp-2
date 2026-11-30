/**
 * Admin's Settings tab (2026-11-30): the keys for the services Proovd runs on, in the panel's own frame and language
 * (`PanelShell`, `/admin-founders.css`). Today one: the Apify token Admin's account imports run on (the owner: an
 * Apify "link changer" in Admin; asked what it should change, "The token").
 *
 * The card says which token is in use, the one saved here or the server's own, by its last four characters, and
 * whose Apify account it is. A new one is pasted and checked with Apify before it is kept; the token itself never
 * comes back to the page. Saving and going back to the server's ask for a recent sign-in, as every sensitive Admin
 * change does.
 */

import { useEffect, useId, useState, type FormEvent } from 'react';
import { AdminRequestError, clearApifyToken, fetchApifyStatus, saveApifyToken, type ApifyStatus } from '../api.js';
import { PanelShell } from '../PanelShell.js';
import './settings.css';

export function SettingsPanel() {
  return (
    <PanelShell>
      <section className="directory" id="main">
        <div className="directory-heading">
          <div>
            <p>Settings</p>
            <h1>Settings</h1>
            <span>The keys for the services Proovd runs on.</span>
          </div>
        </div>
        <div className="record-groups admin-settings">
          <ApifyCard />
        </div>
      </section>
    </PanelShell>
  );
}

const failed = (caught: unknown, fallback: string) =>
  caught instanceof AdminRequestError ? [caught.detail.whatHappened, caught.detail.next].filter(Boolean).join(' ') || fallback : fallback;

const savedOn = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** What the card says is in use, in a line. */
function inUse(status: ApifyStatus): string {
  if (status.source === 'admin') return `The token saved here, ending ${status.last4}`;
  if (status.source === 'server') return `The server’s own token, ending ${status.last4}`;
  return 'None. Account imports can’t run until there is one.';
}

export function ApifyCard() {
  const id = useId();
  const [status, setStatus] = useState<ApifyStatus | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    fetchApifyStatus().then(
      ({ apify }) => { if (live) setStatus(apify); },
      (caught: unknown) => { if (live) setProblem(failed(caught, 'Where the Apify token stands couldn’t be read. Reload to try again.')); },
    );
    return () => { live = false; };
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!token.trim()) return setNote({ text: 'Paste the new token first.', bad: true });
    setBusy(true);
    setNote(null);
    try {
      const { apify } = await saveApifyToken(token.trim());
      setStatus(apify);
      setToken('');
      setNote({ text: `Saved. Account imports run on it from now on${apify.account ? `, on ${apify.account}’s Apify account` : ''}.`, bad: false });
    } catch (caught: unknown) {
      setNote({ text: failed(caught, 'The token wasn’t saved. Nothing has changed.'), bad: true });
    } finally {
      setBusy(false);
    }
  }

  async function backToServer() {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const { apify } = await clearApifyToken();
      setStatus(apify);
      setNote({ text: apify.source === 'server' ? 'Back on the server’s own token.' : 'Removed. There is no Apify token now.', bad: false });
    } catch (caught: unknown) {
      setNote({ text: failed(caught, 'Nothing has changed. Try again.'), bad: true });
    } finally {
      setBusy(false);
    }
  }

  const saved = status?.source === 'admin' || status?.unreadable;
  return (
    <section className="record-group page-extras admin-apify" aria-labelledby={`${id}-title`} aria-busy={!status && !problem}>
      <header>
        <h2 id={`${id}-title`}>Apify</h2>
        <span>{!status ? (problem ? 'Couldn’t be read' : 'Loading') : status.source === 'admin' ? 'Saved here' : status.source === 'server' ? 'Server’s token' : 'Not connected'}</span>
      </header>
      <div className="page-extras__body">
        <p className="page-extras__hint">
          Runs Admin’s account imports: the Instagram, YouTube and X stats on an affiliate’s record, and full TikTok reads.
          Each import uses Apify credits on the account the token belongs to.
        </p>
        {problem && <p className="page-extras__hint page-extras__bad" role="alert">{problem}</p>}
        {status && (
          <dl className="admin-apify__facts">
            <div><dt>In use</dt><dd>{inUse(status)}</dd></div>
            {status.source !== 'none' && <div><dt>Apify account</dt><dd>{status.account ?? 'Couldn’t be checked just now'}</dd></div>}
            {status.source === 'admin' && status.savedAt && <div><dt>Saved</dt><dd>{savedOn(status.savedAt)}{status.savedBy ? `, by ${status.savedBy}` : ''}</dd></div>}
          </dl>
        )}
        {status?.unreadable && (
          <p className="page-extras__hint page-extras__bad" role="alert">
            The token saved here can’t be opened any more, because the server’s secret changed. {status.source === 'server' ? 'The server’s own is in use until you paste it again.' : 'Paste it again.'}
          </p>
        )}
        <form id={`${id}-form`} onSubmit={(event) => void save(event)} noValidate>
          <label className="page-extras__field">
            <span>{status?.source === 'none' ? 'Apify token' : 'New token'}</span>
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              placeholder="apify_api_…"
              value={token}
              disabled={busy || !status}
              aria-describedby={`${id}-where`}
              onChange={(event) => { setToken(event.target.value); setNote(null); }}
            />
          </label>
          <p className="page-extras__hint" id={`${id}-where`}>
            In Apify Console: Settings, API &amp; Integrations. Apify is asked whose it is before it’s saved, and it’s kept encrypted.
          </p>
        </form>
      </div>
      <div className="record-group__footer">
        <button type="submit" form={`${id}-form`} disabled={busy || !status}>{busy ? 'Checking…' : 'Check and save'}</button>
        {saved && (
          <button type="button" disabled={busy} onClick={() => void backToServer()}>
            {status?.serverToken ? 'Use the server’s token' : 'Remove the saved token'}
          </button>
        )}
        {note && <small role="status" className={note.bad ? 'page-extras__bad' : undefined}>{note.text}</small>}
      </div>
    </section>
  );
}
