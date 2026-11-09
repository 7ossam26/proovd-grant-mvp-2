/* A dark course preview with full-width artwork and a readable curriculum.
   Original artwork and existing instructor are preserved.
   The finance title and three sample lessons are design placeholders,
   explicitly labeled as sample curriculum. The lesson icons are static. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.ClipzyMediaVariants ||= {};
  window.ClipzyMediaVariants.course = [{
    id:'course-udemy',
    name:'Course lesson preview',
    note:'Full-width artwork, title and instructor above three sample lessons in a dark video-sized frame.',
    render:d => `<article class="mv-card mv-course cc-udemy"><div class="cc-top"><img class="cc-thumbnail" src="${esc(d.media)}" alt="${esc(d.alt)}" width="480" height="270"><div class="cc-information"><h2 class="cc-title">${esc(d.heading)}</h2><p class="cc-instructor">${esc(d.who)}</p></div></div><div class="cc-lessons"><p class="cc-curriculum-label">Sample curriculum  Preview only</p><ol class="cc-lesson-list" role="list" aria-label="Sample curriculum for design preview"><li class="cc-lesson-row"><span class="cc-lesson-index" aria-hidden="true">01</span><p class="cc-lesson-name">Getting started</p><svg class="cc-lesson-play" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 8.5v7l5-3.5z" fill="currentColor"/></svg></li><li class="cc-lesson-row"><span class="cc-lesson-index" aria-hidden="true">02</span><p class="cc-lesson-name">Building a budget</p><svg class="cc-lesson-play" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 8.5v7l5-3.5z" fill="currentColor"/></svg></li><li class="cc-lesson-row"><span class="cc-lesson-index" aria-hidden="true">03</span><p class="cc-lesson-name">Saving and investing</p><svg class="cc-lesson-play" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9.25" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10 8.5v7l5-3.5z" fill="currentColor"/></svg></li></ol></div></article>`
  }];
})();
