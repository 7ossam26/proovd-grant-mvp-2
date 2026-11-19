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
        // The group waits hidden for the motion to bring it in; here it just shows.
        if(intro instanceof HTMLElement) intro.style.visibility='visible';
        const first=window.setTimeout(()=>{if(intro instanceof HTMLElement) intro.style.visibility=''; host.dataset.phase='result';},1500);
        const last=window.setTimeout(advance,4000);
        dispose=()=>{clearTimeout(first);clearTimeout(last);}; return;
      }
      /*
        2026-11-16: about 4.9s end to end (it was 7.6s).

        "It's a match" (~2.2s): the cupids glide in from the left and right
        edges to either side of the sticker while it settles in, hold a beat
        while they bob, then glide back out to their own sides as the sticker
        shrinks away. Then the count (~2.7s): the number counts up, the creator
        types arrive one after another, the line under them follows, a short
        hold, and it lifts away.
      */
      const sticker=host.querySelector('[data-match-sticker]');
      const left=host.querySelector('[data-cupid=left]');
      const right=host.querySelector('[data-cupid=right]');
      const countEl=host.querySelector<HTMLElement>('[data-match-count]');
      const target=Number(countEl?.textContent ?? '0');
      const off=()=>window.innerWidth*.6;
      const ctx=gsap.context(()=>{
        gsap.set(result,{autoAlpha:0});
        gsap.set(intro,{autoAlpha:1});
        const counter={v:0};
        gsap.timeline({onComplete:advance})
          .fromTo(sticker,{scale:.82,autoAlpha:0},{scale:1,autoAlpha:1,duration:.6,ease:'back.out(1.5)'},0)
          .fromTo(left,{x:()=>-off(),rotate:-8},{x:0,rotate:0,duration:.75,ease:'power3.out'},0)
          .fromTo(right,{x:()=>off(),rotate:8},{x:0,rotate:0,duration:.75,ease:'power3.out'},0)
          .to([left,right],{y:-8,duration:.4,ease:'sine.inOut',yoyo:true,repeat:1},.75)
          .to(left,{x:()=>-off(),rotate:-6,duration:.55,ease:'power2.in'},1.6)
          .to(right,{x:()=>off(),rotate:6,duration:.55,ease:'power2.in'},1.6)
          .to(sticker,{scale:.9,autoAlpha:0,duration:.4,ease:'power2.in'},1.75)
          .set(host,{attr:{'data-phase':'result'}})
          .fromTo(result,{autoAlpha:0},{autoAlpha:1,duration:.01})
          .fromTo(host.querySelector('.match-sequence__row h1'),{y:24,autoAlpha:0},{y:0,autoAlpha:1,duration:.5,ease:'power3.out'},'<')
          .to(counter,{v:target,duration:.6,ease:'power2.out',onUpdate:()=>{if(countEl&&target)countEl.textContent=String(Math.round(counter.v));}},'<')
          .fromTo(host.querySelectorAll('.match-sequence__types p'),{x:18,autoAlpha:0},{x:0,autoAlpha:1,duration:.4,stagger:.08,ease:'power3.out'},'<.15')
          .fromTo(host.querySelector('.match-sequence__subtitle'),{y:12,autoAlpha:0},{y:0,autoAlpha:1,duration:.4,ease:'power3.out'},'<.1')
          .to(result,{y:-40,autoAlpha:0,duration:.45,ease:'power2.in'},'+=1.5');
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
    {/* The sticker and its two cupids are one group. */}
    <div className="match-sequence__intro" data-match-intro>
      <div className="match-sequence__group">
        <div className="match-sequence__cupid match-sequence__cupid--left" data-cupid="left"><img src={CUPID} alt=""/></div>
        <img className="match-sequence__sticker" data-match-sticker src={STICKER} alt="It's a match!"/>
        <div className="match-sequence__cupid match-sequence__cupid--right" data-cupid="right"><img src={CUPID} alt=""/></div>
      </div>
    </div>
    <section className="match-sequence__result" data-match-result aria-label="Your affiliate matches">
      <div className="match-sequence__copy"><div className="match-sequence__row"><h1>{count==null?'Matches pending':<><span data-match-count>{count}</span> {count===1?'Affiliate':'Affiliates'}</>}</h1><div className="match-sequence__types">{lines.map(line=><p key={line}>{line}</p>)}</div></div><p className="match-sequence__subtitle">{count ? 'In your category are ready to promote this' : 'We’re finding affiliates for your category'}</p></div>
    </section>
  </main></FlowPage>;
}
