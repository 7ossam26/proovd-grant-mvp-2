/**
 * Step 26 — your Backer rewards — Founder Flow v2, Session F.
 *
 * `campaign_reward_packages`, through `saveRewardPackage` — the same route
 * `/campaigns/:campaignId/build` calls. §14.4 requires at least one, which is
 * why `deriveBuildStatus` lists `rewardPackages` among what is missing until
 * there is one.
 *
 * The reference is a three-card pager. Each complete card is persisted through
 * the existing build API while its exact local editing and navigation states
 * remain controlled by this screen.
 *
 * ── The price is cents, and the browser does no arithmetic ─────────────────
 * `priceCents` crosses the wire as a decimal string of integer cents, and what
 * a Founder types in dollars is converted once, here, at the point of entry —
 * never re-derived from a formatted value.
 */

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import { useParams } from 'react-router';
import { PlansEditor, PlansEntranceHeld, highlightPlan } from './PlansEditor.js';
import { PlansGuide } from './PlansGuide.js';
import { MIN_PLAN_CENTS, MIN_PLAN_PRICE } from './PlansPhone.js';
import { DEFAULT_BILLING, billingFromSaved, billingToSave } from './billing.js';
import { BuildStepPage } from './BuildStepPage.js';
import { useBuildFlow } from './useBuild.js';
import {
  removeRewardPackage,
  saveRewardPackage,
  type RewardPackageView,
} from '../founder/api.js';
import { FlowPage, useFlowNav } from './FlowPage.js';
import {
  isReferenceWalkthrough,
  readReferenceDraft,
  writeReferenceDraft,
} from './referenceWalkthrough.js';

/** The statuses whose plans can still be saved (the server's BUILD_EDITABLE_STATUSES; FAQs and Community use the same). */
const EDITABLE_STATUSES = ['affiliate_response_and_build', 'changes_required'];
/** Why the plans can't be changed, in the Founder's terms (2026-11-30: the page used to let you edit, then fail to save). */
function lockedNote(status: string): string {
  if (/review/.test(status)) return 'Your campaign is in review, so its plans can’t be changed here.';
  if (/live|launch|approved|funded|closed/.test(status)) return 'Your campaign is live, so its plans can’t be changed here.';
  return 'Your plans can’t be changed at this stage.';
}

/** Dollars as typed → integer cents, once. `12.5` and `12.50` are the same. */
function toCents(typed: string): string | null {
  const match = /^\s*\$?\s*(\d+)(?:\.(\d{1,2}))?\s*$/.exec(typed);
  if (!match) return null;
  const cents = `${match[2] ?? ''}00`.slice(0, 2);
  return `${BigInt(match[1]!) * 100n + BigInt(cents)}`;
}

export function RewardsStep() {
  const { campaignId = '' } = useParams();
  const build = useBuildFlow(campaignId);
  const seeded = useRef(false);
  const [cards, setCards] = useState<RewardDraft[]>(initialPlans);
  const [index, setIndex] = useState(0);
  const [focus, setFocus] = useState<RewardField | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The page's entrance waits for the plans guide (and any book read from it) to get out of the way.
  const [guideSettled, setGuideSettled] = useState(false);
  const settleGuide = useCallback(() => setGuideSettled(true), []);

  useEffect(() => {
    if (!build.state || seeded.current) return;
    seeded.current = true;
    // A draft this tab remembers from before keeps only the plans that have
    // something in them, so a fresh page opens on one plan, not three blanks
    // (owner, 2026-11-29).
    const remembered = isReferenceWalkthrough(campaignId)
      ? readWalkthroughRewards(campaignId)
      : null;
    const walkthroughCards = remembered ? withoutBlankPlans(remembered) : null;
    setCards(
      walkthroughCards ??
        (build.state.rewardPackages.length
          ? build.state.rewardPackages.map(fromPackage)
          : initialPlans()),
    );
  }, [build.state, campaignId]);

  if (!build.state || build.failure) {
    return (
      <BuildStepPage
        pageId="rewards"
        campaignId={campaignId}
        build={build}
        title="Add your Backer Rewards"
        lede=""
      >
        {null}
      </BuildStepPage>
    );
  }

  return (
    <FlowPage pageId="rewards" param={campaignId}>
      <PlansGuide campaignId={campaignId} onSettled={settleGuide} />
      <PlansEntranceHeld.Provider value={!guideSettled}>
        <RewardsBody
          campaignId={campaignId}
          model={build.state.model}
          locked={!isReferenceWalkthrough(campaignId) && !EDITABLE_STATUSES.includes(build.state.campaignStatus)}
          lockedNote={lockedNote(build.state.campaignStatus)}
          cards={cards}
          setCards={setCards}
          index={index}
          setIndex={setIndex}
          focus={focus}
          setFocus={setFocus}
          error={error}
          setError={setError}
          refresh={build.refresh}
        />
      </PlansEntranceHeld.Provider>
    </FlowPage>
  );
}

