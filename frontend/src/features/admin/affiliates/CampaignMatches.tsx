/**
 * The affiliates set for one Founder (2026-11-16).
 *
 * Admin chooses who will promote a Founder's campaign and the share of each
 * sale they earn. It is done while approving the Founder for payment — the
 * block sits on Application review — and the same block is the Matching stage,
 * so the two can never show different lists.
 *
 * ── Admin sets; the two sides answer ────────────────────────────────────────
 * Setting an affiliate puts them in the Founder's "Choose your affiliates"
 * screens and puts the Founder's pitch in the affiliate's. Each accepts or
 * passes there. Nothing here answers for either of them: this block shows what
 * they said and lets Admin change who is set.
 *
 * ── Edited where it stands ─────────────────────────────────────────────────
 * No dialog and no reason box: tick one or several, set. The share is always
 * 35% (2026-11-17, `AFFILIATE_SHARE_PERCENT`), so there is nothing to type;
 * one set before that rule at another share can be put to 35% from its row,
 * until somebody has accepted it — after that the server refuses, and says to
 * remove and set again so both are asked afresh. The record of each change is
 * the offer history the server keeps.
 *
 * ── Posts, and the dashboard sim (2026-11-19) ──────────────────────────────
 * Each affiliate's handed-in posts are accepted, or sent back with what to
 * change, from their row. The first post accepted starts this Founder's
 * dashboard sim at Day 1; its day is shown once, over the affiliates, because
 * one campaign has one sim, and it moves only when Admin moves it there.
 *
 * An accepted post can be removed from the same row (2026-11-20). It comes off
 * the Founder's dashboard, and the sim stays on its day. One with a picture
 * shows it as the dashboard frames it, to slide left or right.
 */

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { AdminRequestError } from '../api.js';
import { announcePostsChanged, onPostsChanged } from '../postsAwaiting.js';
import { AddAffiliateDialog } from './AddAffiliateDialog.js';
import { AffiliateFace, HandInForAffiliate, MatchPosts, SimDay, postName, type MovePostStill } from './AffiliateParts.js';
import { useDragOrder } from './useDragOrder.js';
import {
  AFFILIATE_SHARE_PERCENT,
  MATCH_STATE_LABELS,
  channelLabel,
  decidePost,
  decisionLabel,
  fetchCampaignMatches,
  issueInvitationLink,
  percentLabel,
  cropPostStill,
  removeCampaignMatch,
  orderCampaignMatches,
  removePost,
  editPostWords,
  replacePostPicture,
  handInPostFor,
  setCampaignMatch,
  setSimDay,
  type CampaignMatches,
} from './api.js';

interface Props {
  campaignId: string | null;
  /** The Founder's first name, for the headings. */
  founderName: string;
  /** Called after a change the rest of the record should re-read. */
  onChanged?: () => void;
  /** Called with the list whenever it is read or changed, for a screen that summarises it. */
  onLoaded?: (view: CampaignMatches) => void;
}

export const refusal = (caught: unknown): string => {
  if (!(caught instanceof AdminRequestError)) return 'That did not go through. Nothing was changed.';
  const { title, whatHappened, next } = caught.detail;
  return [title, whatHappened, next].filter(Boolean).join(' — ');
};

/**
 * Keeps where a dashboard's frame looks across an accepted post's picture (2026-11-20). It answers null once kept,
 * or the server's refusal in words: the picture's own row says which, so the screen's line and its list stay as
 * they are while the slider is moved again and again.
 */
export const keepPostStill: MovePostStill = (post, crop, layout) => cropPostStill(post.id, crop, layout).then((saved) => {
  // A blurred copy is made by Proovd as the framing is kept (2026-12-04): the lists read again to have it, so every
  // look at the post draws it.
  if ((saved.stillCrop ?? saved.stillCropTile)?.blur) announcePostsChanged();
  return null;
}, refusal);

