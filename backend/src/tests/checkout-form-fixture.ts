/**
 * What a backer gives the checkout form (2026-11-20), for the suites that
 * place a pre-order on the way to testing something else.
 *
 * `POST /api/campaign/:id/preorder` asks for the backer's name and their
 * answers to the form's questions before it saves a card
 * (`reservations/checkout-form.ts`). These are a name and a set of answers that
 * any campaign's form accepts, whatever Admin has or has not set for it: the
 * answers offered on every campaign for questions 1 and 2, a sentence, and the
 * backer's own words for question 4.
 */

export const TEST_BACKER_NAME = 'Test Backer';

export const TEST_CHECKOUT_FORM = {
  uses: 'nothing',
  feeling: 'very',
  want: 'Do the job in fewer steps.',
  describes: 'other',
  describesOther: 'Tester',
} as const;
