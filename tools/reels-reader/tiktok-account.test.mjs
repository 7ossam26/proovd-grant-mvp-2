import assert from 'node:assert/strict';
import test from 'node:test';
import { combineTikTokAccount } from './tiktok-account.mjs';

const handle = 'test.creator';
const id = n => String(7400000000000000000n + BigInt(n));
function snapshot(from, to, totalPosts = 5000) {
  const rows = Array.from({ length: to - from + 1 }, (_, index) => {
    const n = from + index;
    return { id: id(n), url: 'https://www.tiktok.com/@' + handle + '/video/' + id(n), views: n };
  });
  const counts = Object.fromEntries(rows.map(post => [post.id, post.views]));
  return { platform: 'tiktok', handle, accountId: '1234', totalPosts, posts: rows.slice(-30).reverse(), postViews: counts, exactPostViews: counts };
}

test('retains the channel picker when the local reader sees only a preview of a 5,000-post account', () => {
  const channel = snapshot(4966, 5000);
  const grid = { ...snapshot(1, 10), verificationRequired: true };
  const combined = combineTikTokAccount(channel, grid, true);
  assert.deepEqual(combined.posts.map(post => post.id), channel.posts.map(post => post.id));
  assert.equal(Object.keys(combined.postViews).length, 45);
  assert.equal(combined.lifetimeViews, undefined);
});

test('counts 5,000 posts locally with a 30-post picker once the complete inventory is available', () => {
  const channel = snapshot(4966, 5000);
  const full = snapshot(1, 5000);
  assert.equal(combineTikTokAccount(channel, full).lifetimeViews, undefined);
  const complete = combineTikTokAccount(channel, full, true);
  assert.equal(complete.lifetimeViews, 12_502_500);
  assert.equal(complete.posts.length, 30);
  const missing = { ...full.postViews };
  delete missing[id(5000)];
  assert.equal(combineTikTokAccount(channel, { ...full, postViews: missing }, true).lifetimeViews, undefined);
});

test('does not merge reassigned handles or display earlier public results for a private account', () => {
  const channel = snapshot(4966, 5000);
  const other = { ...snapshot(1, 3, 3), accountId: '5678' };
  assert.deepEqual(combineTikTokAccount(channel, other, true).exactPostViews, other.exactPostViews);
  const restricted = { platform: 'tiktok', handle, profileRestricted: true, posts: [] };
  assert.deepEqual(combineTikTokAccount(channel, restricted, true), restricted);
});
