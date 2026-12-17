import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motionLive } from '../../components/anim.js';
import { useNavigate, useParams } from 'react-router';
import { founderFlowPath, summarizeAssignedCreatorTypes } from '@proovd/shared';
import { FlowPage, HelpDrawer, startFlowTransition } from './FlowPage.js';
import { fetchMatches } from '../founder/api.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { REFERENCE_CREATOR_MATCHES } from './creator-matches-reference.js';
import { matchCountReveal, matchIntro, matchIntroBob, matchIntroExit, type MatchIntroParts } from './match-reveal.js';
import './match-sequence.css';

/**
 * How many affiliates Proovd set for this campaign, and what kinds of creator
 * they are. Read from the affiliates
 * Admin assigned before the invite went out (`GET …/matches`), never from a
 * number typed into the invitation. Null while it is still being read.
 */
export function matchSummary(channels: readonly (string | null)[] | null): { count: number; lines: string[] } | null {
  if (!channels) return null;
  return { count: channels.length, lines: summarizeAssignedCreatorTypes(channels)?.split(' · ') ?? [] };
}

/** One matched affiliate as this screen shows them: their kind of channel, and a face for the row under the line. */
export interface MatchFace { platform: string | null; photo: string | null; handle: string | null }

/** The pitch demo's sample campaign: its six sample creators, all on social media. */
const SAMPLE_MATCHES: MatchFace[] = REFERENCE_CREATOR_MATCHES.map((match) => ({ platform: 'social_creator', photo: match.avatar, handle: match.handle || match.name }));

/** The faces row shows this many, then "+N" for the rest. */
const FACES_SHOWN = 12;

/*
  The matches are read ahead, from Your details (2026-11-26), so the match
  screen opens on them. Its "Matches pending" stand-in showed for a moment
  first, and the owner did not want to see it. The read is used once and then
  forgotten, so coming back to the screen reads it again.
*/
const aheadOfTime = new Map<string, Promise<MatchFace[]>>();
export function clearMatchPrefetch() { aheadOfTime.clear(); }
export function prefetchMatchChannels(campaignId: string): Promise<MatchFace[]> {
  let read = aheadOfTime.get(campaignId);
  if (!read) {
    // A partnership the affiliate ended is over, as the parade and the matches screen count it.
    read = fetchMatches(campaignId).then(({ matches }) => matches.filter(match => match.state !== 'ended').map(match => ({ platform: match.platform, photo: match.photo, handle: match.handle })));
    read.catch(() => aheadOfTime.delete(campaignId));
    aheadOfTime.set(campaignId, read);
  }
  return read;
}
function takeMatchChannels(campaignId: string): Promise<MatchFace[]> {
  const read = prefetchMatchChannels(campaignId);
  aheadOfTime.delete(campaignId);
  return read;
}

/** A face's stand-in where there is no picture: the first letter of their handle. */
const initialOf = (face: MatchFace) => (Array.from((face.handle ?? '').replace(/^@/, '').trim())[0] ?? '').toUpperCase();

