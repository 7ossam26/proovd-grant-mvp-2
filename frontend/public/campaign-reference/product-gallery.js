/* Static gallery: no scroll listeners, pinning, clipping transitions or hidden slides. */
(() => {
  'use strict';
  class ClipzyProductGallery {
    constructor(root) {
      if (!root || !['#product','#product-heading'].includes(location.hash) || scrollY !== 0) return;
      const anchor = location.hash;
      document.fonts.ready.then(() => {
        if (this.destroyed) return;
        this.frame = requestAnimationFrame(() => {
          if (scrollY !== 0 || location.hash !== anchor) return;
          const nav = document.querySelector('#campaign-page > header');
          const fixed = nav && ['fixed','sticky'].includes(getComputedStyle(nav).position);
          const offset = fixed ? Math.max(0,nav.getBoundingClientRect().bottom) : 0;
          scrollTo({top:scrollY + root.getBoundingClientRect().top - offset,behavior:'instant'});
        });
      });
    }
    destroy() {
      this.destroyed = true;
      cancelAnimationFrame(this.frame);
    }
  }
  window.ClipzyProductGallery = ClipzyProductGallery;
})();

/* A Founder's product shots keep their own shape (2026-11-20): the product cards, "Keep the moment"'s shot and the
   story's video. The page sizes each from the width and height recorded for the upload (--shot-w / --shot-h on its
   frame, Main.dc.html). That record can be missing (it always is for a video), or wrong (a phone photo that carries
   its own rotation is recorded on its side), and a picture replaced in the editor has another shape altogether. So
   once a picture or video has loaded, its real size is written on its frame as --natural-w / --natural-h, which the
   styles put first. Load events do not bubble, so they are caught on the way down; the page itself never sets these
   two, so nothing it redraws takes them away. */
(() => {
  'use strict';
  const FRAMES = '#product .product-bento-founder, #workflow .workflow-shot, #story .story-video';
  function keepShape(el) {
    const video = el.tagName === 'VIDEO';
    const width = video ? el.videoWidth : el.naturalWidth, height = video ? el.videoHeight : el.naturalHeight;
    const frame = width > 0 && height > 0 && el.closest ? el.closest(FRAMES) : null;
    if (!frame) return;
    frame.style.setProperty('--natural-w', width);
    frame.style.setProperty('--natural-h', height);
    // A product card's picture runs its card's width unless it is taller than it is wide (product-gallery.css).
    if (frame.matches('.product-bento-founder')) frame.dataset.shape = height > width ? 'tall' : 'wide';
    // The story's frame also stands narrow or wide by its video's shape (story-video.css).
    if (frame.matches('.story-video')) frame.dataset.naturalShape = height > width ? 'tall' : 'wide';
  }
  const heard = event => { const el = event.target; if (el && (el.tagName === 'IMG' || el.tagName === 'VIDEO')) keepShape(el); };
  document.addEventListener('load', heard, true);
  document.addEventListener('loadedmetadata', heard, true);
})();

/* The product cards stand midway between the hero above them and the first words of the section below (2026-11-20,
   product-gallery.css). That section centres its words in a window's height, so how far down they start changes with
   the window and with what the section holds: it is measured here, from where things are laid out (never from where
   an entrance has moved them for the moment), and given to the cards as the room above them. */
(() => {
  'use strict';
  const LEAST = 48, MOST = 280;
  const laidTop = el => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
  let queued = 0;
  function centre() {
    queued = 0;
    const product = document.getElementById('product');
    const inner = product && product.querySelector('.product-bento-inner');
    if (!inner) return;
    const next = product.nextElementSibling;
    const first = next && next.querySelector('h1, h2, h3, p, figure, img');
    const room = first ? laidTop(first) - laidTop(next) : 0;
    if (!first || !(room > 0)) {
      inner.style.removeProperty('--product-lead');
      inner.style.removeProperty('--product-trail');
      return;
    }
    const lead = Math.round(Math.min(MOST, Math.max(LEAST, room))) + 'px';
    if (inner.style.getPropertyValue('--product-lead') !== lead) inner.style.setProperty('--product-lead', lead);
    if (inner.style.getPropertyValue('--product-trail') !== '0px') inner.style.setProperty('--product-trail', '0px');
  }
  const ask = () => { if (!queued) queued = requestAnimationFrame(centre); };
  addEventListener('resize', ask, { passive: true });
  addEventListener('load', ask);
  document.fonts && document.fonts.ready.then(ask);
  // The page is drawn again whenever its content arrives or changes: the cards and their neighbours are new elements.
  const watch = () => {
    const page = document.getElementById('campaign-page') || document.body;
    new MutationObserver(ask).observe(page, { childList: true, subtree: true });
    ask();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
