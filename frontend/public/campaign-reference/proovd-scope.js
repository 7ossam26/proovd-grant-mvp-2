/* Keep the supplied reference's browser-local edits separate for each campaign. */
(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  const campaign = params.get('campaign') || 'reference';
  // Admin's page editor (host=admin, 2026-11-16) saves to the campaign, not to this browser, and must never read
  // or write the Founder's browser-local edits — even on a machine both of them use.
  const host = params.get('host') === 'admin' ? ':admin' : '';
  window.ProovdCampaignScope = Object.freeze({
    key: area => `proovd:campaign-reference:${encodeURIComponent(campaign)}${host}:${area}`,
  });
})();