/** How a link's expiry reads beside it. */
function expiryLine(expiresAt: string | null): string {
  if (!expiresAt) return 'It does not expire.';
  const at = new Date(expiresAt);
  if (Number.isNaN(at.getTime())) return '';
  return `It works until ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}.`;
}

/* ── One invitation link, shown so it can be passed on ────────────────────── */

export function InvitationLinkLine({ url, expiresAt, copied }: { url: string; expiresAt: string | null; copied: boolean }) {
  return (
    <p className="match-link" role="status">
      <strong>{copied ? 'Invitation link copied.' : 'Invitation link — copy it from here.'}</strong>
      <input
        readOnly
        aria-label="Invitation link"
        value={url}
        onFocus={(event) => event.currentTarget.select()}
      />
      <small>
        {expiryLine(expiresAt)} Send it to the affiliate yourself: no email was sent. Making a new
        link switches this one off.
      </small>
    </p>
  );
}

/** Makes a fresh link for one affiliate and puts it on the clipboard where the browser allows. */
export function useInvitationLinks() {
  const [links, setLinks] = useState<Record<string, { url: string; expiresAt: string | null; copied: boolean }>>({});
  const make = useCallback(async (prospectId: string): Promise<string | null> => {
    try {
      const link = await issueInvitationLink(prospectId);
      let copied = false;
      try {
        await navigator.clipboard.writeText(link.url);
        copied = true;
      } catch {
        // The link is shown beside the button, so it can still be copied by hand.
      }
      setLinks((prev) => ({ ...prev, [prospectId]: { url: link.url, expiresAt: link.expiresAt, copied } }));
      return null;
    } catch (caught: unknown) {
      return refusal(caught);
    }
  }, []);
  return { links, make };
}

/* ── The share ──────────────────────────────────────────────────────────── */

/** The fixed share, said where the form used to ask for one. */
export function FixedShare() {
  return (
    <div className="matching-share">
      <span>Their share of each sale</span>
      <strong>{percentLabel(AFFILIATE_SHARE_PERCENT)}</strong>
      <small>Always {percentLabel(AFFILIATE_SHARE_PERCENT)}, for every affiliate.</small>
    </div>
  );
}

/** Who an affiliate on the list is, for the chooser and for what is said after. */
const poolName = (row: { name: string | null; handle: string | null }) => row.name ?? row.handle ?? 'Unnamed affiliate';

