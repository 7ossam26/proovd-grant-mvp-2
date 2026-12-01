import { useState } from 'react';
import { PlanPreviewCard, YearlyToggle } from '../founder-flow/PlansPreview.js';
import { isBothBilling } from '../founder-flow/billing.js';
import type { Pitch } from './pitches.js';
import './pitch-pricing.css';

/*
 * What backers pay (2026-12-01, the owner: "after this add the pricing as well live preview style and include it in
 * the recap"). The campaign's plans drawn by the Founder's own live preview cards (`founder-flow/PlansPreview.tsx`),
 * so the affiliate sees them as backers will on the campaign's page: the price, how often, what it is after launch,
 * what is in it, and Monthly or Yearly where a plan is offered both ways. The pitch gives it a beat of its own after
 * what Proovd made ready; the founder's application shows it again with the rest.
 */
export function PitchPricing({ pitch }: { pitch: Pitch }) {
  const plans = pitch.plans ?? [];
  const [yearly, setYearly] = useState(false);
  const both = plans.some(plan => isBothBilling(plan.billing));
  if (plans.length === 0) return null;
  return <div className="ci-pricing">
    {both && <YearlyToggle className="plans-preview__yearly ci-pricing__yearly" yearly={yearly} onChange={setYearly} />}
    <div className="plans-preview__grid ci-pricing__grid" role="list" aria-label={`${pitch.product}’s plans`}>
      {plans.map((plan, index) => <div className="ci-pricing__plan" role="listitem" key={`${plan.title}-${index}`}>
        <PlanPreviewCard plans={plans} index={index} yearly={yearly} />
      </div>)}
    </div>
  </div>;
}
