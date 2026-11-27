import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';
import { startHarness } from './app-harness.js';
import { cookiesOf, createAdmin, signInPlain, TEST_PASSWORD } from './admin-session.js';
import { founderFlowSessionCookieName } from '../auth/founder-flow-session.js';
import { seedAdminReauthWindow } from '../settings/service.js';

it('restarts a claimed local founder twice with the same invitation details and a fresh account journey', async () => {
  const h = await startHarness({ localEmailTesting: true, invitationLinksReusable: true }, 'founder-replay');
  try {
    const admin = await createAdmin(h);
    await seedAdminReauthWindow(h.db, 3600);
    const api = request(h.app);
    const created = await api.post('/api/admin/founders/create-and-invite').set('cookie', admin.cookie).send({
      requestKey: randomUUID(), legalName: 'Replay Founder', email: 'replay@example.invalid',
      businessName: 'Replay Studio', location: 'WA', internalOwner: 'Admin', invitationSource: 'Test',
      whatWeUnderstood: 'A video studio.', whyInvited: 'A local test.', expectedSetupTime: 'Three minutes.', campaignType: 'pre_build',
    }).expect(201);
    const { prospectId, campaignId, draftId } = created.body;
    const path = '/api/admin/founders/' + prospectId;
    const workspace = () => api.get(path).set('cookie', admin.cookie).expect(200);
    const restart = (id: string) => api.post(path + '/restart-test-journey').set('cookie', admin.cookie).send({ campaignId: id });
    const draftPath = (url: string) => '/api' + new URL(url).pathname;
    const submit = async (draft: string) => {
      await api.post(draft + '/password').send({ password: 'local-test-password' }).expect(200);
      await api.patch(draft + '/vetting').send({ competition: 'Editing videos manually.' }).expect(200);
      return api.post(draft + '/vetting/submit').send({}).expect(201);
    };
    await api.put('/api/admin/founders/' + draftId + '/vetting-prefill').set('cookie', admin.cookie)
      .send({ problem: 'Editing takes hours.', solution: 'Make short clips automatically.' }).expect(200);
    await api.put('/api/admin/founders/' + draftId + '/prefills').set('cookie', admin.cookie)
      .send({ username: 'replay', viewsCount: 1250, brandVoice1: 'Clear', brandVoice2: 'Warm' }).expect(200);
    const affiliate = await api.post('/api/admin/creators').set('cookie', admin.cookie)
      .send({ legalName: 'Replay Club', platform: 'youtube', publicHandle: '@replayclub',
        email: 'replay-club@example.invalid', audienceSize: '400 subscribers', audienceNiche: 'Video editors',
        bio: 'Testing video production tools.' }).expect(201);
    const initialMatch = await api.post('/api/admin/campaigns/' + campaignId + '/matches').set('cookie', admin.cookie)
      .send({ prospectId: affiliate.body.prospectId, percent: 35 }).expect(201);
    const affiliatePath = (url: string) => new URL(url).pathname.replace('/creator-invitation/', '/api/affiliate-invitation/');
    const copyAffiliateLink = () => api.post('/api/admin/creators/' + affiliate.body.prospectId + '/invitation-link')
      .set('cookie', admin.cookie).send({ reuse: true }).expect(201);
    const firstAffiliate = affiliatePath((await copyAffiliateLink()).body.url);
    await api.get(firstAffiliate).expect(200);
    const signUpAffiliate = async (path: string) => {
      const account = await api.post(path + '/account').send({ password: TEST_PASSWORD }).expect(201);
      expect(account.body.email).toBe('replay-club@example.invalid');
      return signInPlain(h, account.body.email);
    };
    const affiliateSession = await signUpAffiliate(firstAffiliate);
    await api.get(firstAffiliate + '/claimed-account').set('cookie', affiliateSession).expect(200);
    await api.post('/api/creator/matches/' + initialMatch.body.matches[0].associationId + '/decision').set('cookie', affiliateSession)
      .send({ decision: 'pass' }).expect(200);
    const first = (await workspace()).body;
    expect(first.testJourneyRestart).toBe(true);
    const oldPath = draftPath(first.overview.invitation.linkUrl);
    const original = (await api.get(oldPath).expect(200)).body;
    const previousLogin = cookiesOf(await submit(oldPath));
    const priorSession = await h.tokens.issueFounderFlowSession(draftId);
    const flowCookie = founderFlowSessionCookieName(draftId) + '=' + priorSession.raw;
    await api.get(oldPath).set('cookie', flowCookie).expect(200);
    await api.get('/api/account/me').set('cookie', previousLogin).expect(200);

    await api.post(path + '/restart-test-journey').send({ campaignId }).expect(401);
    const restarted = await restart(campaignId).expect(201);
    const nextPath = draftPath(restarted.body.invitationUrl);
    expect(restarted.body.affiliates).toEqual([expect.objectContaining({ prospectId: affiliate.body.prospectId, shared: null })]);
    const invite = restarted.body.affiliates[0].invitationUrl;
    expect((await copyAffiliateLink()).body.url).toBe(invite);
    const nextAffiliate = affiliatePath(invite);
    expect(nextAffiliate).not.toBe(firstAffiliate);
    await api.get(firstAffiliate).expect(401);
    await api.get('/api/account/me').set('cookie', affiliateSession).expect(401);
    const freshProfile = (await api.get(nextAffiliate).expect(200)).body.profile;
    expect(freshProfile.claimedAt).toBeNull();
    expect(freshProfile.fields.publicHandle.value).toBe('@replayclub');
    const newAffiliateSession = await signUpAffiliate(nextAffiliate);
    await api.get(firstAffiliate + '/claimed-account').set('cookie', newAffiliateSession).expect(401);
    await api.get('/api/creator/matches').set('cookie', newAffiliateSession).expect(200);
    expect(nextPath).not.toBe(oldPath);
    await api.get(oldPath).expect(401);
    await api.get(oldPath).set('cookie', flowCookie).expect(401);
    await api.get('/api/account/me').set('cookie', previousLogin).expect(401);
    await restart(campaignId).expect(422);
    const refreshed = (await workspace()).body;
    expect(refreshed.campaigns.current.rawStatus).toBe('invited_draft');
    expect(refreshed.campaigns.previous).toHaveLength(1);
    expect(refreshed.overview.invitation.linkUrl).toBe(restarted.body.invitationUrl);
    const landing = (await api.get(nextPath).expect(200)).body;
    expect(landing).toMatchObject({ recipientName: original.recipientName, recipientEmail: original.recipientEmail,
      productName: 'Replay Studio', viewsCount: 1250 });
    const details = (await api.get(nextPath + '/claim').expect(200)).body;
    expect(details.passwordPrepared).toBe(false);
    const panel = await api.get('/api/admin/founder-panel/' + prospectId).set('cookie', admin.cookie).expect(200);
    expect(panel.body.identity.username).toBe('replay');
    expect(panel.body.invitePrefills).toMatchObject({ viewsCount: 1250, brandVoice1: 'Clear', brandVoice2: 'Warm' });
    const matches = await api.get('/api/admin/campaigns/' + restarted.body.campaignId + '/matches').set('cookie', admin.cookie).expect(200);
    expect(matches.body.matches).toEqual([expect.objectContaining({ prospectId: affiliate.body.prospectId, percent: 35, state: 'waiting' })]);
    const roster = await api.get('/api/admin/creators/' + affiliate.body.prospectId + '/matches').set('cookie', admin.cookie).expect(200);
    expect(roster.body.campaigns.map((row: { campaignId: string }) => row.campaignId)).toEqual([restarted.body.campaignId]);
    const nextLogin = cookiesOf(await submit(nextPath));
    await api.get(oldPath).set('cookie', nextLogin).expect(401);
    const again = await restart(restarted.body.campaignId).expect(201);
    await api.get(nextAffiliate).expect(401);
    const thirdAffiliate = affiliatePath(again.body.affiliates[0].invitationUrl);
    await api.get(thirdAffiliate).expect(200);
    await api.patch(thirdAffiliate).send({ nicheDescription: 'Halfway through signup' }).expect(200);
    const partial = await restart(again.body.campaignId).expect(201);
    const sharedInvite = affiliatePath(partial.body.affiliates[0].invitationUrl);
    await api.get(thirdAffiliate).expect(401);
    expect((await api.get(sharedInvite).expect(200)).body.profile.fields.nicheDescription.value).toBeNull();
    const sharedSession = await signUpAffiliate(sharedInvite);
    const secondFounder = await api.post('/api/admin/founders/create-and-invite').set('cookie', admin.cookie).send({
      requestKey: randomUUID(), legalName: 'Another Founder', email: 'another@example.invalid',
      businessName: 'Other Studio', location: 'WA', internalOwner: 'Admin', invitationSource: 'Test',
      whatWeUnderstood: 'Another studio.', whyInvited: 'A second local test.', expectedSetupTime: 'Three minutes.', campaignType: 'pre_build',
    }).expect(201);
    const otherCampaign = secondFounder.body.campaignId;
    const otherMatch = await api.post('/api/admin/campaigns/' + otherCampaign + '/matches').set('cookie', admin.cookie)
      .send({ prospectId: affiliate.body.prospectId, percent: 25 }).expect(201);
    await api.post('/api/creator/matches/' + otherMatch.body.matches[0].associationId + '/decision')
      .set('cookie', sharedSession).send({ decision: 'accept' }).expect(200);
    const shared = await restart(partial.body.campaignId).expect(201);
    expect(shared.body.affiliates).toMatchObject([{ shared: 'account', invitationUrl: null }]);
    await api.get(sharedInvite).expect(401);
    await api.get(sharedInvite + '/claimed-account').set('cookie', sharedSession).expect(401);
    const sharedPitches = (await api.get('/api/creator/matches').set('cookie', sharedSession).expect(200)).body.pitches;
    expect(sharedPitches).toHaveLength(2);
    expect(sharedPitches).toEqual(expect.arrayContaining([
      expect.objectContaining({ campaignId: otherCampaign, decision: 'accept', commission: 25 }),
      expect.objectContaining({ campaignId: shared.body.campaignId, decision: null, commission: 35, posts: [], link: null }),
    ]));
    await api.get(draftPath(again.body.invitationUrl)).expect(401);
    await api.get(draftPath(shared.body.invitationUrl)).expect(200);
    expect((await api.get(nextPath)).status).not.toBe(200);
    expect(h.sentEmails.messages).toHaveLength(0);
  } finally {
    await h.stop();
  }
}, 180_000);

it('only exposes the restart in local testing', async () => {
  const h = await startHarness({}, 'founder-replay-disabled');
  try {
    const admin = await createAdmin(h);
    await request(h.app).post('/api/admin/founders/' + randomUUID() + '/restart-test-journey')
      .set('cookie', admin.cookie).send({ campaignId: randomUUID() }).expect(404);
  } finally {
    await h.stop();
  }
}, 180_000);
