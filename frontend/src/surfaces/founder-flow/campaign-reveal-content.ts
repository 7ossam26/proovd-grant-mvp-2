import type { BuildState, WorkspaceState } from '../founder/api.js';

/** Campaign copy only: never animate account, identity, or internal review data. */
export function campaignAnswerFragments(workspace: WorkspaceState, state: BuildState): string[] {
  const b = state.build;
  return fragmentAnswers([
    workspace.businessName, workspace.vetting.problem, workspace.vetting.solution,
    workspace.vetting.competition, workspace.story.text, workspace.brand.notes,
    workspace.brand.colors, workspace.brand.typography,
    b?.title, b?.brandPerception, b?.brandVoice, b?.requiredWording,
    b?.prohibitedClaims, b?.heroPreference, b?.publicStory,
    b?.heroHeadline, b?.heroHeadlineAccent, b?.heroSubheadline, b?.founderPullQuote,
    b?.platformLine, b?.demoContextLabel, b?.benefitsHeading, b?.rewardsHeading,
    b?.updatesHeading, b?.faqHeading, b?.communityUrl,
    ...state.faqs.flatMap(faq => [faq.question, faq.answer]),
    ...state.benefitCards.flatMap(card => [card.title, card.footerWord]),
    ...state.demoMoments.flatMap(moment => [moment.headline, moment.momentLabel, moment.signalText]),
    ...state.rewardPackages.flatMap(reward => [reward.title, reward.contents, reward.fulfillmentCommitment, reward.delivery]),
  ]);
}

export function fragmentAnswers(answers: Array<string | null | undefined>): string[] {
  const unique = [...new Set(answers.map(answer => answer?.trim()).filter((answer): answer is string => !!answer))];
  return unique.flatMap(answer => {
    const words = answer.split(/\s+/);
    // Keep all the copy, in a bounded number of pieces per answer.
    const size = Math.max(7, Math.ceil(words.length / 8));
    return Array.from({ length: Math.ceil(words.length / size) }, (_, index) => words.slice(index * size, (index + 1) * size).join(' '));
  });
}

/** Include words from the walkthrough's locally saved FAQ and plan editors. */
export function referenceAnswerFragments(faqs: unknown, rewards: unknown): string[] {
  const values = (input: unknown, keys: string[]) => !Array.isArray(input) ? [] : input.flatMap(item => {
    if (!item || typeof item !== 'object') return [];
    return keys.map(key => (item as Record<string, unknown>)[key]).filter((value): value is string => typeof value === 'string');
  });
  return fragmentAnswers([...values(faqs, ['t', 'b']), ...values(rewards, ['title', 'body', 'date', 'commitment'])]);
}

/** Copy from the supplied Clipzy reference, used only at the explicit reference URL. */
export const CLIPZY_ANSWERS = fragmentAnswers([
  'Clipzy', 'You’ve already spent hours making the content.',
  'Give the best moments a life beyond the stream, without spending the rest of your night editing.',
  'Pick a clip you like.', 'Find a moment worth sharing.',
  'Review, edit, and share your clips.', 'Then help shape what comes next.',
]);
