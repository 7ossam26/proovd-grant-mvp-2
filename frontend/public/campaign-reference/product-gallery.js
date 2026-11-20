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
    // The story's frame also stands narrow or wide by its video's shape (story-video.css).
    if (frame.matches('.story-video')) frame.dataset.naturalShape = height > width ? 'tall' : 'wide';
  }
  const heard = event => { const el = event.target; if (el && (el.tagName === 'IMG' || el.tagName === 'VIDEO')) keepShape(el); };
  document.addEventListener('load', heard, true);
  document.addEventListener('loadedmetadata', heard, true);
})();
