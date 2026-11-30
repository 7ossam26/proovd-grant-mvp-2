import { useState } from 'react';
import './plans-preview.css';
import { splitPerk } from './perkLine.js';
import { billingToSave, billingWords, isBothBilling, priceSuffix, yearlyPrice } from './billing.js';
/** `billing`: how often it is charged, as billing.ts keeps it while editing. */
export type PreviewPlan = { title:string; price:string; afterLaunchPrice?:string; billing?:string; body:string; commitment:string };

type PreviewProps = { plans: PreviewPlan[]; includeDescriptionOnly?: boolean };

export function PlanPreviewCard({plans,index:i,includeDescriptionOnly=false,yearly=false}:PreviewProps & {index:number; yearly?:boolean}) {
 const plan=plans[i];
 if (!plan) return null;
 // A plan with no period (one from before periods, or outside the flow) shows none.
 const period = plan.billing ? billingToSave(plan.billing) : null;
 // Offered monthly and yearly, and the toggle on Yearly (2026-11-30): twelve times its prices, by the year.
 const byYear = yearly && isBothBilling(plan.billing);
 const per = byYear ? '/year' : priceSuffix(period);
 const words = byYear ? 'a year' : billingWords(period);
 const price = byYear ? yearlyPrice(plan.price) : plan.price.replace('$','');
 const regular = byYear ? yearlyPrice(plan.afterLaunchPrice) : plan.afterLaunchPrice?.replace('$','');
 const perks = plan.body.split('\n').filter(line => line.trim()).map(splitPerk)
   .filter(perk => includeDescriptionOnly || perk.name.trim());
 return <article className="plans-preview__card" data-highlighted={i===(plans.length>1?1:0)}>
    <h2>{plan.title || `Plan ${i+1}`}</h2>
    <div className="plans-preview__price"><strong>${price || '0'}</strong>{per && <span className="plans-preview__per">{per}</span>}<span>Preorder price</span></div>
    {plan.afterLaunchPrice?.trim() && <p className="plans-preview__regular-price"><span>${regular}{per.startsWith('/') ? per : ''}</span>{per && !per.startsWith('/') ? ` ${per}` : ''} after launch</p>}
    <div className="plans-preview__features">
     {i>0 && <p>Everything in {plans[i-1]?.title || `Plan ${i}`}, plus:</p>}
     <ul>{perks.map(({name, detail}, j) =>
       <li key={j}>
         <span className="plans-preview__check" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="m4 10 4 4 8-8"/></svg></span>
         <span>{name}{detail && <small className="plans-preview__detail">{detail}</small>}</span>
       </li>)}</ul>
    </div>
    <p className="plans-preview__description">{plan.commitment || 'A short description summing up who this plan is for'}</p>
    <button className="plans-preview__preorder" disabled aria-label={`Preorder ${plan.title || `Plan ${i+1}`} preview`}>$3 Preorder</button>
    <p className="plans-preview__later">Then ${price || '0'}{words ? ` ${words}` : ''} when it&#8217;s ready</p>
   </article>;
}

/** Monthly or yearly, where a plan is offered both ways: the campaign page's own toggle (campaign-page.js). */
export function YearlyToggle({yearly,onChange,className}:{yearly:boolean;onChange:(yearly:boolean)=>void;className:string}) {
 return <div className={className} role="group" aria-label="Show prices">
  <button type="button" aria-pressed={!yearly} onClick={()=>onChange(false)}>Monthly</button>
  <button type="button" aria-pressed={yearly} onClick={()=>onChange(true)}>Yearly</button>
 </div>;
}

export function PlansPreview({plans,includeDescriptionOnly}:PreviewProps) {
 const [yearly,setYearly]=useState(false);
 const both=plans.some(plan=>isBothBilling(plan.billing));
 return <section className="plans-preview" aria-label="Live plans preview">
  <header><h1>Preorder now. Pay less.</h1><p>These prices are just for preorders. They go up after the campaign.</p>
   {both && <YearlyToggle className="plans-preview__yearly" yearly={yearly} onChange={setYearly} />}</header>
  <div className="plans-preview__grid">
   {plans.map((_,i)=><PlanPreviewCard key={i} plans={plans} index={i} includeDescriptionOnly={includeDescriptionOnly} yearly={yearly} />)}
  </div>
 </section>;
}
