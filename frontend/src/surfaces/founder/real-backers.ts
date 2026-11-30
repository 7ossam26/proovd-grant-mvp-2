import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { founderBackerExportPath } from './api.js';
import { answerBackerQuestion, fetchCampaignBackers, type BackerAnswerResult, type FounderBackerRow, type FounderHomeBackers } from './backers-api.js';
import type { BackerNote, BackerQuestion, FeedbackContent, Share } from './founder-feedback-data.js';
import { BACKER_SENTIMENT, type BackerInsight, type BackerSentiment } from './founder-home-data.js';
import type { FeedbackKit } from './home-kit.js';

/*
 * A real campaign's Backers page (2026-11-29, the owner: "make the backers page from the founder dashboard take
 * actual backer stuff from the campaign page checkout"). On the sample campaign and in a demo the page keeps its
 * example; on a Founder's own campaign every row, count and share on it comes from the pre-orders the campaign
 * page's checkout took and what those backers answered there, and nothing is made up:
 *
 *  · All Backers lists every pre-order (who, plan, amount, where it stands, when, which affiliate it came through),
 *    with a backer's name and answers beside it only where they allowed it.
 *  · Sentiment Overview counts question 2, Most Backers Currently Use question 1, Who's Buying question 4 (by what
 *    they are; nobody is asked their age, so ages are not drawn), User Recommendations shows what they want it to
 *    help them do (question 3), and Questions what they wrote in the last box.
 *  · Reasons To Back is not shown: the checkout asks no reason.
 *  · A screen with nothing to show yet is left out, so a campaign with no answers yet is its table alone.
 */

export type BackersReadState = 'loading' | 'ready' | 'failed';

/** The campaign's backers as the page has them: being read, read, or not read this time. */
export interface BackersRead {
  state: BackersReadState;
  view: FounderHomeBackers | null;
  /** Asks again. Asking while a read is under way does nothing. */
  refresh: () => void;
}

/** What Backers Feedback draws from on a real campaign, beside the answers (`FeedbackKit.content`). */
export interface RealFeedback {
  state: BackersReadState;
  /** Every pre-order, newest first. */
  rows: readonly FounderBackerRow[];
  /** People still backing, each counted once. */
  backing: number;
  /** How many of them answered the checkout's questions. */
  answered: number;
  /** Question 2, in the Sentiment Overview's three columns and order. */
  sentiment: readonly BackerSentiment[];
  /** Question 4, as Who's Buying lists occupations. */
  occupations: readonly Share[];
  /** The list of pre-orders Proovd composes for the Founder (§19's columns, `backers/export`). */
  exportHref: string;
  refresh: () => void;
  /** Where a backer's question can be talked over (their Discord, say); null with none (2026-11-29). */
  community: string | null;
  /** Answers a backer's question into the FAQ, and to the backers as an update where asked (2026-11-29). */
  answer: (input: { question: string; answer: string; update: boolean }) => Promise<BackerAnswerResult>;
}

/** How often an open Backers page asks again, so somebody reserving now shows without a reload. */
export const BACKERS_ASK_AGAIN_MS = 15_000;

/** Reads a real campaign's backers; null where the homepage shows no real campaign (the sample, a demo). */
export function useCampaignBackers(campaignId: string, enabled: boolean): BackersRead | null {
  const [read, setRead] = useState<{ state: BackersReadState; view: FounderHomeBackers | null; mark: string }>({ state: 'loading', view: null, mark: '' });
  const asking = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  const refresh = useCallback(() => {
    if (!enabled || asking.current) return;
    asking.current = true;
    setRead(current => (current.state === 'failed' ? { ...current, state: 'loading' } : current));
    void fetchCampaignBackers(campaignId).then(({ backers }) => {
      if (!alive.current) return;
      const mark = JSON.stringify(backers);
      // The same again changes nothing, so the page is not drawn again for it.
      setRead(current => (current.state === 'ready' && current.mark === mark ? current : { state: 'ready', view: backers, mark }));
    }, () => {
      // A failed read after a good one keeps what was read; before one, the page says so and offers to ask again.
      if (alive.current) setRead(current => (current.view ? current : { ...current, state: 'failed' }));
    }).finally(() => { asking.current = false; });
  }, [campaignId, enabled]);
  useEffect(() => { refresh(); }, [refresh]);
  return useMemo(() => (enabled ? { state: read.state, view: read.view, refresh } : null), [enabled, read, refresh]);
}

const shareOf = (count: number, of: number): number => (of > 0 ? Math.round((count / of) * 100) : 0);

