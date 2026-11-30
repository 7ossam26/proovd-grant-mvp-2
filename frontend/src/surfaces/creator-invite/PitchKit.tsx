import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SellingGuide } from './CreatorResources.js';
import { CREATOR_GUIDES, GuideWords } from './creator-guides.js';
import { hooksFor, scriptsFor } from './campaign-manage-data.js';
import { hasFounderKit, type KitPitch } from './pitches.js';
import './pitch-kit.css';

type Preview = { title: string; content: ReactNode };

export function PitchKit({ pitch, showFounder = true, showResources = true }: { pitch: KitPitch; showFounder?: boolean; showResources?: boolean }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const titleId = useId();
  useEffect(() => {
    if (!preview) return;
    const node = dialog.current;
    if (node && !node.open) {
      if (node.showModal) node.showModal();
      else node.setAttribute('open', '');
    }
    return () => { if (node?.open) node.close?.(); trigger.current?.focus({ preventScroll: true }); };
  }, [preview]);
  function open(title: string, content: ReactNode, button: HTMLElement) {
    trigger.current = button;
    setPreview({ title, content });
  }
  const media = pitch.media;
  const visuals = media?.visuals ?? pitch.shots.map((src, index) => ({ src, kind: 'image' as const, label: `${pitch.product} product shot ${index + 1}`, caption: null }));
  const scripts = scriptsFor(pitch);
  const hooks = hooksFor(pitch);
  const resource = (name: string, detail: string, content: ReactNode) =>
    <button type="button" className="pitch-kit__resource" onClick={e => open(name, content, e.currentTarget)}>
      <span><strong>{name}</strong><small>{detail}</small></span><span aria-hidden="true">↗</span>
    </button>;

  return <div className="pitch-kit" data-pitch-kit>
    {showFounder && hasFounderKit(pitch) && <section className="pitch-kit__group" aria-label="Founder materials">
      <h2>From {pitch.founder ?? pitch.product}</h2>
      {visuals.length > 0 && <div className="pitch-kit__gallery">{visuals.map((item, i) =>
        <button key={item.src} type="button" aria-label={`${item.kind === 'video' ? 'Play' : 'Open'} ${item.label}`}
          onClick={e => open(item.label, <>{item.kind === 'image' ? <img src={item.src} alt={item.label} /> : <video controls playsInline autoPlay src={item.src} aria-label={item.label} />}{item.caption && <p>{item.caption}</p>}</>, e.currentTarget)}>
          {item.kind === 'image' ? <img loading="lazy" src={item.src} alt="" /> : <video muted playsInline preload="metadata" src={item.src} />}
          <span>{item.kind === 'video' ? '▶ Video' : `Photo ${i + 1}`}</span>
        </button>
      )}</div>}
      {(media?.audio || media?.transcript || pitch.interview) && <div className="pitch-kit__interview">
        <strong>{pitch.interview ? 'Founder interview · narrated sample' : 'Founder interview'}</strong>
        {media?.audio && <audio controls preload="none" src={media.audio.src} aria-label="Listen to the founder interview" />}
        {media?.transcript && <details><summary>Read the transcript</summary><p className="pitch-kit__transcript">{media.transcript}</p></details>}
      </div>}
      {(pitch.logo || pitch.colors.length > 0 || pitch.tones.length > 0) && <div className="pitch-kit__brand">
        {pitch.logo && <button type="button" aria-label={`Open ${pitch.product} logo`} onClick={e => open(`${pitch.product} logo`, <img src={pitch.logo!} alt={`${pitch.product} logo`} />, e.currentTarget)}><img src={pitch.logo} alt="" /></button>}
        <div><strong>Brand kit</strong><div className="pitch-kit__colors">{pitch.colors.map((color, i) => <span key={i} style={{ background: color }} title={color} aria-label={color} role="img" />)}</div>
        {pitch.tones.length > 0 && <small>{pitch.tones.map(tone => tone.label).join(' · ')}</small>}</div>
      </div>}
    </section>}
    {showResources && <section className="pitch-kit__group" aria-label="Proovd resources">
      <h2>Ready for you from Proovd</h2>
      <div className="pitch-kit__resources">
        {resource('Campaign scripts', '15, 30 and 90 seconds', <>{scripts.map(script => <section key={script.seconds}><h3>{script.seconds} seconds · {script.name}</h3><dl>{script.beats.map(beat => <div key={beat.at}><dt>{beat.at}</dt><dd>{beat.line}</dd></div>)}</dl></section>)}</>)}
        {resource('Opening hooks', `First lines for ${pitch.product}`, <ul>{hooks.map((hook, i) => <li key={i}>{hook}</li>)}</ul>)}
        {resource('Editing guide', 'Shots, sound and captions', <GuideWords blocks={editingBlocks} />)}
        {resource('More posting guides', 'Selling, captions and email templates', <><SellingGuide />{CREATOR_GUIDES.filter(guide => guide.id !== 'editing').map(guide => <details key={guide.id}><summary>{guide.title}</summary><GuideWords blocks={[...guide.left, ...guide.right]} /></details>)}</>)}
      </div>
    </section>}
    {preview && createPortal(<dialog className="pitch-kit-dialog" ref={dialog} aria-labelledby={titleId} onCancel={e => { e.preventDefault(); setPreview(null); }} onClick={e => { if (e.target === e.currentTarget) setPreview(null); }}>
      <div><header><h2 id={titleId}>{preview.title}</h2><button type="button" autoFocus onClick={() => setPreview(null)}>Close</button></header>{preview.content}</div>
    </dialog>, document.body)}
  </div>;
}

const editingGuide = CREATOR_GUIDES.find(guide => guide.id === 'editing')!;
const editingBlocks = [...editingGuide.left, ...editingGuide.right];