type RewardField = 'title' | 'date' | 'body' | 'price';

interface RewardDraft {
  id?: string;
  title: string;
  date: string;
  body: string;
  price: string;
  afterLaunchPrice?: string;
  /** How often it is charged, as billing.ts keeps it while editing. */
  billing?: string;
  commitment: string;
}

/** A new draft starts with one plan; "Add plan" makes up to three (owner, 2026-11-29). */
function initialPlans(): RewardDraft[] {
  return [blankReward()];
}

/** Plans with nothing typed in them are dropped; one blank plan stays when that leaves none. */
function withoutBlankPlans(plans: RewardDraft[]): RewardDraft[] {
  const filled = plans.filter((plan) => Boolean(plan.id || plan.title.trim() || plan.price.trim() || plan.afterLaunchPrice?.trim() || plan.body.trim() || plan.commitment.trim()));
  return filled.length ? filled : [blankReward()];
}

function blankReward(): RewardDraft {
  return { title: '', date: '', body: '', price: '', afterLaunchPrice: '', billing: DEFAULT_BILLING, commitment: '' };
}

function readWalkthroughRewards(campaignId: string): RewardDraft[] | null {
  const value = readReferenceDraft(campaignId, 'rewards');
  if (!Array.isArray(value) || value.length === 0) return null;
  const rewards = value.filter(
    (entry): entry is RewardDraft =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as Partial<RewardDraft>).title === 'string' &&
      typeof (entry as Partial<RewardDraft>).date === 'string' &&
      typeof (entry as Partial<RewardDraft>).body === 'string' &&
      typeof (entry as Partial<RewardDraft>).price === 'string' &&
      (typeof (entry as Partial<RewardDraft>).afterLaunchPrice === 'undefined' || typeof (entry as Partial<RewardDraft>).afterLaunchPrice === 'string') &&
      (typeof (entry as Partial<RewardDraft>).billing === 'undefined' || typeof (entry as Partial<RewardDraft>).billing === 'string') &&
      typeof (entry as Partial<RewardDraft>).commitment === 'string' &&
      (typeof (entry as Partial<RewardDraft>).id === 'string' ||
        typeof (entry as Partial<RewardDraft>).id === 'undefined'),
  );
  return rewards.length === value.length ? rewards : null;
}

function centsToDollars(value: string): string {
  const cents = BigInt(value);
  const remainder = cents % 100n;
  return `${cents / 100n}${remainder ? `.${remainder.toString().padStart(2, '0')}` : ''}`;
}

function fromPackage(reward: RewardPackageView): RewardDraft {
  const cents = BigInt(reward.priceCents);
  const dollars = cents / 100n;
  const remainder = cents % 100n;
  return {
    id: reward.id,
    title: reward.title,
    date: reward.delivery,
    body: reward.contents,
    price: remainder === 0n ? `$${dollars}` : `$${dollars}.${remainder.toString().padStart(2, '0')}`,
    afterLaunchPrice: reward.afterLaunchPriceCents ? centsToDollars(reward.afterLaunchPriceCents) : '',
    billing: billingFromSaved(reward.billingPeriod),
    commitment: reward.fulfillmentCommitment,
  };
}

