import { submitVetting } from '../vetting/service.js';
import type { Harness } from './app-harness.js';

/** The current submit endpoint signs in immediately. Tests of the earlier
 * two-step claim need the intermediate state before the account is created. */
export async function legacySubmission(h: Harness, draftId: string, type: 'pre_build' | 'pre_launch' = 'pre_build') {
  if (type === 'pre_build') {
    const result = await submitVetting(h.db, draftId, 'draft:' + draftId);
    if (!result.ok) throw Error(result.message);
    return result.state;
  }
  // A grandfathered launch can no longer be created by the public form.
  const row = await h.pool.query(
    `with saved as (
      update campaign_vetting set selected_type='pre_launch', submitted_at=now()
      where draft_id=$1 and submitted_at is null returning campaign_id
    ) update campaigns set type='pre_launch', type_locked_at=now(), status='vetting_submitted'
      from saved where id=saved.campaign_id and status='invited_draft' returning id`, [draftId]);
  if (row.rowCount !== 1) throw Error('Historical launch fixture missing');
  return { lockedType: 'pre_launch' };
}
