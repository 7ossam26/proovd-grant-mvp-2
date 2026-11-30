import express from 'express';
import request from 'supertest';
import { afterEach, expect, it, vi } from 'vitest';
import type { Auth } from '../auth/auth.js';
import type { Database } from '../db/client.js';
import type { Notifier, SendRequest } from '../notifications/send.js';
import { createFounderHomeRouter } from '../routes/founder-home.js';
import * as workspace from '../workspace/service.js';

const id = 'ab7ce733-4bcc-4000-9058-ce3d7d49eaca';
const email = 'founder@example.com';

function setup(localEmailTesting = false) {
  const getSession = vi.fn().mockResolvedValue({ user: { id: 'owner', email, role: 'founder', name: 'Founder' }, session: {} });
  const find = vi.spyOn(workspace, 'findFounderCampaign').mockResolvedValue({ campaignId: id, status: 'live', listingPaidAt: null });
  const send = vi.fn<Notifier['send']>().mockResolvedValue({ status: 'sent', deliveryId: '1', notificationId: '2' });
  const findDelivery = vi.fn<Notifier['findDelivery']>().mockResolvedValue(null);
  const app = express().use(createFounderHomeRouter({
    db: {} as Database, auth: { api: { getSession } } as unknown as Auth,
    audit: vi.fn(), notifier: { send, findDelivery }, localEmailTesting,
    notificationContext: { appBaseUrl: 'https://app.example.com', supportEmail: 'help@example.com', fromAddress: 'team@example.com' },
  }));
  return { send, find, getSession, post: (campaign = id) => request(app).post('/api/founder/campaigns/' + campaign + '/desktop-link') };
}

afterEach(() => vi.restoreAllMocks());

it.each([['demo', '/practice'], ['dashboard', '']])('sends the requested %s to the signed-in founder', async (destination, suffix) => {
  const { post, send, find } = setup();
  const path = '/campaigns/' + id + '/home' + suffix;
  await post().send({ destination, email: 'other@example.com', url: 'https://other.example' }).expect(200, { status: 'sent', email, path });
  expect(find).toHaveBeenCalledWith(expect.anything(), { campaignId: id, founderUserId: 'owner' });
  const message: SendRequest = send.mock.calls[0]![0];
  expect(message.to).toBe(email);
  expect(message.text).toContain('https://app.example.com' + path);
  expect(message.html).toContain('https://app.example.com' + path);
  expect(message.html).not.toContain('other.example');
});

it('requires a founder session and an owned campaign', async () => {
  const { post, send, getSession, find } = setup();
  getSession.mockResolvedValueOnce(null);
  await post().send({ destination: 'demo' }).expect(401);
  find.mockResolvedValueOnce(null);
  await post().send({ destination: 'demo' }).expect(404);
  await post().send({ destination: 'https://other.example' }).expect(400);
  expect(send).not.toHaveBeenCalled();
});

it('labels test email and handles unconfirmed deliveries without reporting success', async () => {
  const { post, send } = setup(true);
  await post('reference').send({ destination: 'demo' }).expect(200, { status: 'simulated', email, path: '/campaigns/reference/home/practice' });
  send.mockResolvedValueOnce({ status: 'failed', reason: 'unavailable' });
  await post().send({ destination: 'demo' }).expect(503);
  send.mockResolvedValueOnce({ status: 'duplicate' });
  await post().send({ destination: 'demo' }).expect(503);
});
