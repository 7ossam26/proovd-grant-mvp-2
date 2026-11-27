import { FlowHeading } from './FlowHeading.js';
import { FlowPageHeader, FlowBackButton } from './FlowMobileChrome.js';
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { boxIn, plansFromAdd, stageRelayIn } from '../../components/anim.js';
import { HelpDrawer, flowDirection } from './FlowPage.js';
import './plans-editor.css';
import { PlansPreview } from './PlansPreview.js';
import { CHECKOUT_PHONE, usePhoneLayout } from './usePhoneLayout.js';
import { PlansPhone } from './PlansPhone.js';
import { joinPerk, splitPerk } from './perkLine.js';

/** Wide screens with the add-a-plan button showing: the cards grow out of it. */
const growsFromAdd = (count:number) => count < 3 && typeof window !== 'undefined' && window.matchMedia?.('(min-width: 761px)').matches === true;
type Plan = { title:string; price:string; afterLaunchPrice?:string; body:string; commitment:string; date:string };
/** With more than one plan, the second is the highlighted one (the middle card on a wide screen). */
export const highlightedPlanIndex = (count:number) => count > 1 ? 1 : 0;
/**
 * True while something covers the page on arrival (the plans guide, or the
 * book opened from it): the entrance waits, its pieces hidden, and plays once
 * the page can be seen (owner, 2026-11-17).
 */
export const PlansEntranceHeld = createContext(false);

/** Puts the plan at `index` in the highlighted place, swapping it with the plan there. */
export function highlightPlan<T>(plans:readonly T[], index:number):T[] {
 const target = highlightedPlanIndex(plans.length);
 const chosen = plans[index], current = plans[target];
 if (index === target || chosen === undefined || current === undefined) return [...plans];
 const next = [...plans];
 next[target] = chosen; next[index] = current;
 return next;
}
type PlansEditorProps = {
 campaignId:string;card:Plan;plans?:Plan[];index:number;count:number;busy:boolean;error:string|null;
 onPatchAt?:(index:number,patch:Partial<Plan>)=>void;onRemoveAt?:(index:number)=>void;
 /** Makes the plan at this index the highlighted one (Highlight on each other card). */
 onHighlight?:(index:number)=>void;
 onPatch:(patch:Partial<Plan>)=>void;onAdd:()=>void;onNext:()=>void;onMove:(index:number)=>void;onRemove:()=>void;onBack:()=>void;
};
/**
 * `flow`: the founder flow's own page (RewardsStep). On a phone there it is
 * PlansPhone, one plan at a time on one screen (2026-11-26). Everywhere else
 * (desktop, landscape phones, the dashboard's shop editor) it is the canvas.
 */
