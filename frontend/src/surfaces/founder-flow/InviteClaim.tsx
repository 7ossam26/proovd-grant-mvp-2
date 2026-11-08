/** Invitation entry: validates the draft before showing the supplied Scribble design. */
import { useEffect, useState } from 'react';
import { useParams } from 'react-router';
import { founderFlowPath } from '@proovd/shared';
import { Measure, Section, StatePanel } from '../../components/index.js';
import { fetchDraftLanding, type DraftLanding as DraftLandingData } from '../../features/admin/api.js';
import { LinkUnavailable } from '../LinkUnavailable.js';
import { FlowPage, HelpDrawer, useFlowNav } from './FlowPage.js';
import { ScribbleInvitation } from './scribble-invitation.js';

type State =
  | { status: 'loading' }
  | { status: 'unavailable' }
  | { status: 'ready'; draft: DraftLandingData };

export function InviteClaim() {
  const { token = '' } = useParams();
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
