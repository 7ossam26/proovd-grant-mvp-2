import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { expect, it } from 'vitest';
import { startHarness } from './app-harness.js';
import { createAdmin } from './admin-session.js';
import { seedAdminReauthWindow } from '../settings/service.js';

it('simulates an invitation without calling the configured mail transport and disables both code routes', async () => {
  const h = await startHarness({ localEmailTesting: true }, 'local-email-testing');
  try {
    const admin = await createAdmin(h, 'local-email-testing');
    await seedAdminReauthWindow(h.db, 3600);
    await request(h.app).post('/api/admin/founders/create-and-invite').set('cookie', admin.cookie).send({
      requestKey: randomUUID(), legalName: 'Test Founder', email: 'founder@example.invalid',
      businessName: 'Example', location: 'WA', internalOwner: 'Test Admin', invitationSource: 'Test',
      whatWeUnderstood: 'An example project.', whyInvited: 'Local test.', expectedSetupTime: 'Three minutes.',
      campaignType: 'pre_build',
    }).expect(response => expect(response.status, response.body.title ?? response.body.error).toBe(201));
    expect(h.sentEmails.messages).toHaveLength(0);
    for (const path of ['email-code', 'email-code/verify']) {
      await request(h.app).post('/api/draft/example/' + path).send({}).expect(404);
    }
  } finally {
    await h.stop();
  }
}, 180_000);