const STICKER='/assets/match-sticker.webp';
const CUPID='/assets/match-cupid.webp';
let artworkPreload:Promise<void>|null=null;
export function preloadMatchArtwork():Promise<void> {
  if(typeof Image==='undefined') return Promise.resolve();
  return artworkPreload ??= Promise.all([STICKER,CUPID].map(src=>new Promise<void>(resolve=>{
    const image=new Image(); image.onload=()=>{ void image.decode().catch(()=>{}).then(resolve); }; image.onerror=()=>resolve(); image.src=src;
  }))).then(()=>{});
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pageGsap=():any=>(typeof window==='undefined'?undefined:(window as unknown as {gsap?:unknown}).gsap);
const wantsMotion=()=>motionLive() && Boolean(pageGsap());

export function MatchStep() {
  const {campaignId=''}=useParams();
  const navigate=useNavigate();
  const root=useRef<HTMLDivElement>(null);
  const leaving=useRef(false);
  const sample=PITCH_DEMO && campaignId==='reference';
  const [faces,setFaces]=useState<MatchFace[]|null>(sample?SAMPLE_MATCHES:null);
  const channels=faces?faces.map(face=>face.platform):null;
  const [motion]=useState(wantsMotion);
  // The sticker has landed and is bobbing: the count may come in whenever the matches are read.
  const [introDone,setIntroDone]=useState(!motion);
  const bob=useRef<{kill:()=>void}|null>(null);
  useEffect(()=>{
    if(sample)return;
    let cancelled=false;
    void takeMatchChannels(campaignId).then(found=>{if(!cancelled)setFaces(found);}).catch(()=>{if(!cancelled)setFaces([]);});
    return()=>{cancelled=true;};
  },[campaignId,sample]);
  const advance=useCallback(()=>{
    if(leaving.current)return; leaving.current=true;
    startFlowTransition(1); void navigate(founderFlowPath('creator-payment',campaignId));
  },[campaignId,navigate]);
  const goBack=()=>{
    if(leaving.current)return;
    leaving.current=true;
    startFlowTransition(-1);
    void navigate(founderFlowPath('details',campaignId));
  };
  const parts=useCallback(():MatchIntroParts|null=>{
    const host=root.current; if(!host)return null;
    return {host,sticker:host.querySelector('[data-match-sticker]'),left:host.querySelector('[data-cupid=left]'),right:host.querySelector('[data-cupid=right]')};
  },[]);
  // "It's a match" starts at once, while the matches are still being read.
  useLayoutEffect(()=>{
    const gsap=pageGsap(); const intro=parts();
    if(!motion || !gsap || !intro)return;
    const ctx=gsap.context(()=>{
      matchIntro(gsap,intro).call(()=>{ bob.current=matchIntroBob(gsap,intro); setIntroDone(true); },[],'+=0.15');
    },intro.host);
    return()=>{ bob.current?.kill(); ctx.revert(); };
  },[motion,parts]);
  // Then, once both are ready, the count.
  useLayoutEffect(()=>{
    if(channels===null || !introDone || !root.current)return;
    const host=root.current;
    const gsap=pageGsap(); const intro=parts();
    if(!motion || !gsap || !intro){
      // Give the real results their full reading time, even on a slow request.
      const timer=window.setTimeout(advance,4500);
      return()=>clearTimeout(timer);
    }
    const result=host.querySelector('[data-match-result]');
    const countEl=host.querySelector<HTMLElement>('[data-match-count]');
    const ctx=gsap.context(()=>{
      bob.current?.kill(); bob.current=null;
      // The result stays hidden (match-sequence.css) until the sticker has gone.
      gsap.timeline({onComplete:advance})
        .add(matchIntroExit(gsap,intro),0)
        .set(result,{autoAlpha:1},0.3)
        .add(matchCountReveal(gsap,{
          heading:host.querySelector('.match-sequence__row h1'),
          countEl,
          target:channels.length,
          items:host.querySelectorAll('.match-sequence__types p'),
          subtitle:host.querySelector('.match-sequence__subtitle'),
        }),0.3)
        // Under the line, the affiliates' faces, each coming out from under the edge of the one before (2026-12-01).
        .fromTo(host.querySelectorAll('[data-match-face]'),{autoAlpha:0,y:18,scale:.55},{autoAlpha:1,y:0,scale:1,duration:.5,ease:'back.out(1.9)',stagger:.075},'>-0.2')
        .to(result,{y:-40,autoAlpha:0,duration:.45,ease:'power2.in'},'+=3');
    },host);
    return()=>ctx.revert();
  },[advance,faces,introDone,motion,parts]);
  const summary=matchSummary(channels);
  const count=summary && summary.count>0 ? summary.count : null;
  const lines=summary?.lines.length ? summary.lines : ['Finding the right creator types'];
  return <FlowPage pageId="match" param={campaignId}><div className="match-sequence" ref={root} data-phase={motion?'motion':'result'}>
    <header className="match-sequence__header"><img src="/assets/proovd-logo.svg" alt="Proovd"/><HelpDrawer pageId="match" param={campaignId} trigger={<button className="match-sequence__help">HELP</button>}/></header>
    {motion && <div className="match-sequence__intro" aria-hidden="true">
      <div className="match-sequence__group">
        <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid="left"><img src={CUPID} alt=""/></div>
        <img className="match-sequence__sticker" data-match-sticker src={STICKER} alt=""/>
        <div className="match-sequence__cupid match-sequence__cupid--right" data-cupid="right"><img src={CUPID} alt=""/></div>
      </div>
    </div>}
    {/* Nothing stands in while the matches are read: the sticker covers that moment, or the page simply waits. */}
    {summary && <section className="match-sequence__result" data-match-result aria-label="Your creator matches">
      <div className="match-sequence__copy"><div className="match-sequence__row"><h1>{count==null?'Matches pending':<><span data-match-count>{count}</span> {count===1?'Creator':'Creators'}</>}</h1><div className="match-sequence__types">{lines.map(line=><p key={line}>{line}</p>)}</div></div><p className="match-sequence__subtitle">{count ? 'In your category are ready to promote this' : 'We’re finding creators for your category'}</p>
        {/* Who they are, at a glance (2026-12-01, the owner: "add the images of the affiliates under that sentence circles overlapping"). */}
        {count ? <div className="match-sequence__faces" aria-hidden="true">
          {faces!.slice(0,FACES_SHOWN).map((face,index)=><span key={index} className="match-sequence__face" data-match-face style={{zIndex:FACES_SHOWN-index}}>{face.photo?<img src={face.photo} alt=""/>:<span>{initialOf(face)}</span>}</span>)}
          {faces!.length>FACES_SHOWN && <span className="match-sequence__face match-sequence__face--more" data-match-face><span>+{faces!.length-FACES_SHOWN}</span></span>}
        </div> : null}</div>
    </section>}
    {introDone && <nav className="match-sequence__actions" aria-label="Match navigation">
      <button type="button" onClick={goBack} aria-label="Back to Your details">Back</button>
      {summary && <button type="button" onClick={advance}>Lets start</button>}
    </nav>}
  </div></FlowPage>;
}