/** `Maya`, `Maya and Omar`, `Maya, Omar and Lina`. */
function joinNames(names: string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/* ── The block ────────────────────────────────────────────────────────────── */

/** 1 → "1st", 2 → "2nd", 11 → "11th": where an affiliate stands in the Founder's list. */
const ordinal = (n: number) => {
  const tens = n % 100, ones = n % 10;
  return `${n}${tens >= 11 && tens <= 13 ? 'th' : ones === 1 ? 'st' : ones === 2 ? 'nd' : ones === 3 ? 'rd' : 'th'}`;
};

export function CampaignMatchesSection({ campaignId, founderName: givenName, onChanged, onLoaded }: Props) {
  const founderName = givenName.trim() || 'this Founder';
  const [view, setViewState] = useState<CampaignMatches | null>(null);
  const report = useRef(onLoaded);
  report.current = onLoaded;
  const setView = useCallback((next: CampaignMatches) => {
    setViewState(next);
    report.current?.(next);
  }, []);
  const [loadProblem, setLoadProblem] = useState<string | null>(null);
  /** The affiliates ticked in the chooser (several at once, 2026-11-17). */
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set());
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { links, make } = useInvitationLinks();

  const load = useCallback(() => {
    if (!campaignId) {
      setView({ matches: [], pool: [] });
      return;
    }
    fetchCampaignMatches(campaignId)
      .then((next) => {
        setView(next);
        setLoadProblem(null);
      })
      .catch((caught: unknown) => {
        setView({ matches: [], pool: [] });
        setLoadProblem(refusal(caught));
      });
  }, [campaignId, setView]);

  useEffect(load, [load]);
  // A post decided elsewhere on the screen (the Founder page's posts to check, 2026-11-29) is read again here.
  useEffect(() => onPostsChanged(load), [load]);

  async function write(work: () => Promise<CampaignMatches>, done: string): Promise<string | null> {
    setBusy(true);
    setProblem(null);
    setSaid(null);
    try {
      setView(await work());
      setSaid(done);
      onChanged?.();
      return null;
    } catch (caught: unknown) {
      return refusal(caught);
    } finally {
      setBusy(false);
    }
  }

  /**
   * A decision on a post, the removal of an accepted one, or a move of the dashboard sim's day (2026-11-19). None
   * answers with the list, so it is read again after the write. Resolves to true once it went through. A refusal
   * can mean this screen is behind (somebody else decided or removed the post, or the sim has not started), so the
   * list is read again under the server's words.
   */
  async function settle(work: () => Promise<unknown>, done: string): Promise<boolean> {
    if (!campaignId) return false;
    const failed = await write(async () => {
      await work();
      // Saved by now. If the list cannot be read again it stays as it was, rather than the write being called refused.
      return fetchCampaignMatches(campaignId).catch(() => view ?? { matches: [], pool: [] });
    }, done);
    if (!failed) return true;
    setProblem(failed);
    fetchCampaignMatches(campaignId).then(setView).catch(() => undefined);
    return false;
  }

  /**
   * Every ticked affiliate is set at 35%, one after another in the list's
   * order. One the server refuses stays ticked, with its reason said, and the
   * rest go ahead.
   */
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!campaignId || busy) return;
    const picked = (view?.pool ?? []).filter((row) => chosen.has(row.prospectId));
    if (picked.length === 0) {
      setProblem('Tick at least one affiliate to set.');
      return;
    }
    setBusy(true);
    setProblem(null);
    setSaid(null);
    const set: string[] = [];
    const refused: string[] = [];
    const left = new Set<string>();
    for (const row of picked) {
      try {
        setView(await setCampaignMatch(campaignId, row.prospectId, AFFILIATE_SHARE_PERCENT));
        set.push(poolName(row));
      } catch (caught: unknown) {
        refused.push(`${poolName(row)} was not set: ${refusal(caught)}`);
        left.add(row.prospectId);
      }
    }
    setBusy(false);
    setChosen(left);
    if (set.length > 0) {
      onChanged?.();
      setSaid(
        set.length === 1
          ? `${set[0]} is set for ${founderName} at ${percentLabel(AFFILIATE_SHARE_PERCENT)}.`
          : `${joinNames(set)} are set for ${founderName} at ${percentLabel(AFFILIATE_SHARE_PERCENT)}.`,
      );
    }
    if (refused.length > 0) setProblem(refused.join(' '));
  }

  const toggle = (prospectId: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(prospectId)) next.delete(prospectId);
      else next.add(prospectId);
      return next;
    });

  const matches = view?.matches ?? [];
  const pool = view?.pool ?? [];
  const on = matches.filter((match) => match.state === 'matched').length;

  /*
   * The Founder meets the affiliates in this order (2026-12-01, the owner: "I want to order them from the admin by
   * which affiliate appears first"). Each is dragged by the grip left of their picture, or moved a place with the
   * arrow keys (2026-12-02, the owner: "make this like a grab thing on the left of the pics instead of buttons"). The
   * list takes its new order at once and the whole order is saved; refused, the list is read again as it is kept.
   */
  const reorder = (from: number, to: number) => {
    if (!campaignId || busy || !view || from === to || to < 0 || to >= matches.length) return;
    const rows = [...matches];
    const [moved] = rows.splice(from, 1);
    if (!moved) return;
    rows.splice(to, 0, moved);
    const name = moved.name ?? moved.handle ?? 'Unnamed affiliate';
    setView({ ...view, matches: rows });
    void (async () => {
      const failed = await write(
        () => orderCampaignMatches(campaignId, rows.map((row) => row.associationId)),
        `${name} is now ${ordinal(to + 1)} in ${founderName}’s list.`,
      );
      if (failed) {
        setProblem(failed);
        load();
      }
    })();
  };
  const order = useDragOrder({ disabled: busy, onMove: reorder });
  const gripHint = useId();
  const placeholder =
    view === null
      ? 'Reading the list…'
      : loadProblem
        ? 'The list could not be read'
        : 'Everyone on the list is already set';
  // The find box narrows the list once it is long enough to need it.
  const needle = find.trim().toLowerCase();
  const shown = needle
    ? pool.filter((row) => [row.name, row.handle, row.audience].some((part) => part?.toLowerCase().includes(needle)))
    : pool;
  const allShownChosen = shown.length > 0 && shown.every((row) => chosen.has(row.prospectId));
  const count = [...chosen].filter((id) => pool.some((row) => row.prospectId === id)).length;

  return (
    <>
      <form className="matching-add-form" onSubmit={(event) => void add(event)} noValidate>
        <div>
          <h2>Affiliates for {founderName}</h2>
          <p>
            Choose who promotes this campaign and the share of each sale they earn.{' '}
            {founderName} sees each one in “Choose your affiliates”, and each affiliate sees{' '}
            {founderName}’s pitch. Both accept or pass in their own flow.
          </p>
          <span className="inline-actions">
            <button type="button" onClick={() => setAdding(true)}>
              Add someone new to the list
            </button>
          </span>
        </div>
        <fieldset className="matching-pick" disabled={!campaignId || busy}>
          <legend>Affiliates</legend>
          {pool.length > 6 ? (
            <input
              type="search"
              className="matching-pick__find"
              aria-label="Find an affiliate"
              placeholder="Find by name, handle or audience"
              value={find}
              onChange={(event) => setFind(event.target.value)}
            />
          ) : null}
          {pool.length === 0 ? (
            <p className="matching-pick__empty">{placeholder}</p>
          ) : (
            <div className="matching-pick__list" role="group" aria-label={`Affiliates to set for ${founderName}`}>
              {shown.map((row) => (
                <label key={row.prospectId} className="matching-pick__row">
                  <input type="checkbox" checked={chosen.has(row.prospectId)} onChange={() => toggle(row.prospectId)} />
                  <span className="matching-pick__name">{poolName(row)}</span>
                  <span className="matching-pick__meta">
                    {[row.handle, channelLabel(row.platform), row.audience].filter(Boolean).join(' · ') || 'Nothing else recorded'}
                  </span>
                </label>
              ))}
              {shown.length === 0 ? <p className="matching-pick__empty">Nobody on the list matches “{find.trim()}”.</p> : null}
            </div>
          )}
          {pool.length > 0 ? (
            <div className="matching-pick__tools">
              <span>{count === 0 ? 'None ticked' : `${count} ticked`}</span>
              {shown.length > 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setChosen((current) => {
                      const next = new Set(current);
                      for (const row of shown) {
                        if (allShownChosen) next.delete(row.prospectId);
                        else next.add(row.prospectId);
                      }
                      return next;
                    })
                  }
                >
                  {allShownChosen ? 'Untick these' : needle ? 'Tick all shown' : 'Tick all'}
                </button>
              ) : null}
            </div>
          ) : null}
        </fieldset>
        <FixedShare />
        <button className="primary" type="submit" disabled={busy || !campaignId || count === 0}>
          {count > 1 ? `Set ${count} for ${founderName}` : `Set for ${founderName}`}
        </button>
      </form>

      {/* Both can be true after setting several: some set, one refused. */}
      {said ? (
        <p className="match-line" role="status">
          {said}
        </p>
      ) : null}
      {problem ?? loadProblem ? (
        <p className="match-line match-line--problem" role="alert">
          {problem ?? loadProblem}
        </p>
      ) : null}

      <section className="creator-records" ref={order.list} aria-label={`Affiliates set for ${founderName}`}>
        <span id={gripHint} className="sr-only">
          Drag up or down, or use the up and down arrow keys. {founderName} meets the affiliates in this order.
        </span>
        <header>
          <h2>Set for {founderName}</h2>
          <span>
            {matches.length === 1 ? '1 affiliate' : `${matches.length} affiliates`} ·{' '}
            {on === 1 ? '1 partnership on' : `${on} partnerships on`}
          </span>
        </header>

        {view !== null && matches.length === 0 ? (
          <p className="match-empty">
            No affiliate is set for {founderName} yet. Set at least one before the invitation goes
            out: {founderName}’s “It’s a match” screen shows who was set.
          </p>
        ) : null}

        {/* One campaign, so one sim and one day: every row carries the same one. It is shown once, over the
            affiliates whose posts start it. */}
        {matches.length > 0 ? (
          <SimDay
            day={matches[0]?.simDay ?? null}
            busy={busy}
            onMove={(day) => settle(() => setSimDay(campaignId as string, day), `The dashboard sim for ${founderName} is on Day ${day}.`)}
          />
        ) : null}

        {matches.map((match, place) => {
          const name = match.name ?? match.handle ?? 'Unnamed affiliate';
          const who = name.split(/\s+/)[0] ?? name;
          const link = links[match.prospectId];
          const context = [channelLabel(match.platform), match.niche].filter(Boolean).join(' · ');
          return (
            <article className="creator-record" key={match.associationId} data-drag-id={match.associationId}>
              <div className={matches.length > 1 ? 'creator-main creator-main--grip' : 'creator-main'}>
                {matches.length > 1 ? (
                  <button
                    type="button"
                    className="match-grip"
                    aria-label={`Move ${name}, ${ordinal(place + 1)} of ${matches.length}`}
                    aria-describedby={gripHint}
                    aria-disabled={busy || undefined}
                    {...order.grip(place, matches.length)}
                  >
                    <svg viewBox="0 0 10 16" aria-hidden="true">
                      {[3, 8, 13].flatMap((y) => [2, 8].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.7" />))}
                    </svg>
                  </button>
                ) : null}
                <AffiliateFace photo={match.photo} name={name} />
                <span>{match.handle ?? 'No handle recorded'}</span>
                <h3>{name}</h3>
                <p>{context || 'No channel or niche recorded'}</p>
              </div>
              {/* DOM order is audience, share, affiliate, Founder, account. The
                  stylesheet places the cells by `nth-child`, so the order is
                  what puts the share and the Founder's answer in the lead column. */}
              <dl>
                <div>
                  <dt>Audience</dt>
                  <dd>{match.audience ?? 'Not recorded'}</dd>
                </div>
                <div>
                  <dt>Share of each sale</dt>
                  <dd>{percentLabel(match.percent)}</dd>
                </div>
                <div>
                  <dt>{name.split(/\s+/)[0]}’s answer</dt>
                  <dd>
                    {match.state === 'ended' ? MATCH_STATE_LABELS.ended : decisionLabel(match.affiliateDecision)}
                    {match.hasAccount ? '' : ' · no account yet'}
                  </dd>
                </div>
                <div>
                  <dt>{founderName}’s answer</dt>
                  <dd>{decisionLabel(match.founderDecision)}</dd>
                </div>
                <div>
                  <dt>Where it stands</dt>
                  <dd>{MATCH_STATE_LABELS[match.state]}</dd>
                </div>
              </dl>
              <MatchPosts
                posts={match.posts}
                who={who}
                maker={{ name, handle: match.handle, platform: match.platform, photo: match.photo }}
                state={match.state}
                busy={busy}
                onDecide={(post, outcome, detail) =>
                  settle(
                    () => decidePost(post.id, outcome, detail),
                    outcome === 'accept'
                      ? `${who}’s ${postName(post)} is accepted.`
                      : `${who} was asked to change their ${postName(post)}.`,
                  )
                }
                onRemove={(post) =>
                  settle(
                    () => removePost(post.id),
                    `${who}’s ${postName(post)} is removed. It no longer shows on ${founderName}’s dashboard.`,
                  )
                }
                onMoveStill={keepPostStill}
                onEditWords={(post, words) => settle(() => editPostWords(post.id, words), `What ${who}’s ${postName(post)} says is saved.`)}
                onReplacePicture={(post, file) => settle(() => replacePostPicture(post.id, file), `${who}’s ${postName(post)} has its new picture.`)}
              />
              {/* A post handed in for them, where their partnership is on (2026-12-02). */}
              {match.state === 'matched' && campaignId ? (
                <HandInForAffiliate
                  who={who}
                  platform={match.platform}
                  busy={busy}
                  onHandIn={(post) => settle(() => handInPostFor(campaignId, match.associationId, post), `A post is handed in for ${who}. It waits to be checked.`)}
                />
              ) : null}
              <div className="inline-actions">
                {match.percent === AFFILIATE_SHARE_PERCENT ? null : (
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={`Make ${name}’s share ${percentLabel(AFFILIATE_SHARE_PERCENT)}`}
                    onClick={() =>
                      void (async () => {
                        const failed = await write(
                          () => setCampaignMatch(campaignId as string, match.prospectId, AFFILIATE_SHARE_PERCENT),
                          `${name}’s share is now ${percentLabel(AFFILIATE_SHARE_PERCENT)}.`,
                        );
                        if (failed) setProblem(failed);
                      })()
                    }
                  >
                    Make it {percentLabel(AFFILIATE_SHARE_PERCENT)}
                  </button>
                )}
                {match.hasAccount ? null : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void (async () => {
                        setProblem(null);
                        setSaid(null);
                        const failed = await make(match.prospectId);
                        if (failed) setProblem(failed);
                      })()
                    }
                  >
                    {link ? 'Make a new invitation link' : 'Copy invitation link'}
                  </button>
                )}
                <Link className="match-open" to={`/admin/creators/${encodeURIComponent(match.prospectId)}`}>
                  Open affiliate
                </Link>
                {removing === match.associationId ? (
                  <>
                    <button
                      type="button"
                      data-danger
                      disabled={busy}
                      onClick={() =>
                        void (async () => {
                          const failed = await write(
                            () => removeCampaignMatch(campaignId as string, match.associationId),
                            `${name} is no longer set for ${founderName}.`,
                          );
                          setRemoving(null);
                          if (failed) setProblem(failed);
                        })()
                      }
                    >
                      Yes, remove {name.split(/\s+/)[0]}
                    </button>
                    <button type="button" onClick={() => setRemoving(null)}>
                      Keep
                    </button>
                  </>
                ) : (
                  <button type="button" data-danger onClick={() => setRemoving(match.associationId)}>
                    Remove
                  </button>
                )}
              </div>
              {link ? <InvitationLinkLine {...link} /> : null}
            </article>
          );
        })}
      </section>

      {adding ? (
        <AddAffiliateDialog
          onClose={() => setAdding(false)}
          onCreated={(prospectId, name) => {
            setAdding(false);
            setSaid(`${name} is on the list and ticked. Set them for ${founderName} when you are ready.`);
            setProblem(null);
            if (campaignId) {
              fetchCampaignMatches(campaignId)
                .then((next) => {
                  setView(next);
                  setChosen((current) => new Set(current).add(prospectId));
                })
                .catch(() => undefined);
            }
          }}
        />
      ) : null}
    </>
  );
}