/** At most `room` rows, the biggest first; past that, the rest are one row together. */
function fitted(rows: readonly { label: string; count: number }[], room: number, of: number): Share[] {
  const kept = rows.length > room ? rows.slice(0, room - 1) : rows;
  const rest = rows.length > room ? rows.slice(room - 1).reduce((sum, row) => sum + row.count, 0) : 0;
  return [
    ...kept.map(row => ({ label: row.label, share: shareOf(row.count, of) })),
    ...(rest > 0 ? [{ label: 'Everything else', share: shareOf(rest, of) }] : []),
  ];
}

/** A backer's own words, between the page's quotation marks. */
const quoted = (text: string): string => `“${text.trim().replace(/^[“"']+|[”"']+$/g, '').trim()}”`;
/** "Other: Night-shift nurse" says on a card who they are: "Night-shift nurse". */
const ownWords = (text: string): string => text.replace(/^Other:\s*/, '');

/** Which of question 2's answers each of the Sentiment Overview's columns counts. */
const COLUMN_FEELING: Record<BackerSentiment['id'], 'very' | 'somewhat' | 'support'> = { nice: 'somewhat', need: 'very', support: 'support' };

/** As many rows as each screen has room for, as drawn. */
const TOOL_ROWS = 6;
const OCCUPATION_ROWS = 7;
/** Two figures each, as the screens count them. */
const MOST_CARDS = 99;

/** What the page says of a real campaign's backers' answers, in the shape the page's example has. */
export function realFeedbackContent(view: FounderHomeBackers | null): FeedbackContent {
  const summary = view?.summary;
  const answered = summary?.answered ?? 0;
  const answers = summary?.answers ?? [];
  const notes: BackerNote[] = answers
    .filter(answer => answer.want.trim())
    .slice(0, MOST_CARDS)
    .map(answer => ({ quote: quoted(answer.want), name: answer.backer?.name ?? 'A backer', role: ownWords(answer.describes) }));
  // A question already in the FAQ opens on its answer there (2026-11-29).
  const faqs = view?.faqs ?? [];
  const plain = (text: string) => text.trim().replace(/^[“"']+|[”"']+$/g, '').trim();
  const questions: BackerQuestion[] = answers
    .filter(answer => answer.note?.trim())
    .slice(0, MOST_CARDS)
    .map((answer, index) => {
      const text = plain(answer.note!);
      const faq = faqs.find(entry => plain(entry.question).toLowerCase() === text.toLowerCase());
      return { id: `note-${index}`, question: quoted(answer.note!), text, ...(faq ? { answer: faq.answer } : {}) };
    });
  const tools = answered > 0 ? fitted(summary!.uses, TOOL_ROWS, answered) : [];
  const insights: BackerInsight[] = [];
  if (summary && answered > 0) {
    const feeling = [...summary.feeling].sort((a, b) => b.count - a.count)[0]!;
    insights.push({ label: 'Most backers feel', answer: `“${feeling.label}”`, share: shareOf(feeling.count, answered) });
    const uses = summary.uses[0];
    if (uses) insights.push({ label: 'Most backers currently use', answer: uses.label, share: shareOf(uses.count, answered) });
    const describes = summary.describes[0];
    if (describes) insights.push({ label: 'Who’s buying', answer: describes.label, share: shareOf(describes.count, answered) });
  }
  return {
    notes,
    // The checkout asks nobody why they backed.
    reasons: [],
    tools,
    questions,
    insights,
    // The table is the real one (`RealFeedback.rows`): nothing is drawn from these.
    table: { first: [], requests: [], questions: [], comments: [] },
  };
}

/** Backers Feedback for a real campaign: its own backers and their answers, with nothing of the example's. */
export function realFeedbackKit(read: BackersRead, campaignId: string, company: string | null): FeedbackKit {
  const view = read.view;
  const answered = view?.summary.answered ?? 0;
  const real: RealFeedback = {
    state: read.state,
    rows: view?.rows ?? [],
    backing: view?.backing ?? 0,
    answered,
    sentiment: BACKER_SENTIMENT.map(column => ({ ...column, count: view?.summary.feeling.find(entry => entry.id === COLUMN_FEELING[column.id])?.count ?? 0 })),
    occupations: answered > 0 ? fitted(view!.summary.describes, OCCUPATION_ROWS, answered) : [],
    exportHref: founderBackerExportPath(campaignId),
    refresh: read.refresh,
    community: view?.community ?? null,
    answer: async input => {
      const result = await answerBackerQuestion(campaignId, input);
      // Read again, so the FAQ it is now in comes back with the rest.
      read.refresh();
      return result;
    },
  };
  return { content: realFeedbackContent(view), ...(company ? { company } : {}), real };
}
