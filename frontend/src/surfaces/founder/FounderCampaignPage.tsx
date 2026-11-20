import { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { useCampaignPageBridge, useFounderPageContent } from '../campaign-page/pageContent.js';
import './founder-home.css';
import './founder-shop.css';

/*
 * A Founder's campaign page as a backer sees it (2026-11-20, the owner, of the link under the shop's name: "this
 * should link to the campaign page the backer sees"): the page Manage Shop shows, filling the window, with none of
 * the editor round it. It opens in a tab of its own from the homepage's head (`campaignPagePath`, home-kit).
 *
 * It is the page as Proovd approved it, which is what a backer gets: read through the Founder's own session, and
 * opened under a name of its own in this browser, so nothing changed in the editor here and not yet approved is
 * in it (the page's files keep an editor's changes under the name they are opened with, `proovd-scope.js`).
 *
 * Their own page, or nothing: while it is being read, and if it could not be, the sample's page never stands in
 * for it. Only a demo (`?demo`) for a Founder with no page yet (not approved) shows the sample's, as that demo's
 * Manage Shop does.
 */

/** The sample campaign, whose page stands in during a demo for a Founder with no page yet. */
const SAMPLE_CAMPAIGN = 'reference';
/** The name a campaign's page is opened under here: one no editor saves anything to. */
export const backerScope = (campaignId: string) => `backer:${campaignId}`;
/** How long the page has to say it's drawn before it's offered again. */
const LOAD_TIMEOUT = 18000;

export function FounderCampaignPage() {
  const { campaignId = '' } = useParams();
  const [params] = useSearchParams();
  const demo = params.has('demo');
  const frame = useRef<HTMLIFrameElement>(null);
  // A read that fails is asked again by itself before anything is said of it.
  const page = useFounderPageContent(campaignId, { again: 2 });
  const own = page.approved === true && page.content !== undefined;
  // The sample campaign's page is the page's own example: nothing is read for it.
  const example = page.approved === true && page.content === undefined;
  const borrowed = demo && page.approved === false;
  const opened = own || example || borrowed;
  const scope = own ? backerScope(campaignId) : example ? campaignId : SAMPLE_CAMPAIGN;
  // The sample's page is drawn from its own content: nothing is sent to it.
  const sendContent = useCampaignPageBridge(frame, own ? page.content : undefined);
  const notYet = !demo && page.approved === false;
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // The page says when it has drawn (content-overrides.js, `clipzy:edit:pageReady`).
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== frame.current?.contentWindow) return;
      if ((event.data as { type?: unknown } | null)?.type === 'clipzy:edit:pageReady') {
        setReady(true);
        setSlow(false);
      }
    };
    window.addEventListener('message', receive);
    return () => window.removeEventListener('message', receive);
  }, []);

  useEffect(() => {
    if (!opened || ready) return;
    const timeout = window.setTimeout(() => setSlow(true), LOAD_TIMEOUT);
    return () => window.clearTimeout(timeout);
  }, [opened, ready, attempt]);

  // The tab is named for the campaign, as the page names itself.
  const name = own ? page.content?.name?.trim() : '';
  useEffect(() => {
    const before = document.title;
    document.title = name || 'Your campaign page';
    return () => { document.title = before; };
  }, [name]);

  // Could not be read, or could not be drawn: either way it says so, and Reload asks again for whichever it was.
  const stuck = slow || page.failed;
  const again = () => {
    setSlow(false);
    setReady(false);
    if (page.failed) page.retry(); else setAttempt(value => value + 1);
  };

  return <div className="home home--shop">
    {notYet && <div className="home-shop__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>Your campaign page opens once you’re approved.</h1>
      <p>It opens here as soon as Proovd approves your application for payment.</p>
    </div>}
    {opened && <iframe
      key={`${scope}:${attempt}`}
      ref={frame}
      className="home-shop__frame"
      title="Your campaign page, as a backer sees it"
      allow="fullscreen"
      src={`/campaign-reference/Main.dc.html?campaign=${encodeURIComponent(scope)}`}
      onLoad={sendContent}
    />}
    {!notYet && !ready && <div className="home-shop__loading" role="status">
      <img src="/assets/proovd-logo.svg" alt="Proovd" />
      <h1>{stuck ? 'Your campaign page couldn’t open.' : 'Opening your campaign page…'}</h1>
      <p>{stuck ? 'Try loading it again.' : 'It’s on its way.'}</p>
      {stuck && <button type="button" onClick={again}>Reload</button>}
    </div>}
  </div>;
}
