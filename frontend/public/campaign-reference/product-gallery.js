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
