import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { copyTestCampaignMatches, issueAffiliateLinkForAssociation } from '../affiliates/matches.js';
import { ensureSignupProfile } from '../affiliates/signup.js';
import type { TokenService } from '../auth/token-service.js';
import type { Database } from '../db/client.js';
import { account, session, user } from '../db/schema/auth.js';
import { campaigns, campaignAffiliateAssociations, campaignStatusHistory } from '../db/schema/domain.js';
import { affiliateSignupProfiles, currentAffiliateSignup } from '../db/schema/affiliate-signup.js';
import { affiliateProspects } from '../db/schema/affiliates.js';
import { campaignDrafts, founderProspects } from '../db/schema/invitations.js';
import { secureTokens } from '../db/schema/tokens.js';
import { campaignVetting, founderClaimProfiles } from '../db/schema/vetting.js';
import { createManualInvitationLink, type InvitationContext } from '../invitations/service.js';
import { insertAuditEvent, type PanelActor, type Tx } from './panel/service.js';

export class TestRestartRefused extends Error {}

// Keep the historical account id on its completed records. Free its login address
// so the same founder can walk through ordinary account creation again locally.
async function retireTestLogin(tx: Tx, role: 'founder' | 'affiliate', prospectId: string, campaignId: string, userId: string) {
  const [owner] = await tx.select({ role: user.role }).from(user).where(eq(user.id, userId)).for('update');
  if (!owner) return;
  const prospects = role === 'founder' ? founderProspects : affiliateProspects;
  const [otherProspect] = await tx.select({ id: prospects.id }).from(prospects)
    .where(and(eq(prospects.claimedUserId, userId), ne(prospects.id, prospectId))).limit(1);
  const [otherClaim] = role === 'founder' ? await tx.select({ id: founderClaimProfiles.id }).from(founderClaimProfiles)
    .innerJoin(campaigns, eq(campaigns.id, founderClaimProfiles.campaignId))
    .where(and(eq(founderClaimProfiles.claimedUserId, userId), ne(campaigns.id, campaignId), isNull(campaigns.archivedAt))).limit(1)
    : await tx.select({ id: affiliateSignupProfiles.id }).from(affiliateSignupProfiles)
      .where(currentAffiliateSignup(and(eq(affiliateSignupProfiles.claimedUserId, userId), ne(affiliateSignupProfiles.prospectId, prospectId))!)).limit(1);
  if (owner.role !== role || otherProspect || otherClaim) {
    throw new TestRestartRefused('This login belongs to another record as well. Use a separate test login.');
  }
  await tx.delete(session).where(eq(session.userId, userId));
  await tx.delete(account).where(eq(account.userId, userId));
  await tx.update(user).set({ email: `retired-${randomUUID()}@example.invalid`, emailVerified: false })
    .where(eq(user.id, userId));
}

