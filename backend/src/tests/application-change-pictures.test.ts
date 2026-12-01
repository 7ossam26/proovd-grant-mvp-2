/**
 * Admin's Request change on a Founder's application, with pictures (2026-12-01).
 *
 * The owner: "the request change button should send an email the email should include the change the admin requested
 * alsoo the admin can paste or upload pics to attach to that email and send when he clicks the request change
 * button", and "make sure every single request change ... is working". So: each request is its own email, with what
 * Admin wrote and the pictures attached, and a second field asked about in the same round is not refused and reaches
 * the Founder too.
 */

import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedAdminReauthWindow } from '../settings/service.js';
import { createMemoryStorage } from '../storage/object-storage.js';
import { startHarness, type Harness } from './app-harness.js';
import { cookiesOf, createAdmin, type AdminSession } from './admin-session.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.from([0x20, 0, 0, 0]), Buffer.from('WEBPVP8 '), Buffer.alloc(32, 1)]);

let h: Harness;
let admin: AdminSession;

beforeAll(async () => {
  h = await startHarness({ objectStorage: createMemoryStorage('application-change-pictures') }, 'application-change-pictures');
  admin = await createAdmin(h, 'application-change-pictures');
  await seedAdminReauthWindow(h.db, 3600);
}, 180_000);

afterAll(async () => {
  await h?.stop();
});

/** A Founder who has submitted their application, through the invitation they were sent. */
async function submittedApplication() {
  const before = h.sentEmails.messages.length;
  const email = `pictures-founder-${randomUUID()}@example.com`;
  const created = await request(h.app)
    .post('/api/admin/founders/create-and-invite')
    .set('cookie', admin.cookie)
    .send({
      requestKey: randomUUID(),
      legalName: 'Dana Okafor',
      email,
      businessName: 'Clipline',
      location: 'WA',
      invitationSource: 'introduced by a mutual contact',
      internalOwner: 'Ada Admin',
      whatWeUnderstood: 'Clipline turns long streams into short clips.',
      whyInvited: 'Streamers already share its clips.',
      expectedSetupTime: 'About two hours.',
      campaignType: 'pre_build',
    })
    .expect(201);
  const raw = /http:\/\/localhost:3000\/draft\/([A-Za-z0-9_-]+)/.exec(h.sentEmails.messages[before]!.text)![1]!;
  await request(h.app).get(`/api/draft/${raw}`).expect(200);
  await request(h.app)
    .patch(`/api/draft/${raw}/vetting`)
    .send({
      selectedType: 'pre_build',
      problem: 'Streamers spend hours scrubbing old VODs.',
      solution: 'Clipline finds the best moments and cuts clips.',
      competition: 'Editing by hand.',
    })
    .expect(200);
  const submitted = await request(h.app).post(`/api/draft/${raw}/vetting/submit`).send({}).expect(201);
  const campaignId = created.body.campaignId as string;
  const founderCookie = cookiesOf(submitted);
  await request(h.app).patch(`/api/founder/campaigns/${campaignId}/details`).set('cookie', founderCookie).send({ dateOfBirth: '1990-01-31' }).expect(200);
  await request(h.app).post(`/api/founder/campaigns/${campaignId}/application-review/submit`).set('cookie', founderCookie).send({}).expect(200);
  return { campaignId, email };
}

const ask = (campaignId: string, body: Record<string, unknown>) =>
  request(h.app).post(`/api/admin/campaigns/${campaignId}/application-review/change-request`).set('cookie', admin.cookie).send(body);

describe('Request change on an application, with pictures', () => {
  it('emails the change Admin wrote with the pictures attached, and keeps them on the request', async () => {
    const founder = await submittedApplication();
    const before = h.sentEmails.messages.length;
    const reason = 'Your phone number is missing a digit, as the screenshot shows.';
    const response = await ask(founder.campaignId, {
      fieldKey: 'account.phone',
      reason,
      pictures: [
        { filename: 'phone field.png', contentType: 'image/png', data: PNG.toString('base64') },
        { filename: 'where.webp', contentType: 'image/webp', data: WEBP.toString('base64') },
      ],
    }).expect(201);

    const told = h.sentEmails.messages.slice(before).filter((message) => message.to === founder.email);
    expect(told).toHaveLength(1);
    expect(told[0]!.text).toContain(reason);
    expect(told[0]!.text).toContain('Phone');
    expect(told[0]!.text).toContain('2 pictures are attached to this email.');
    expect(told[0]!.attachments?.map((file) => file.filename)).toEqual(['phone field.png', 'where.webp']);
    expect(Buffer.compare(told[0]!.attachments![0]!.content, PNG)).toBe(0);

    const made = response.body.review.changeRequests.find((item: { id: string }) => item.id === response.body.requestId);
    expect(made.pictureCount).toBe(2);
    const stored = await h.pool.query('SELECT attachments FROM campaign_application_change_requests WHERE id=$1', [response.body.requestId]);
    expect(stored.rows[0].attachments.map((item: { filename: string }) => item.filename)).toEqual(['phone field.png', 'where.webp']);
  });

  it('takes a second field in the same round, and emails that one too', async () => {
    const founder = await submittedApplication();
    const before = h.sentEmails.messages.length;
    await ask(founder.campaignId, { fieldKey: 'account.phone', reason: 'Enter the full 10-digit number.' }).expect(201);
    const second = await ask(founder.campaignId, { fieldKey: 'answers.problem', reason: 'Say who has this problem and how often.' }).expect(201);
    expect(second.body.review.changeRequests).toHaveLength(2);
    // The same field twice in one round is still one request.
    await ask(founder.campaignId, { fieldKey: 'account.phone', reason: 'Again.' }).expect(422);

    const told = h.sentEmails.messages.slice(before).filter((message) => message.to === founder.email);
    expect(told).toHaveLength(2);
    expect(told[0]!.text).toContain('Enter the full 10-digit number.');
    expect(told[1]!.text).toContain('Say who has this problem and how often.');
    expect(told[1]!.attachments).toBeUndefined();
  });

  it('refuses what is not a picture before anything is saved or sent', async () => {
    const founder = await submittedApplication();
    const before = h.sentEmails.messages.length;
    const refused = await ask(founder.campaignId, {
      fieldKey: 'account.phone',
      reason: 'See the picture.',
      pictures: [{ filename: 'x.png', contentType: 'image/png', data: Buffer.from('<svg/>').toString('base64') }],
    }).expect(422);
    expect(refused.body.error).toBe('invalid_pictures');
    expect(h.sentEmails.messages.length).toBe(before);
    const saved = await h.pool.query('SELECT id FROM campaign_application_change_requests WHERE campaign_id=$1', [founder.campaignId]);
    expect(saved.rowCount).toBe(0);
  });
});
