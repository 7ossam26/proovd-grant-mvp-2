import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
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

/** The pitch demo's sample campaign: its six sample creators, all on social media. */
const SAMPLE_CHANNELS = REFERENCE_CREATOR_MATCHES.map(() => 'social_creator');

/*
  The matches are read ahead, from Your details (2026-11-26), so the match
  screen opens on them. Its "Matches pending" stand-in showed for a moment
  first, and the owner did not want to see it. The read is used once and then
  forgotten, so coming back to the screen reads it again.
*/
const aheadOfTime = new Map<string, Promise<(string | null)[]>>();
export function prefetchMatchChannels(campaignId: string): Promise<(string | null)[]> {
  let read = aheadOfTime.get(campaignId);
  if (!read) {
    // A partnership the affiliate ended is over, as the parade and the matches screen count it.
    read = fetchMatches(campaignId).then(({ matches }) => matches.filter(match => match.state !== 'ended').map(match => match.platform));
    read.catch(() => aheadOfTime.delete(campaignId));
    aheadOfTime.set(campaignId, read);
  }
  return read;
}
function takeMatchChannels(campaignId: string): Promise<(string | null)[]> {
  const read = prefetchMatchChannels(campaignId);
  aheadOfTime.delete(campaignId);
  return read;
}

const STICKER='/assets/match-sticker.png';
const CUPID='/assets/match-cupid.png';
let artworkPreload:Promise<void>|null=null;
export function preloadMatchArtwork():Promise<void> {
  if(typeof Image==='undefined') return Promise.resolve();
  return artworkPreload ??= Promise.all([STICKER,CUPID].map(src=>new Promise<void>(resolve=>{
    const image=new Image(); image.onload=()=>{ void image.decode().catch(()=>{}).then(resolve); }; image.onerror=()=>resolve(); image.src=src;
  }))).then(()=>{});
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pageGsap=():any=>(typeof window==='undefined'?undefined:(window as unknown as {gsap?:unknown}).gsap);
const wantsMotion=()=>Boolean(pageGsap()) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function MatchStep() {
  const {campaignId=''}=useParams();
  const navigate=useNavigate();
  const root=useRef<HTMLElement>(null);
  const leaving=useRef(false);
  const sample=PITCH_DEMO && campaignId==='reference';
  const [channels,setChannels]=useState<(string|null)[]|null>(sample?SAMPLE_CHANNELS:null);
  const [motion]=useState(wantsMotion);
  // The sticker has landed and is bobbing: the count may come in whenever the matches are read.
  const [introDone,setIntroDone]=useState(!motion);
  const bob=useRef<{kill:()=>void}|null>(null);
  useEffect(()=>{
    if(sample)return;
    let cancelled=false;
    void takeMatchChannels(campaignId).then(found=>{if(!cancelled)setChannels(found);}).catch(()=>{if(!cancelled)setChannels([]);});
    return()=>{cancelled=true;};
  },[campaignId,sample]);
  const advance=useCallback(()=>{
    if(leaving.current)return; leaving.current=true;
    startFlowTransition(1); void navigate(founderFlowPath('creator-payment',campaignId));
  },[campaignId,navigate]);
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
        .to(result,{y:-40,autoAlpha:0,duration:.45,ease:'power2.in'},'+=3');
    },host);
    return()=>ctx.revert();
  },[advance,channels,introDone,motion,parts]);
  const summary=matchSummary(channels);
  const count=summary && summary.count>0 ? summary.count : null;
  const lines=summary?.lines.length ? summary.lines : ['Finding the right creator types'];
  return <FlowPage pageId="match" param={campaignId}><main className="match-sequence" ref={root} data-phase={motion?'motion':'result'}>
    <header className="match-sequence__header"><img src="/assets/proovd-logo.svg" alt="Proovd"/><HelpDrawer pageId="match" param={campaignId} trigger={<button className="match-sequence__help">HELP</button>}/></header>
    {motion && <div className="match-sequence__intro" aria-hidden="true">
      <div className="match-sequence__group">
        <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid="left"><img src={CUPID} alt=""/></div>
        <img className="match-sequence__sticker" data-match-sticker src={STICKER} alt=""/>
        <div className="match-sequence__cupid match-sequence__cupid--right" data-cupid="right"><img src={CUPID} alt=""/></div>
      </div>
    </div>}
    {/* Nothing stands in while the matches are read: the sticker covers that moment, or the page simply waits. */}
    {summary && <section className="match-sequence__result" data-match-result aria-label="Your affiliate matches">
      <div className="match-sequence__copy"><div className="match-sequence__row"><h1>{count==null?'Matches pending':<><span data-match-count>{count}</span> {count===1?'Affiliate':'Affiliates'}</>}</h1><div className="match-sequence__types">{lines.map(line=><p key={line}>{line}</p>)}</div></div><p className="match-sequence__subtitle">{count ? 'In your category are ready to promote this' : 'We’re finding affiliates for your category'}</p></div>
    </section>}
  </main></FlowPage>;
}
