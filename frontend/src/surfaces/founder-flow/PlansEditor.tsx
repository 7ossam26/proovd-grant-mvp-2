import { useState } from 'react';
import { HelpDrawer } from './FlowPage.js';
import './plans-editor.css';
import { PlansPreview } from './PlansPreview.js';
type Plan = { title:string; price:string; afterLaunchPrice?:string; body:string; commitment:string; date:string };
export function PlansEditor({campaignId,card,plans,count,busy,error,onPatch,onPatchAt,onRemoveAt,onAdd,onNext,onRemove,onBack}: {
 campaignId:string;card:Plan;plans?:Plan[];index:number;count:number;busy:boolean;error:string|null;
 onPatchAt?:(index:number,patch:Partial<Plan>)=>void;onRemoveAt?:(index:number)=>void;
 onPatch:(patch:Partial<Plan>)=>void;onAdd:()=>void;onNext:()=>void;onMove:(index:number)=>void;onRemove:()=>void;onBack:()=>void;
}) {
 const [preview,setPreview]=useState(false);
 const allPlans=plans ?? [card];

 const valid=allPlans.every(p=>Boolean(p.title.trim() && Number(p.price.replace('$',''))>0 && p.body.trim() && p.commitment.trim()));
 return <section className="plans-editor" data-plan-count={count} data-preview={preview}>
  <div className="plans-editor__preview-layout">
  <button type="button" className="plans-editor__preview" role="switch" aria-checked={preview} onClick={()=>setPreview(current=>!current)}><span aria-hidden="true"/><span>Preview Live</span></button>
  {preview && <PlansPreview plans={allPlans} />}
  </div>
  <div className="plans-editor__canvas">
  <header className="plans-editor__header" inert={preview}><img src="/assets/proovd-logo.svg" alt="Proovd"/><HelpDrawer pageId="rewards" param={campaignId} trigger={<button type="button">HELP</button>}/></header>
  <button inert={preview} className="plans-editor__back" onClick={onBack}>Back</button>
  <div className="plans-editor__stage" inert={preview} aria-hidden={preview}>
   <div className="plans-editor__board">
   <div className="plans-editor__cards">
   {allPlans.map((card,index)=>{const perks=card.body.split('\n'); const patch=(value:Partial<Plan>)=>onPatchAt?onPatchAt(index,value):onPatch(value); return (
   <article className="plans-editor__card" data-highlighted={index===(count>1?1:0)} key={index} aria-label={`Plan ${index+1}`}>
    <svg className="plans-editor__outline" viewBox="0 0 552 802" preserveAspectRatio="none" aria-hidden="true"><rect x=".5" y=".5" width="551" height="801" rx="48" fill="none" stroke="currentColor" strokeDasharray="10 9"/></svg>
    <span className="plans-editor__highlight">{index===(count>1?1:0)?"Highlighted plan":"Plan " + (index+1)}</span>
    <input className="plans-editor__name" aria-label="Plan name" placeholder={`Plan ${index+1} name`} value={card.title} onChange={e=>patch({title:e.target.value})}/>
    <div className="plans-editor__prices">
     <label className="plans-editor__price-field"><span>Preorder price</span><span className="plans-editor__price"><span aria-hidden="true">$</span><input aria-label="Plan price" inputMode="decimal" value={card.price.replace('$','')} onChange={e=>patch({price:e.target.value.replace(/[^\d.]/g,'')})}/></span></label>
     <label className="plans-editor__price-field"><span>After launch</span><span className="plans-editor__price plans-editor__price--regular"><span aria-hidden="true">$</span><input aria-label="After launch price" inputMode="decimal" value={card.afterLaunchPrice?.replace('$','') ?? ''} onChange={e=>patch({afterLaunchPrice:e.target.value.replace(/[^\d.]/g,'')})}/></span></label>
    </div>
    <p className="plans-editor__includes">Everything in Plan {Math.max(1,index)}, plus:</p>
    <div className="plans-editor__perks">{perks.map((perk,i)=><div key={i}><span>›</span><><input aria-label={`Feature ${i+1}`} placeholder={`Feature ${i+1} included`} value={perk} onChange={e=>patch({body:perks.map((p,j)=>j===i?e.target.value:p).join('\n')})}/><button aria-label={`Remove feature ${i+1}`} onClick={()=>patch({body:perks.filter((_,j)=>j!==i).join('\n')})}>×</button></></div>)}</div>
    {!preview && <button className="plans-editor__add-perk" onClick={()=>patch({body:card.body+'\n'})}>+ &nbsp;Add a perk</button>}
    <div className="plans-editor__bottom"><textarea aria-label="Plan description" placeholder="A short description summing up who this plan is for" value={card.commitment} onChange={e=>patch({commitment:e.target.value})}/>
    </div>
    {count>1 && <button className="plans-editor__delete" aria-label={`Remove plan ${index+1}`} onClick={()=>onRemoveAt?onRemoveAt(index):onRemove()} disabled={busy}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button>}
   </article>);})}
   </div>
   {!preview && count<3 && <button className="plans-editor__add" aria-label="Add plan" disabled={busy} onClick={onAdd}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg></button>}
   </div>
   <button className="plans-editor__next" disabled={!valid||busy} onClick={onNext}>{busy?'Saving…':'Next'}</button>
  </div>
  </div>
  {error && <p className="plans-editor__error" role="alert">{error}</p>}
 </section>;
}