function RewardsBody({
  campaignId,
  model,
  locked,
  lockedNote: note,
  cards,
  setCards,
  index,
  setIndex,
  focus,
  setFocus,
  error,
  setError,
  refresh,
}: {
  campaignId: string;
  model: 'idea' | 'product';
  locked: boolean;
  lockedNote: string;
  cards: RewardDraft[];
  setCards: Dispatch<SetStateAction<RewardDraft[]>>;
  index: number;
  setIndex: Dispatch<SetStateAction<number>>;
  focus: RewardField | null;
  setFocus: (field: RewardField | null) => void;
  error: string | null;
  setError: (error: string | null) => void;
  refresh: () => Promise<void>;
}) {
  const { leaveToPage, param } = useFlowNav();
  const [saving, setSaving] = useState(false);
  const walkthrough = isReferenceWalkthrough(campaignId);
  const card = cards[index] ?? blankReward();

  const patchCard = useCallback(
    (patch: Partial<RewardDraft>, targetIndex = index) =>
      setCards((current) => {
        const next = current.map((reward, rewardIndex) =>
          rewardIndex === targetIndex ? { ...reward, ...patch } : reward,
        );
        if (walkthrough) writeReferenceDraft(campaignId, 'rewards', next);
        return next;
      }),
    [campaignId, index, setCards, walkthrough],
  );

  const persist = useCallback(
    async (reward: RewardDraft, rewardIndex: number) => {
      const cents = toCents(reward.price);
      const afterLaunch = reward.afterLaunchPrice?.trim() ? toCents(reward.afterLaunchPrice) : null;
      const hasInput = Boolean(
        reward.title.trim() || reward.body.trim() || reward.date.trim() || reward.price.trim(),
      );
      if (!hasInput) return true;
      if (!reward.title.trim() || !reward.body.trim() || cents === null) {
        setError('Add a title, description, and valid preorder price before continuing.');
        return false;
      }
      if (BigInt(cents) < BigInt(MIN_PLAN_CENTS)) {
        setError(`Each plan’s preorder price needs to be at least ${MIN_PLAN_PRICE}.`);
        return false;
      }
      if (afterLaunch === null || BigInt(afterLaunch) < BigInt(cents)) {
        setError('The after-launch price must be at least the preorder price.');
        return false;
      }
      const billing = billingToSave(reward.billing);
      if (billing === null) {
        setError('Say how often each plan is billed.');
        return false;
      }
      setError(null);
      setSaving(true);
      try {
        const result = await saveRewardPackage(campaignId, {
          ...(reward.id && !reward.id.startsWith('walkthrough-reward-')
            ? { packageId: reward.id }
            : {}),
          sku: reward.title
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 40),
          title: reward.title.trim(),
          priceCents: cents,
          afterLaunchPriceCents: afterLaunch,
          billingPeriod: billing,
          contents: reward.body.trim(),
          fulfillmentCommitment: reward.commitment.trim() || reward.body.trim(),
          delivery: reward.date.trim(),
          sortOrder: rewardIndex,
        });
        setCards((current) =>
          current.map((entry, entryIndex) =>
            entryIndex === rewardIndex ? { ...entry, id: result.package.id } : entry,
          ),
        );
        await refresh();
        return true;
      } catch {
        setError('We could not save that reward. Nothing has changed.');
        return false;
      } finally {
        setSaving(false);
      }
    },
    [campaignId, refresh, setCards, setError, walkthrough],
  );

  const addOrContinue = async () => {
    if (cards.length >= 3) return;
    setCards((current) => {
      const next = current.length >= 3 ? current : [...current, blankReward()];
      if (walkthrough) writeReferenceDraft(campaignId, 'rewards', next);
      return next;
    });
    setIndex(cards.length);
    setFocus(null);
  };

  const goBack = async () => {
    leaveToPage('voice', -1);
  };

  const moveTo = async (nextIndex: number) => {
    if (!(await persist(card, index))) return;
    setIndex(nextIndex);
    setFocus(null);
  };

  const removeCurrent = async (targetIndex = index) => {
    const card = cards[targetIndex]!;
    if (cards.length <= 1) return;
    setError(null);
    try {
      if (card.id && !card.id.startsWith('walkthrough-reward-')) {
        await removeRewardPackage(campaignId, card.id);
      }
      setCards((current) => {
        const next = current.filter((_, rewardIndex) => rewardIndex !== targetIndex);
        if (walkthrough) writeReferenceDraft(campaignId, 'rewards', next);
        return next;
      });
      setIndex(Math.max(0, index - 1));
      setFocus(null);
      if (card.id && !card.id.startsWith('walkthrough-reward-')) await refresh();
    } catch {
      setError('We could not delete that reward. Nothing has changed.');
    }
  };

  // The highlighted plan is the second one: highlighting another swaps it into that place (saved in that order on Next).
  const highlight = (target: number) => setCards((current) => {
    const next = highlightPlan(current, target);
    if (walkthrough) writeReferenceDraft(campaignId, 'rewards', next);
    return next;
  });

  return <PlansEditor flow campaignId={campaignId} locked={locked} lockedNote={note} card={card} plans={cards} index={index} count={cards.length} busy={saving} error={error}
    onPatch={patchCard} onPatchAt={(i,patch)=>patchCard(patch,i)} onRemoveAt={i=>void removeCurrent(i)} onHighlight={highlight} onBack={()=>void goBack()} onAdd={()=>void addOrContinue()} onMove={i=>void moveTo(i)} onRemove={()=>void removeCurrent()}
    onNext={()=>{ if (locked) { leaveToPage('faqs'); return; } void (async()=>{for(let i=0;i<cards.length;i++){if(!(await persist(cards[i]!,i)))return;}leaveToPage('faqs');})();}} />;
}
