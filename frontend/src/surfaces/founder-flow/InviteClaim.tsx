/** Invitation entry: validates the draft before showing the supplied Scribble design. */
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { Measure, Section, StatePanel } from '../../components/index.js';
import { fetchDraftLanding, type DraftLanding as DraftLandingData } from '../../features/admin/api.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { FlowPage, HelpDrawer, useFlowNav } from './FlowPage.js';
import { PITCH_DEMO } from './referenceWalkthrough.js';
import { ScribbleInvitation } from './scribble-invitation.js';

/**
 * Local builds only (pitch-demo mode, like `/creator-invitation/reference`):
 * `/draft/reference` asks the development-only backend route for a brand-new
 * test invite and forwards to it, so every visit walks the real flow from the
 * start without anyone creating an invite by hand.
 *
 * When that route is not there (a backend not running in development), it
 * falls back to playing the intro with sample details. There is no draft
 * behind the fallback, so its Accept replays the intro.
 */
export const SAMPLE_INVITE_TOKEN = 'reference';
export const DEV_TEST_INVITE_PATH = '/api/dev/founder-test-invite';
const isSampleInvite = (token: string) => PITCH_DEMO && token === SAMPLE_INVITE_TOKEN;
const SAMPLE_DRAFT: Pick<DraftLandingData, 'recipientName' | 'productName'> = {
  recipientName: 'Maya',
  productName: 'Maya Labs',
};

type State =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; draft: DraftLandingData };

export function InviteClaim() {
  const { token = '' } = useParams();
  if (isSampleInvite(token)) return <TestInvite />;
  return <RealInvite token={token} />;
}

function TestInvite() {
  const navigate = useNavigate();
  const [fallback, setFallback] = useState(false);
  // One request per visit: StrictMode runs this effect twice in development,
  // and each request creates a Founder.
  const created = useRef<Promise<string | null> | null>(null);

  useEffect(() => {
    let cancelled = false;
    created.current ??= fetch(DEV_TEST_INVITE_PATH, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    }).then(async (response) => {
      const body = (await response.json().catch(() => null)) as { path?: string } | null;
      return response.ok && body?.path ? body.path : null;
    });
    created.current
      .then((path) => {
        if (cancelled) return;
        if (path) void navigate(path, { replace: true });
        else setFallback(true);
      })
      .catch(() => {
        if (!cancelled) setFallback(true);
      });
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  if (fallback) return <SampleInvite />;
  return (
    <Section>
      <Measure>
        <StatePanel
          state="Creating a test invite"
          whatHappened="Local builds make a fresh test Founder and invite each time this page opens."
          next="You are taken to the new invite as soon as it exists."
          owner="Proovd"
          nextUpdate="Within a few seconds"
          action="No action needed"
          reference="Test invite"
        />
      </Measure>
    </Section>
  );
}

function SampleInvite() {
  const [run, setRun] = useState(0);
  return (
    <FlowPage pageId="invite" param={SAMPLE_INVITE_TOKEN}>
      <ScribbleInvitation
        key={run}
        recipientName={SAMPLE_DRAFT.recipientName}
        productName={SAMPLE_DRAFT.productName}
        onAccept={() => setRun((r) => r + 1)}
        renderHelp={(className, tabIndex) => (
          <HelpDrawer
            pageId="invite"
            param={SAMPLE_INVITE_TOKEN}
            trigger={<button type="button" className={className} tabIndex={tabIndex}>HELP</button>}
          />
        )}
      />
    </FlowPage>
  );
}

function RealInvite({ token }: { token: string }) {
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    fetchDraftLanding(token)
      .then((draft) => {
        if (!cancelled) setState({ status: 'ready', draft });
      })
      .catch(() => {
        // Every invalid, revoked or expired invitation keeps the same failure surface.
        if (!cancelled) setState({ status: 'unavailable' });
      });
    return () => { cancelled = true; };
  }, [token]);

  if (state.status === 'unavailable') return <LinkUnavailable />;
  if (state.status === 'loading') {
    return (
      <Section>
        <Measure>
          <StatePanel
            state="Opening your invite"
            whatHappened="We're checking your link. Nothing has been submitted and nothing has been charged."
            next="Your invite appears here as soon as it opens."
            owner="Proovd"
            nextUpdate="Within a few seconds"
            action="No action needed"
            reference="Your invitation link"
          />
        </Measure>
      </Section>
    );
  }

  return (
    <FlowPage pageId="invite" param={token}>
      <InviteScreen token={token} draft={state.draft} />
    </FlowPage>
  );
}

function InviteScreen({ token, draft }: { token: string; draft: DraftLandingData }) {
  const { leave } = useFlowNav();
  return (
    <ScribbleInvitation
      recipientName={draft.recipientName}
      productName={draft.productName}
      onAccept={() => leave(founderFlowPath('problem', token))}
      renderHelp={(className, tabIndex) => (
        <HelpDrawer
          pageId="invite"
          param={token}
          trigger={<button type="button" className={className} tabIndex={tabIndex}>HELP</button>}
        />
      )}
    />
  );
}
