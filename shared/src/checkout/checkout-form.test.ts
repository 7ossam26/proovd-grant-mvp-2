/**
 * The campaign page's checkout form (2026-11-20): the owner's words, what Admin
 * may set for it, and how an answer is read.
 *
 * The backend states the same thing again and
 * `backend/src/tests/checkout-form.test.ts` holds the two together; this file
 * pins what the words and the rules are.
 */

import { describe, expect, it } from 'vitest';
import {
  CHECKOUT_FEELINGS,
  buildCheckoutForm,
  checkCheckoutInput,
  checkoutJob,
  founderFeelingLabel,
  normalizeCheckoutSettings,
  readBackerContact,
  readCheckoutAnswers,
  type CheckoutFormFacts,
} from './checkout-form.js';

const SETTINGS = { job: 'What do you mostly use today to stay on one task?', alternatives: ['Pomodoro apps', 'A kitchen timer'], segments: ['Freelancer', 'Student'] };
const facts = (over: Partial<CheckoutFormFacts> = {}): CheckoutFormFacts => ({
  model: 'product',
  product: 'Focus Timer',
  company: 'Rivera Labs',
  founder: 'Dana',
  settings: SETTINGS,
  ...over,
});

describe('the form, word for word', () => {
  it('opens with the owner’s line and asks the four questions as written', () => {
    const form = buildCheckoutForm(facts());
    expect(form.intro).toBe('Help Dana out with building Rivera Labs the way you want it');
    expect(form.uses.question).toBe('What do you mostly use today to stay on one task?');
    expect(form.uses.choices).toEqual([
      { id: 'alternative:Pomodoro apps', label: 'Pomodoro apps' },
      { id: 'alternative:A kitchen timer', label: 'A kitchen timer' },
      { id: 'workaround', label: 'A workaround (spreadsheet, notes, something I made)' },
      { id: 'nothing', label: 'Nothing — I just live with it' },
      { id: 'other', label: 'Other', asksText: true },
      { id: 'already', label: 'Focus Timer — I already use it' },
    ]);
    expect(form.feeling.question).toBe('If you couldn’t get Focus Timer, how would you feel?');
    expect(form.feeling.choices).toEqual([
      { id: 'very', label: 'Very disappointed — I need this' },
      { id: 'somewhat', label: 'Somewhat disappointed — it’d be nice to have' },
      { id: 'support', label: 'Not really — I’m mainly backing it to show support' },
    ]);
    expect(form.want).toEqual({
      question: 'In a sentence, what do you want Focus Timer to help you do?',
      hint: 'A sentence is perfect. The more specific, the more useful.',
    });
    expect(form.describes).toEqual({
      question: 'Which best describes you?',
      choices: [
        { id: 'segment:Freelancer', label: 'Freelancer' },
        { id: 'segment:Student', label: 'Student' },
        { id: 'other', label: 'Other', asksText: true },
      ],
    });
    expect(form.note.question).toBe('Any questions for Dana? What would you like to see?');
  });

  it('asks an Idea campaign’s question 2 its own way, and never offers “I already use it” there', () => {
    const form = buildCheckoutForm(facts({ model: 'idea' }));
    expect(form.feeling.question).toBe('If Focus Timer never gets built, how would you feel?');
    expect(form.uses.choices.map((choice) => choice.id)).toEqual(['alternative:Pomodoro apps', 'alternative:A kitchen timer', 'workaround', 'nothing', 'other']);
  });

  it('shows the Founder the three answers as Need it, Nice to have and Showing support', () => {
    expect(CHECKOUT_FEELINGS.map((feeling) => feeling.founderLabel)).toEqual(['Need it', 'Nice to have', 'Showing support']);
    expect(founderFeelingLabel('very')).toBe('Need it');
    expect(founderFeelingLabel('somewhat')).toBe('Nice to have');
    expect(founderFeelingLabel('support')).toBe('Showing support');
  });

  it('makes nothing up before Admin has set anything', () => {
    const form = buildCheckoutForm(facts({ settings: null }));
    expect(form.uses.question).toBe('What do you mostly use today for this?');
    expect(form.uses.choices.map((choice) => choice.label)).toEqual([
      'A workaround (spreadsheet, notes, something I made)',
      'Nothing — I just live with it',
      'Other',
      'Focus Timer — I already use it',
    ]);
    // Nobody is offered a kind of person nobody chose: question 4 is the backer's own line.
    expect(form.describes.choices).toEqual([]);
    expect(checkCheckoutInput(form, { uses: 'nothing', feeling: 'very', want: 'x' })).toEqual({ describesOther: 'Say what best describes you.' });
    expect(checkCheckoutInput(form, { uses: 'nothing', feeling: 'very', want: 'x', describesOther: 'Designer' })).toEqual({});
  });
});

