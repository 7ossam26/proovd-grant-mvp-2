/* Keep the supplied reference's browser-local edits separate for each campaign. */
(() => {
  'use strict';
  const campaign = new URLSearchParams(location.search).get('campaign') || 'reference';
  window.ProovdCampaignScope = Object.freeze({
    key: area => `proovd:campaign-reference:${encodeURIComponent(campaign)}:${area}`,
  });
})();
