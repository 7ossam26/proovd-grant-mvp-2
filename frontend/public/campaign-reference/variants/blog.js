/* One clean newspaper-style blog clipping.
   Publication and headline are retained from the supplied campaign.
   Author/date/excerpt are sample copy; no verified article URL is supplied. */
(() => {
  'use strict';
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.ClipzyMediaVariants ||= {};
  window.ClipzyMediaVariants.blog=[{
    id:'blog-newspaper',
    name:'Newspaper clipping',
    note:'One white-and-black article clipping. The byline, excerpt, and source are clearly marked as preview content.',
    render:d=>`<article class="mv-card mv-blog bc-newspaper"><header class="bc-masthead"><p class="bc-brand">${esc(d.who)}</p></header><p class="bc-meta"><span class="bc-byline-value">${esc(d.meta)}</span> <span class="bc-sample">(sample)</span></p><h2 class="bc-title">${esc(d.heading)}</h2><p class="bc-excerpt">${esc(d.body)}</p><footer class="bc-source"><p class="bc-source-note">Preview article  Source URL pending</p><a class="bc-source-link" role="link" aria-disabled="true" title="No verified source URL supplied">Read original article</a></footer></article>`
  }];
})();
