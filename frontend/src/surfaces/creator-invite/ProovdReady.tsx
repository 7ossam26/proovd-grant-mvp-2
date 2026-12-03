import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { CheckIcon, CopyIcon } from './CampaignCard.js';
import { hooksText, scriptText, scriptsFor, slugOf, socialKitFiles, type KitFile } from './campaign-manage-data.js';
import { linkText } from './creator-home-data.js';
import { GuideShelf } from './CreatorResources.js';
import type { Invite } from './invite.js';
import type { Pitch } from './pitches.js';
import { kitBytes, saveFile, zipBlob } from './zip.js';
import './campaign-manage.css';
import './proovd-ready.css';

/*
 * Ready for you from Proovd (2026-11-30, the owner: make them "look like the ones in the manage campaign and
 * affiliate resources", and give them a screen of their own in the pitch). Proovd's own help for this campaign,
 * drawn with the parts it has where the Creator meets it later: a campaign's page in Management has the script
 * cards and the hooks and social media kit cards; Resources has the creator library's books. The founder's
 * application shows it under the founder's materials, and the pitch on its own beat before the heads-up.
 */
export function ProovdReady({ invite, pitch, compact = false }: {
  invite: Invite;
  pitch: Pitch;
  /**
   * The pitch's own beat, on one screen (2026-12-01). Since 2026-12-03 (owner) without the scripts, which wait on the
   * campaign's page and in the application, and the kits and the library larger in the room they leave.
   */
  compact?: boolean;
}) {
  const library = useId();
  return <div className={`ci-ready${compact ? ' ci-ready--compact' : ''}`}>
    {!compact && <ScriptCards invite={invite} pitch={pitch} />}
    <Kits invite={invite} pitch={pitch} />
    <h3 className="ci-manage__subtitle" id={library}>The creator library</h3>
    <div className="ci-ready__shelf" role="group" aria-labelledby={library}><GuideShelf /></div>
  </div>;
}

/** Builds a zip of the files and hands it over. Says it's busy while the files come down. */
export function useZipDownload(files: readonly KitFile[], name: string) {
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (busy) return;
    setBusy(true);
    try {
      saveFile(name, zipBlob(await kitBytes(files)));
    } finally {
      setBusy(false);
    }
  };
  return { busy, start: () => void start() };
}

/** A card for each script, 15, 30 and 90 seconds: what it is, and a way to copy it or take it as a file. */
export function ScriptCards({ invite, pitch, compact = false }: { invite: Invite; pitch: Pitch; compact?: boolean }) {
  const scripts = useMemo(() => scriptsFor(pitch), [pitch]);
  const link = linkText(invite, pitch);
  const [copied, setCopied] = useState<number | null>(null);
  const scriptsTitle = useId();

  useEffect(() => {
    if (copied === null) return;
    const timer = window.setTimeout(() => setCopied(null), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copyScript = async (seconds: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(seconds);
    } catch { /* Download script has the same text */ }
  };

  return <>
    <h3 className="ci-manage__subtitle" id={scriptsTitle}>Download scripts</h3>
    <ul className="ci-manage__scripts" aria-labelledby={scriptsTitle}>
      {scripts.map(script => {
        const text = scriptText(pitch, script, link);
        const length = `${script.seconds} second script`;
        return <li key={script.seconds}>
          <article className="ci-manage__script">
            <p className="ci-manage__secs">{script.seconds}s</p>
            <h4 className="ci-manage__script-name">{script.name}</h4>
            <p className="ci-manage__script-blurb">{script.blurb}</p>
            <div className="ci-manage__script-actions">
              <button type="button" className={`ci-manage__script-copy${copied === script.seconds ? ' is-copied' : ''}`} onClick={() => void copyScript(script.seconds, text)}>
                {copied === script.seconds ? <CheckIcon /> : <CopyIcon />}
                <span className="ci-manage__script-word">{copied === script.seconds ? 'Copied' : compact ? 'Copy' : 'Copy script'}</span><span className="sr-only">, the {length}</span>
              </button>
              <button type="button" className="ci-manage__script-get" onClick={() => saveFile(`${slugOf(pitch.product)}-${script.seconds}s-script.txt`, new Blob([`${text}\n`], { type: 'text/plain;charset=utf-8' }))}>
                <DownloadIcon /><span className="ci-manage__script-word">{compact ? 'Download' : 'Download script'}</span><span className="sr-only">, the {length}</span>
              </button>
            </div>
          </article>
        </li>;
      })}
    </ul>
  </>;
}

/** One of the downloads under the scripts: its picture, what it is, and the round button; the whole card presses it. */
function KitCard({ tone, icon, title, line, label, busy = false, onGet }: {
  tone: 'hooks' | 'social';
  icon: ReactNode;
  title: string;
  line: string;
  label: string;
  busy?: boolean;
  onGet: () => void;
}) {
  return <div className={`ci-manage__kit ci-manage__kit--${tone}`}>
    <span className="ci-manage__kit-icon" aria-hidden="true">{icon}</span>
    <div className="ci-manage__kit-words">
      <h3>{title}</h3>
      <p>{line}</p>
    </div>
    <button type="button" className="ci-manage__kit-get" onClick={onGet} aria-busy={busy || undefined} aria-label={label}><DownloadIcon /></button>
  </div>;
}

/** The hooks, as a page of text, beside the social media kit, zipped. */
export function Kits({ invite, pitch }: { invite: Invite; pitch: Pitch }) {
  const files = useMemo(() => socialKitFiles(invite, pitch), [invite, pitch]);
  const kit = useZipDownload(files, `${slugOf(pitch.product)}-social-media-kit.zip`);
  const saveHooks = () => saveFile(`${slugOf(pitch.product)}-hooks.txt`, new Blob([hooksText(pitch, linkText(invite, pitch))], { type: 'text/plain;charset=utf-8' }));
  return <div className="ci-manage__kits" id="hooks">
    <KitCard tone="hooks" icon={<HookIcon />} title="Hooks" line="Openers that grab them in the first three seconds." label="Download the hooks" onGet={saveHooks} />
    <KitCard
      tone="social"
      icon={<InstagramIcon />}
      title="Social media kit"
      line="Scroll-stopping posts & stories, no design degree needed."
      label={kit.busy ? 'Packing the social media kit' : 'Download the social media kit'}
      busy={kit.busy}
      onGet={kit.start}
    />
  </div>;
}

function DownloadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" /></svg>;
}
/** The owner's hook (2026-12-03): its drawing, filled with the card's own ink (campaign-manage.css). */
function HookIcon() {
  return <span className="ci-manage__hook" aria-hidden="true" />;
}
function InstagramIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17" cy="7" r=".6" /></svg>;
}