async function restartAffiliate(tx: Tx, tokens: TokenService, who: PanelActor, appBaseUrl: string,
  replacement: string, match: { prospectId: string; associationId: string }) {
  const [person] = await tx.select().from(affiliateProspects).where(eq(affiliateProspects.id, match.prospectId)).for('update');
  if (!person) throw new TestRestartRefused('An assigned affiliate could not be found. Refresh the founder record.');
  const name = person.publicHandle || person.legalName || person.email || 'Affiliate';
  const [signup] = await tx.select({ profile: affiliateSignupProfiles, archivedAt: campaigns.archivedAt })
    .from(affiliateSignupProfiles)
    .innerJoin(campaignAffiliateAssociations, eq(campaignAffiliateAssociations.id, affiliateSignupProfiles.associationId))
    .innerJoin(campaigns, eq(campaigns.id, campaignAffiliateAssociations.campaignId))
    .where(currentAffiliateSignup(eq(affiliateSignupProfiles.prospectId, person.id))).for('update', { of: affiliateSignupProfiles });
  const userId = person.claimedUserId ?? signup?.profile.claimedUserId;
  const [other] = await tx.select({ invited: sql<boolean>`bool_or(${campaignAffiliateAssociations.invitationStatus} = 'sent')` }).from(campaignAffiliateAssociations)
    .innerJoin(campaigns, eq(campaigns.id, campaignAffiliateAssociations.campaignId))
    .where(and(eq(campaignAffiliateAssociations.prospectId, person.id), ne(campaigns.id, replacement),
      isNull(campaigns.archivedAt), ne(campaignAffiliateAssociations.status, 'removed'))).groupBy(campaignAffiliateAssociations.prospectId);
  // Signup belongs to the person. A shared account or another founder's open invitation can still be in use.
  if (other && (userId || (signup ? !signup.archivedAt : other.invited))) {
    return { prospectId: person.id, name, invitationUrl: null, shared: userId ? 'account' as const : 'invitation' as const };
  }
  const now = new Date();
  if (signup) await tx.update(affiliateSignupProfiles).set({ testArchivedAt: now })
    .where(eq(affiliateSignupProfiles.id, signup.profile.id));
  if (userId) {
    await retireTestLogin(tx, 'affiliate', person.id, replacement, userId);
    await tx.update(affiliateProspects).set({ claimedUserId: null, claimedAt: null, updatedAt: now }).where(eq(affiliateProspects.id, person.id));
  }
  // Bind the new signup to this association so Copy link and the first visit resolve the same invitation.
  if (!await ensureSignupProfile(tx, match.associationId, who.actor)) throw new TestRestartRefused('The affiliate signup could not be restarted.');
  if (userId && signup?.profile.email && signup.profile.email !== person.email) {
    await tx.update(affiliateSignupProfiles).set({
      email: signup.profile.email, emailSupplier: signup.profile.emailSupplier, emailEditedAt: signup.profile.emailEditedAt,
    }).where(eq(affiliateSignupProfiles.associationId, match.associationId));
  }
  const invite = await issueAffiliateLinkForAssociation(tx, tokens, who, { ...match, appBaseUrl });
  if (!invite.ok) throw new TestRestartRefused(invite.message);
  return { prospectId: person.id, name, invitationUrl: invite.url, shared: null };
}

