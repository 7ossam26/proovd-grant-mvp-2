import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { founderFlowPath, summarizeAssignedCreatorTypes } from '@proovd/shared';
import { FlowPage, HelpDrawer, startFlowTransition } from './FlowPage.js';
import { fetchMatches } from '../founder/api.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { REFERENCE_CREATOR_MATCHES } from './creator-matches-reference.js';
import './match-sequence.css';

/**
 * What "It's a match" says (2026-11-16): how many affiliates Proovd set for
 * this campaign, and what kinds of creator they are. Read from the affiliates
 * Admin assigned before the invite went out (`GET …/matches`), never from a
 * number typed into the invitation. Null while it is still being read.
 */
export function matchSummary(channels: readonly (string | null)[] | null): { count: number; lines: string[] } | null {
  if (!channels) return null;
  return { count: channels.length, lines: summarizeAssignedCreatorTypes(channels)?.split(' · ') ?? [] };
}

/** The pitch demo's sample campaign: its six sample creators, all on social media. */
const SAMPLE_CHANNELS = REFERENCE_CREATOR_MATCHES.map(() => 'social_creator');

const STICKER='/assets/match-sticker.png';
const CUPID='/assets/match-cupid.png';
let artworkPreload:Promise<void>|null=null;
export function preloadMatchArtwork():Promise<void> {
  if(typeof Image==='undefined') return Promise.resolve();
  return artworkPreload ??= Promise.all([STICKER,CUPID].map(src=>new Promise<void>(resolve=>{
    const image=new Image(); image.onload=()=>{ void image.decode().catch(()=>{}).then(resolve); }; image.onerror=()=>resolve(); image.src=src;
  }))).then(()=>{});
}
export function MatchStep() {
  const {campaignId=''}=useParams();
  const navigate=useNavigate();
  const root=useRef<HTMLElement>(null);
  const leaving=useRef(false);
  const sample=PITCH_DEMO && campaignId==='reference';
  const [channels,setChannels]=useState<(string|null)[]|null>(sample?SAMPLE_CHANNELS:null);
  useEffect(()=>{
    if(sample)return;
    let cancelled=false;
    // A partnership the affiliate ended is over, as the parade and the matches screen count it.
    void fetchMatches(campaignId).then(({matches})=>{if(!cancelled)setChannels(matches.filter(match=>match.state!=='ended').map(match=>match.platform));}).catch(()=>{if(!cancelled)setChannels([]);});
    return()=>{cancelled=true;};
  },[campaignId,sample]);
  const advance=useCallback(()=>{
    if(leaving.current)return; leaving.current=true;
    startFlowTransition(1); void navigate(founderFlowPath('creator-payment',campaignId));
  },[campaignId,navigate]);
  useLayoutEffect(()=>{
    let cancelled=false;
    let dispose=()=>{};
    void preloadMatchArtwork().then(()=>{
      if(cancelled || !root.current)return;
      const host=root.current;
      const intro=host.querySelector('[data-match-intro]');
      const result=host.querySelector('[data-match-result]');
      // GSAP is loaded by the shared application shell.
      const gsap=(window as unknown as {gsap?:any}).gsap;
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if(!gsap || reduced){
        const first=window.setTimeout(()=>{host.dataset.phase='result';},2000);
        const last=window.setTimeout(advance,6000);
        dispose=()=>{clearTimeout(first);clearTimeout(last);}; return;
      }
      // Phones: the "It's a match" sticker comes, holds and goes in 1.8s rather than 3s.
      const pace=window.matchMedia('(max-width: 600px)').matches ? .6 : 1;
      const ctx=gsap.context(()=>{
        gsap.set(result,{autoAlpha:0});
        gsap.timeline({onComplete:advance})
          .fromTo(intro,{y:100,autoAlpha:0,scale:.94},{y:0,autoAlpha:1,scale:1,duration:.85*pace,ease:'power3.out'})
          .to(intro,{y:-35,duration:1.35*pace,ease:'none'})
          .to(intro,{y:()=>-window.innerHeight,autoAlpha:0,duration:.85*pace,ease:'power2.in'})
          .set(host,{attr:{'data-phase':'result'}})
          .fromTo(result,{y:100,autoAlpha:0},{y:0,autoAlpha:1,duration:.8,ease:'power3.out'},'-=.15')
          .fromTo(host.querySelectorAll('[data-cupid]'),{y:140,autoAlpha:0},{y:0,autoAlpha:1,duration:.85,stagger:.1,ease:'power3.out'},'<')
          .to(result,{y:()=>-window.innerHeight,autoAlpha:0,duration:.9,ease:'power2.inOut'},'+=3');
      },host);
      dispose=()=>ctx.revert();
    });
    return()=>{cancelled=true;dispose();};
  },[advance]);
  const summary=matchSummary(channels);
  const count=summary && summary.count>0 ? summary.count : null;
  const lines=summary?.lines.length ? summary.lines : ['Finding the right creator types'];
  return <FlowPage pageId="match" param={campaignId}><main className="match-sequence" ref={root} data-phase="intro">
    <header className="match-sequence__header"><img src="/assets/proovd-logo.svg" alt="Proovd"/><HelpDrawer pageId="match" param={campaignId} trigger={<button className="match-sequence__help">HELP</button>}/></header>
    <div className="match-sequence__intro" data-match-intro><img src={STICKER} alt="It's a match!"/></div>
    <section className="match-sequence__result" data-match-result aria-label="Your affiliate matches">
      <div className="match-sequence__copy"><div className="match-sequence__row"><h1>{count==null?'Matches pending':`${count} ${count===1?'Affiliate':'Affiliates'}`}</h1><div className="match-sequence__types">{lines.map(line=><p key={line}>{line}</p>)}</div></div><p className="match-sequence__subtitle">{count ? 'In your category are ready to promote this' : 'We’re finding affiliates for your category'}</p></div>
      <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid><img src={CUPID} alt=""/></div><div className="match-sequence__cupid match-sequence__cupid--right" data-cupid><img src={CUPID} alt=""/></div>
    </section>
  </main></FlowPage>;
}