export function PlansEditor({flow,...props}:PlansEditorProps & {flow?:boolean}) {
 const phone=usePhoneLayout();
 const held=useContext(PlansEntranceHeld);
 if(flow && phone) return <PlansPhone campaignId={props.campaignId} plans={props.plans ?? [props.card]} busy={props.busy} error={props.error} held={held}
  onPatch={props.onPatch} onPatchAt={props.onPatchAt} onRemoveAt={props.onRemoveAt} onHighlight={props.onHighlight} onAdd={props.onAdd} onNext={props.onNext} onRemove={props.onRemove} onBack={props.onBack}/>;
 return <PlansCanvas {...props}/>;
}
function PlansCanvas({campaignId,card,plans,count,busy,error,onPatch,onPatchAt,onRemoveAt,onHighlight,onAdd,onNext,onRemove,onBack}: PlansEditorProps) {
 const [preview,setPreview]=useState(false);
 // Which perks have their description open, as "plan:perk".
 const [open,setOpen]=useState<ReadonlySet<string>>(()=>new Set());
 const toggleDetail=(key:string)=>setOpen(current=>{ const next=new Set(current); if(next.has(key)) next.delete(key); else next.add(key); return next; });
 // The entrance. On a wide screen with add-a-plan showing, the button pops in
 // and each card grows out of it, one after another (2026-11-16); otherwise
 // the cards are dealt in. The Preview switch and Next relay in either way.
 const stageRoot=useRef<HTMLElement>(null);
 const arrival=useRef(flowDirection());
 const emerge=useRef(growsFromAdd(count));
 const held=useContext(PlansEntranceHeld);
 const entered=useRef(false);
 const phone=usePhoneLayout(CHECKOUT_PHONE);
 useLayoutEffect(()=>{
  if(held || entered.current) return;
  entered.current=true;
  const root=stageRoot.current;
  const stage=root?.querySelector<HTMLElement>('.plans-editor__stage') ?? null;
  const add=root?.querySelector<HTMLElement>('.plans-editor__add') ?? null;
  const cards=Array.from(root?.querySelectorAll<HTMLElement>('.plans-editor__card') ?? []);
  const grow=emerge.current && add ? plansFromAdd(stage,boxIn(stage,add),cards,0.1,add) : ()=>{};
  const relay=stageRelayIn(root,arrival.current ?? 1,emerge.current && add ? ['sub','cta'] : ['sub','hint','cta']);
  return ()=>{ grow(); relay(); };
 },[held]);
 // A plan added later grows out of the button too, from where it was pressed.
 const pressedAdd=useRef<ReturnType<typeof boxIn>>(null);
 const seenCount=useRef(count);
 useLayoutEffect(()=>{
  const from=pressedAdd.current;
  pressedAdd.current=null;
  const grew=count>seenCount.current;
  seenCount.current=count;
  if(!grew) return;
  const root=stageRoot.current;
  const cards=Array.from(root?.querySelectorAll<HTMLElement>('.plans-editor__card') ?? []);
  const last=cards[cards.length-1];
  if(phone && last && last.parentElement){
    const rail=last.parentElement;
    rail.scrollTo({
      left:rail.scrollLeft+last.getBoundingClientRect().left-rail.getBoundingClientRect().left,
      behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'
    });
    return;
  }
  if(!from || !growsFromAdd(count-1)) return;
  return last ? plansFromAdd(root?.querySelector<HTMLElement>('.plans-editor__stage') ?? null,from,[last]) : undefined;
 },[count,phone]);
 const allPlans=plans ?? [card];

 const valid=allPlans.every(p=>Boolean(p.title.trim() && Number(p.price.replace('$',''))>0 && p.body.trim() && p.commitment.trim()));
 const removeButton=(index:number)=><button className="plans-editor__delete" aria-label={`Remove plan ${index+1}`} onClick={()=>onRemoveAt?onRemoveAt(index):onRemove()} disabled={busy}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>;
 // Phones: the keyboard's "done" on a one-line field closes the keyboard.
 return <section className="plans-editor" ref={stageRoot} data-entrance={held && !entered.current ? 'held' : undefined} data-plan-count={count} data-preview={preview} onKeyDown={e=>{ if(phone && e.key==='Enter' && e.target instanceof HTMLInputElement){ e.preventDefault(); e.target.blur(); } }}>
  <div className="plans-editor__preview-layout">
  <button type="button" className="plans-editor__preview" data-stage-anim="sub" role="switch" aria-checked={preview} onClick={()=>setPreview(current=>!current)}><span aria-hidden="true"/><span>Preview Live</span></button>
  {preview && <PlansPreview plans={allPlans} />}
  </div>
  <div className="plans-editor__canvas">
  <FlowPageHeader as="header" className="plans-editor__header" inert={preview}><img src="/assets/proovd-logo.svg" alt="Proovd"/><HelpDrawer pageId="rewards" param={campaignId} trigger={<button type="button">HELP</button>}/></FlowPageHeader>
  <FlowBackButton inert={preview} className="plans-editor__back" onClick={onBack}>Back</FlowBackButton>
  <div className="plans-editor__stage" inert={preview} aria-hidden={preview}>
   {phone && <FlowHeading><h1>Set your plans</h1></FlowHeading>}
   <div className="plans-editor__board" data-kb-group>
   <div className="plans-editor__cards">
   {allPlans.map((card,index)=>{const perks=card.body.split('\n'); const patch=(value:Partial<Plan>)=>onPatchAt?onPatchAt(index,value):onPatch(value); const highlighted=index===highlightedPlanIndex(count); return (
   <article className="plans-editor__card" {...(emerge.current ? {} : {'data-stage-each':''})} data-highlighted={highlighted} key={index} aria-label={`Plan ${index+1}`}>
    <svg className="plans-editor__outline" viewBox="0 0 552 802" preserveAspectRatio="none" aria-hidden="true"><rect x=".5" y=".5" width="551" height="801" rx="48" fill="none" stroke="currentColor" strokeDasharray="10 9"/></svg>
    {/* The plan's name, Highlight and remove share one row at the top of the card. */}
    <div className="plans-editor__card-head">
    <span className="plans-editor__highlight">{highlighted?"Highlighted plan":"Plan " + (index+1)}</span>
    {onHighlight && count>1 && !highlighted && !preview && <button type="button" className="plans-editor__make-highlight" disabled={busy} onClick={event=>{
     // The plan moves into the highlighted place (the middle card on a wide screen): follow it there and let it glow once.
     const cards=event.currentTarget.closest('.plans-editor__cards');
     onHighlight(index);
     requestAnimationFrame(()=>{
      const target=cards?.querySelector<HTMLElement>('.plans-editor__card[data-highlighted="true"]');
      if(!target) return;
      target.scrollIntoView({behavior:'smooth',block:'nearest'});
      target.removeAttribute('data-just-highlighted'); void target.offsetWidth; target.setAttribute('data-just-highlighted','');
      window.setTimeout(()=>target.removeAttribute('data-just-highlighted'),1200);
     });
    }}>
     <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.9.9-4.25 4.1 1 5.85L12 16.9l-5.25 2.75 1-5.85L3.5 9.7l5.9-.9L12 3.5Z"/></svg>Highlight
    </button>}
    {count>1 && removeButton(index)}
    </div>
    <input className="plans-editor__name" aria-label="Plan name" enterKeyHint="done" placeholder={`Plan ${index+1} name`} value={card.title} onChange={e=>patch({title:e.target.value})}/>
    <div className="plans-editor__prices">
     <label className="plans-editor__price-field"><span>Preorder price</span><span className="plans-editor__price"><span aria-hidden="true">$</span><input aria-label="Plan price" inputMode="decimal" enterKeyHint="done" value={card.price.replace('$','')} onChange={e=>patch({price:e.target.value.replace(/[^\d.]/g,'')})}/></span></label>
     <label className="plans-editor__price-field"><span>After launch</span><span className="plans-editor__price plans-editor__price--regular"><span aria-hidden="true">$</span><input aria-label="After launch price" inputMode="decimal" enterKeyHint="done" value={card.afterLaunchPrice?.replace('$','') ?? ''} onChange={e=>patch({afterLaunchPrice:e.target.value.replace(/[^\d.]/g,'')})}/></span></label>
    </div>
    {/* As the live preview reads: the first plan lists what it includes; each later one builds on the plan before it. */}
    <p className="plans-editor__includes">{index===0 ? 'What’s included:' : `Everything in ${allPlans[index-1]?.title.trim() || `Plan ${index}`}, plus:`}</p>
    {/* The arrow beside each perk opens a line to describe it (kept on the
        perk's own line after " — ", see perkLine.ts). */}
    <div className="plans-editor__perks">{perks.map((perk,i)=>{ const {name,detail}=splitPerk(perk); const key=`${index}:${i}`; const expanded=open.has(key); const setPerk=(nextName:string,nextDetail:string)=>patch({body:perks.map((p,j)=>j===i?joinPerk(nextName,nextDetail):p).join('\n')}); return <div key={i} className="plans-editor__perk" data-open={expanded || undefined}>
     <button type="button" className="plans-editor__perk-toggle" aria-expanded={expanded} aria-label={`${expanded?'Close':'Open'} the description of feature ${i+1}`} data-has-detail={detail.trim() ? true : undefined} onClick={()=>toggleDetail(key)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>
     <input aria-label={`Feature ${i+1}`} enterKeyHint="done" placeholder={`Feature ${i+1} included`} value={name} onChange={e=>setPerk(e.target.value,detail)}/>
     <button aria-label={`Remove feature ${i+1}`} onClick={()=>patch({body:perks.filter((_,j)=>j!==i).join('\n')})}>×</button>
     {expanded && <textarea className="plans-editor__perk-detail" aria-label={`Feature ${i+1} description`} placeholder="Describe what this includes" rows={2} value={detail} onChange={e=>setPerk(name,e.target.value)}/>}
    </div>; })}</div>
    {!preview && <button className="plans-editor__add-perk" onClick={()=>patch({body:card.body+'\n'})}>+ &nbsp;Add a perk</button>}
    <div className="plans-editor__bottom"><textarea aria-label="Plan description" placeholder="A short description summing up who this plan is for" value={card.commitment} onChange={e=>patch({commitment:e.target.value})}/>
    </div>
   </article>);})}
   </div>
   {!preview && count<3 && <button className="plans-editor__add" data-stage-anim="hint" aria-label="Add plan" disabled={busy} onClick={event=>{ const root=stageRoot.current; pressedAdd.current=boxIn(root?.querySelector<HTMLElement>('.plans-editor__stage') ?? null,event.currentTarget); onAdd(); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg></button>}
   </div>
   <button className="plans-editor__next" data-stage-anim="cta" disabled={!valid||busy} onClick={onNext}>{busy?'Saving…':'Next'}</button>
  </div>
  </div>
  {error && <p className="plans-editor__error" role="alert">{error}</p>}
 </section>;
}