export function restartTestJourney(db: Database, tokens: TokenService, context: InvitationContext, input: {
  prospectId: string; campaignId: string; who: PanelActor; senderName: string; senderEmail: string;
}) {
  return db.transaction(async tx => {
    const { prospectId, campaignId, who } = input;
    const [prospect] = await tx.select().from(founderProspects)
      .where(eq(founderProspects.id, prospectId)).for('update');
    const [source] = await tx.select({ draft: campaignDrafts, campaign: campaigns }).from(campaignDrafts)
      .innerJoin(campaigns, eq(campaigns.id, campaignDrafts.campaignId))
      .where(and(eq(campaignDrafts.prospectId, prospectId), eq(campaigns.id, campaignId), isNull(campaigns.archivedAt)))
      .for('update');
    if (!source || !prospect || prospect.anonymisedAt || source.draft.anonymisedAt) {
      throw new TestRestartRefused('This test run is no longer current. Refresh the founder record to see the active invitation.');
    }
    const { draft, campaign } = source;
    // Serialize against a manual link or email being issued for the previous draft.
    const lock = await tx.execute(sql`select pg_try_advisory_xact_lock(hashtextextended(${'founder-invitation:' + draft.id}, 0)) as acquired`);
    if (lock.rows[0]?.['acquired'] !== true) throw new TestRestartRefused('An invitation is being issued. Try the restart again.');
    const [vetting] = await tx.select().from(campaignVetting).where(eq(campaignVetting.draftId, draft.id));
    const [profile] = await tx.select().from(founderClaimProfiles).where(eq(founderClaimProfiles.draftId, draft.id));
    const now = new Date();
    const reason = 'Admin restarted the local test journey.';
    const [next] = await tx.insert(campaigns).values({
      status: 'invited_draft', replacesCampaignId: campaignId, applicationReviewRequired: campaign.applicationReviewRequired,
    }).returning({ id: campaigns.id });
    const nextId = next!.id;
    await tx.insert(campaignStatusHistory).values({ campaignId: nextId, fromStatus: null, toStatus: 'invited_draft', actor: who.actor });
    await tx.update(campaigns).set({ archivedAt: now, archivedBy: who.actor, archivedReason: reason, replacedByCampaignId: nextId })
      .where(eq(campaigns.id, campaignId));
    const [fresh] = await tx.insert(campaignDrafts).values({
      campaignId: nextId, prospectId, createdBy: who.actor,
      whatWeUnderstood: draft.whatWeUnderstood, whyInvited: draft.whyInvited, expectedSetupTime: draft.expectedSetupTime,
      senderName: draft.senderName || input.senderName, senderEmail: draft.senderEmail || input.senderEmail,
      overrideRecipientName: draft.overrideRecipientName, overrideRecipientEmail: draft.overrideRecipientEmail,
      overrideRecipientPhone: draft.overrideRecipientPhone, overrideProduct: draft.overrideProduct, overrideWebsite: draft.overrideWebsite,
      prefillViewsCount: draft.prefillViewsCount, prefillAffiliateMatches: draft.prefillAffiliateMatches,
      prefillAffiliateType: draft.prefillAffiliateType, prefillAffiliateTypes: draft.prefillAffiliateTypes,
      prefillBrandVoice1: draft.prefillBrandVoice1, prefillBrandVoice2: draft.prefillBrandVoice2,
      prefillAvatarSuggestion: profile?.avatarSuggestion ?? draft.prefillAvatarSuggestion,
    }).returning({ id: campaignDrafts.id });
    const draftId = fresh!.id;
    const problem = vetting?.problemText ?? vetting?.problemPrefilledText ?? null;
    const solution = vetting?.solutionText ?? vetting?.solutionPrefilledText ?? null;
    await tx.insert(campaignVetting).values({
      campaignId: nextId, draftId, updatedBy: who.actor, selectedType: 'pre_build', typeChosenAt: now,
      problemText: problem, problemSupplier: problem ? 'proovd' : null,
      problemPrefilledText: problem, problemPrefilledBy: problem ? who.actor : null, problemPrefilledAt: problem ? now : null,
      solutionText: solution, solutionSupplier: solution ? 'proovd' : null,
      solutionPrefilledText: solution, solutionPrefilledBy: solution ? who.actor : null, solutionPrefilledAt: solution ? now : null,
    });
    const matches = await copyTestCampaignMatches(tx, who, campaignId, nextId);
    const oldAssociations = tx.select({ id: campaignAffiliateAssociations.id }).from(campaignAffiliateAssociations)
      .where(eq(campaignAffiliateAssociations.campaignId, campaignId));
    await tx.update(secureTokens).set({ revokedAt: now, revokedReason: 'admin_revoked' }).where(and(
      eq(secureTokens.scope, 'affiliate_invitation'), inArray(secureTokens.associationId, oldAssociations),
      or(isNull(secureTokens.revokedAt), eq(secureTokens.revokedReason, 'claimed')),
    ));
    const affiliates = [];
    for (const match of matches) affiliates.push(await restartAffiliate(tx, tokens, who, context.appBaseUrl, nextId, match));
    await tx.update(secureTokens).set({ revokedAt: now, revokedReason: 'admin_revoked' }).where(and(
      eq(secureTokens.campaignDraftId, draft.id), inArray(secureTokens.scope, ['founder_draft', 'founder_flow_session']),
      or(isNull(secureTokens.revokedAt), eq(secureTokens.revokedReason, 'claimed')),
    ));
    if (draft.status !== 'claimed') await tx.update(campaignDrafts).set({ status: 'revoked' }).where(eq(campaignDrafts.id, draft.id));
    const priorLogin = prospect.claimedUserId ?? profile?.claimedUserId;
    if (priorLogin) await retireTestLogin(tx, 'founder', prospectId, campaignId, priorLogin);
    await tx.update(founderProspects).set({
      claimedAt: null, claimedUserId: null, lastActiveAt: null,
      preferredName: profile?.preferredName ?? prospect.preferredName,
      legalName: profile?.legalName ?? prospect.legalName,
      email: profile?.email ?? prospect.email,
      businessName: profile?.businessName ?? prospect.businessName,
      username: profile?.username ?? prospect.username,
    }).where(eq(founderProspects.id, prospectId));
    const link = await createManualInvitationLink({ db: tx, tokens }, { draftId, actor: who.actor, context });
    if (!link.ok) throw new TestRestartRefused(link.message);
    await insertAuditEvent(tx, who, { targetType: 'campaign', targetId: nextId, action: 'founder.test_journey_restarted',
      internalReason: reason, priorValue: { campaignId }, newValue: { campaignId: nextId, draftId } });
    return { campaignId: nextId, draftId, invitationUrl: link.invitationUrl, affiliates };
  });
}
