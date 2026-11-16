import './plans-preview.css';
import { splitPerk } from './perkLine.js';
export type PreviewPlan = { title:string; price:string; afterLaunchPrice?:string; body:string; commitment:string };

export function PlansPreview({plans}:{plans:PreviewPlan[]}) {
 const visiblePlans=plans;
 const highlighted=visiblePlans.length>1?1:0;
 return <section className="plans-preview" aria-label="Live plans preview">
  <header><h1>Preorder now. Pay less.</h1><p>These prices are just for preorders. They go up after the campaign.</p></header>
  <div className="plans-preview__grid">
   {visiblePlans.map((plan,i)=><article key={i} className="plans-preview__card" data-highlighted={i===highlighted}>
    <h2>{plan.title || `Plan ${i+1}`}</h2>
    <div className="plans-preview__price"><strong>${plan.price.replace('$','') || '0'}</strong><span>Preorder price</span></div>
    {plan.afterLaunchPrice?.trim() && <p className="plans-preview__regular-price"><span>${plan.afterLaunchPrice.replace('$','')}</span> after launch</p>}
    <div className="plans-preview__features">
     {i>0 && <p>Everything in {visiblePlans[i-1]?.title || `Plan ${i}`}, plus:</p>}
     <ul>{plan.body.split('\n').filter(p=>p.trim()).map((perk,j)=><li key={j}><span className="plans-preview__check" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m4 10 4 4 8-8"/></svg></span>{(({name,detail})=><span>{name}{detail ? <small className="plans-preview__detail">{detail}</small> : null}</span>)(splitPerk(perk))}</li>)}</ul>
    </div>
    <p className="plans-preview__description">{plan.commitment || 'A short description summing up who this plan is for'}</p>
    <button className="plans-preview__preorder" disabled aria-label={`Preorder ${plan.title || `Plan ${i+1}`} preview`}>$3 Preorder</button>
    <p className="plans-preview__later">Then ${plan.price.replace('$','') || '0'} when it&#8217;s ready</p>
   </article>)}
  </div>
 </section>;
}
