/**
 * The posts waiting on Admin, at the top of a Founder's page (2026-11-29).
 *
 * The owner: "When an affiliate posts I need to be able to see it on the
 * founders admin dash and accept or reject from there." Each affiliate's posts
 * that are not checked yet are listed under them, with the same rows the
 * affiliates block on the Matching stage draws (`MatchPosts`): open the post,
 * then Accept, or Ask for a change with what to change. Both are the existing
 * decision (`POST /api/admin/post-submissions/:id/decide`): an accepted post
 * goes on the Founder's dashboard, and asking for a change sends the affiliate
 * what Admin wrote.
 *
 * It reads the same list the affiliates block reads, so it can never show a
 * post that block does not, and it sits above whichever stage the Founder is
 * at, because posts arrive at any of them. With nothing waiting it draws
 * nothing. A decision made here or in the block below is read again by both.
 */

import { useCallback, useEffect, useState } from 'react';
import { AffiliateFace, MatchPosts, postName, type DecidePost, type EditPostWords, type ReplacePostPicture } from '../affiliates/AffiliateParts.js';
import { refusal } from '../affiliates/CampaignMatches.js';
import { channelLabel, decidePost, editPostWords, fetchCampaignMatches, replacePostPicture, type AdminMatch, type CampaignMatches } from '../affiliates/api.js';
import { keepPostStill } from '../affiliates/CampaignMatches.js';
import { onPostsChanged } from '../postsAwaiting.js';

const WAITING = 'submitted';

interface Props {
  campaignId: string | null;
  /** The Founder's first name, for the lines it says. */
  founderName: string;
}

/** Each affiliate with a post still to check, and only those posts. */
function waitingOf(view: CampaignMatches | null): { match: AdminMatch; posts: AdminMatch['posts'] }[] {
  return (view?.matches ?? []).flatMap((match) => {
    const posts = match.posts.filter((post) => post.status === WAITING);
    return posts.length > 0 ? [{ match, posts }] : [];
  });
}

export function PostsWaiting({ campaignId, founderName: givenName }: Props) {
  const founderName = givenName.trim() || 'this Founder';
  const [view, setView] = useState<CampaignMatches | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!campaignId) {
      setView(null);
      return;
    }
    fetchCampaignMatches(campaignId)
      .then(setView)
      // Not read, nothing is drawn: the stage below still has its own list, and the directory its count.
      .catch(() => undefined);
  }, [campaignId]);

  useEffect(load, [load]);
  useEffect(() => onPostsChanged(load), [load]);

  const waiting = waitingOf(view);
  const count = waiting.reduce((total, row) => total + row.posts.length, 0);
  if (count === 0 && !said && !problem) return null;

  /**
   * A change to a post that leaves it waiting (2026-12-03, the owner: "admin should be able to edit these and replace
   * the image itself"): what it says, or its picture. Saved, the list is read again; refused, the server's words.
   */
  const change = async (work: () => Promise<unknown>, done: string): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setSaid(null);
    setProblem(null);
    try {
      await work();
      setSaid(done);
      load();
      return true;
    } catch (caught: unknown) {
      setProblem(refusal(caught));
      load();
      return false;
    } finally {
      setBusy(false);
    }
  };
  const editFor = (who: string): EditPostWords => (post, words) =>
    change(() => editPostWords(post.id, words), `What ${who}’s ${postName(post)} says is saved.`);
  const replaceFor = (who: string): ReplacePostPicture => (post, file) =>
    change(() => replacePostPicture(post.id, file), `${who}’s ${postName(post)} has its new picture.`);

  const decideFor =
    (who: string): DecidePost =>
    async (post, outcome, detail) => {
      if (busy) return false;
      setBusy(true);
      setSaid(null);
      setProblem(null);
      try {
        // Decided, the panel is told (`decidePost`), and this list, the block below and the tab's dot read again.
        await decidePost(post.id, outcome, detail);
        setSaid(
          outcome === 'accept'
            ? `${who}’s ${postName(post)} is accepted.`
            : `${who} was asked to change their ${postName(post)}.`,
        );
        return true;
      } catch (caught: unknown) {
        // Often this screen is behind: the post was decided elsewhere. Read again under the server's words.
        setProblem(refusal(caught));
        load();
        return false;
      } finally {
        setBusy(false);
      }
    };

  return (
    <section className="workspace posts-waiting" aria-label={`Posts to check for ${founderName}`}>
      <div className="workspace-grid">
        <div className="workspace-inner">
          <section className="creator-records">
            <header>
              <h2>Posts to check</h2>
              <span>{count === 0 ? 'None waiting' : `${count} waiting`}</span>
            </header>
            {said ? (
              <p className="match-line" role="status">
                {said}
              </p>
            ) : null}
            {problem ? (
              <p className="match-line match-line--problem" role="alert">
                {problem}
              </p>
            ) : null}
            {count === 0 ? (
              <p className="match-empty">Nothing else is waiting for you on {founderName}’s campaign.</p>
            ) : null}
            {waiting.map(({ match, posts }) => {
              const name = match.name ?? match.handle ?? 'Unnamed affiliate';
              const who = name.split(/\s+/)[0] ?? name;
              const context = [channelLabel(match.platform), match.niche].filter(Boolean).join(' · ');
              return (
                <article className="creator-record" key={match.associationId}>
                  <div className="creator-main">
                    <AffiliateFace photo={match.photo} name={name} />
                    <span>{match.handle ?? 'No handle recorded'}</span>
                    <h3>{name}</h3>
                    <p>{context || 'No channel or niche recorded'}</p>
                  </div>
                  <MatchPosts posts={posts} who={who} maker={{ name, handle: match.handle, platform: match.platform, photo: match.photo }} state={match.state} busy={busy} onDecide={decideFor(who)} onMoveStill={keepPostStill} onEditWords={editFor(who)} onReplacePicture={replaceFor(who)} />
                </article>
              );
            })}
          </section>
        </div>
      </div>
    </section>
  );
}