describe('what Admin sets', () => {
  it('takes question 1 whole as Admin wrote it, two to four alternatives or none, and up to eight kinds of people', () => {
    expect(checkoutJob('  Which app   do you track invoices in?? ')).toBe('Which app do you track invoices in?');
    expect(checkoutJob('Which app do you track invoices in.')).toBe('Which app do you track invoices in?');
    expect(normalizeCheckoutSettings({ job: 'How do you track invoices today', alternatives: [' FreshBooks ', 'freshbooks', 'QuickBooks'], segments: ['Freelancer', ''] })).toEqual({
      job: 'How do you track invoices today?',
      alternatives: ['FreshBooks', 'QuickBooks'],
      segments: ['Freelancer'],
    });
    // Any one of the three may be set alone.
    expect(normalizeCheckoutSettings({ job: 'What do you mostly use today to stay on one task?' })).toEqual({ job: 'What do you mostly use today to stay on one task?', alternatives: [], segments: [] });
    expect(normalizeCheckoutSettings({ segments: ['Student'] })).toEqual({ job: null, alternatives: [], segments: ['Student'] });
    // Nothing set is nothing kept.
    expect(normalizeCheckoutSettings(null)).toBeNull();
    expect(normalizeCheckoutSettings({ job: ' ', alternatives: [], segments: [] })).toBeNull();
  });

  it('refuses what the form cannot ask', () => {
    for (const raw of [
      'a job',
      ['a list'],
      { job: 3 },
      { job: 'x'.repeat(121) },
      { alternatives: ['Only one'] },
      { alternatives: ['a', 'b', 'c', 'd', 'e'] },
      { alternatives: ['a', 'x'.repeat(61)] },
      { segments: ['1', '2', '3', '4', '5', '6', '7', '8', '9'] },
      { segments: [null] },
    ]) {
      expect(normalizeCheckoutSettings(raw), JSON.stringify(raw)).toBe('invalid');
    }
  });
});

describe('reading an answer', () => {
  it('keeps the words the backer chose or wrote, and the questions’ own words as asked', () => {
    expect(
      readCheckoutAnswers(facts(), {
        uses: 'other',
        usesOther: '  A wall   calendar ',
        feeling: 'support',
        want: ' Plan the morning. ',
        describes: 'segment:Student',
        note: '',
      }),
    ).toEqual({
      ok: true,
      value: {
        v: 1,
        asked: { model: 'product', product: 'Focus Timer', job: 'What do you mostly use today to stay on one task?' },
        uses: { kind: 'other', text: 'A wall calendar' },
        feeling: 'support',
        want: 'Plan the morning.',
        describes: { kind: 'segment', text: 'Student' },
        note: null,
      },
    });
    const already = readCheckoutAnswers(facts(), { uses: 'already', feeling: 'very', want: 'x', describes: 'other', describesOther: 'Nurse' });
    expect(already.ok && already.value.uses).toEqual({ kind: 'already', text: 'Focus Timer — I already use it' });
  });

  it('says every question that is missing, each in its own words, and asks nothing of the last box', () => {
    expect(readCheckoutAnswers(facts(), {})).toEqual({
      ok: false,
      errors: {
        uses: 'Choose what you mostly use today.',
        feeling: 'Choose how you would feel.',
        want: 'Write a sentence about what you want it to help you do.',
        describes: 'Choose what best describes you.',
      },
    });
    expect(readCheckoutAnswers(facts(), { uses: 'other', feeling: 'very', want: 'x', describes: 'other' })).toEqual({
      ok: false,
      errors: { usesOther: 'Say what you use today.', describesOther: 'Say what best describes you.' },
    });
    // The line beside Other is only read when Other is the answer.
    expect(readCheckoutAnswers(facts(), { uses: 'nothing', usesOther: 'ignored', feeling: 'very', want: 'x', describes: 'segment:Student', describesOther: 'ignored' })).toMatchObject({
      ok: true,
      value: { uses: { kind: 'nothing' }, describes: { kind: 'segment', text: 'Student' } },
    });
    expect(readCheckoutAnswers(facts({ model: 'idea' }), { uses: 'already', feeling: 'very', want: 'x', describes: 'segment:Student' })).toMatchObject({
      ok: false,
      errors: { uses: 'Choose what you mostly use today.' },
    });
  });

  it('keeps a name that has left Admin’s list as the backer’s own words', () => {
    const read = readCheckoutAnswers(facts(), { uses: 'alternative:An egg timer', feeling: 'very', want: 'x', describes: 'segment:Barista' });
    expect(read).toMatchObject({ ok: true, value: { uses: { kind: 'other', text: 'An egg timer' }, describes: { kind: 'other', text: 'Barista' } } });
  });
});

describe('who the backer is', () => {
  it('asks for a name and an email, and for a phone number only to be one when it is given', () => {
    expect(readBackerContact({ name: 'Sam Okafor', email: 'sam@example.com' })).toEqual({ ok: true, value: { name: 'Sam Okafor', email: 'sam@example.com', phone: '' } });
    expect(readBackerContact({ name: 'Sam Okafor', email: 'sam@example.com', phone: '(415) 555-0100' })).toMatchObject({ ok: true, value: { phone: '(415) 555-0100' } });
    expect(readBackerContact({})).toEqual({ ok: false, errors: { name: 'Enter your name.', email: 'Enter your email address.' } });
    expect(readBackerContact({ name: 'Sam', email: 'sam at example', phone: '12' })).toEqual({
      ok: false,
      errors: { email: 'Enter an email address like name@example.com.', phone: 'Enter a phone number with its area code, or leave this empty.' },
    });
  });
});
