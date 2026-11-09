/* Local contrast tokens only. Layout is static and the theme remains the source of truth. */
(() => {
  'use strict';
  const blend = (source, anchor, strength) => source.map((n, i) => Math.round(n * strength + anchor[i] * (1 - strength)));
  const hex = channels => '#' + channels.map(n => n.toString(16).padStart(2, '0')).join('');
  const luminance = color => color.reduce((sum, channel, i) => {
    const n = channel / 255;
    return sum + (n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4) * [.2126,.7152,.0722][i];
  }, 0);
  const contrast = (a,b) => (Math.max(luminance(a),luminance(b)) + .05) / (Math.min(luminance(a),luminance(b)) + .05);
  class ClipzyBenefitsBento {
    constructor(root) {
      if (!root) return;
      this.root = root;
      this.refresh = () => {
        const documentRoot = document.documentElement;
        const selected = getComputedStyle(documentRoot).getPropertyValue('--brand-solid').trim();
        const dark = documentRoot.dataset.brandMode === 'dark';
        const signature = selected + dark;
        if (signature === this.signature || !/^#[0-9a-f]{6}$/i.test(selected)) return;
        this.signature = signature;
        const source = selected.slice(1).match(/../g).map(n => parseInt(n,16));
        const white = [255,255,255], black = [0,0,0];
        const foregrounds = [blend(source,black,.09),blend(source,white,.015)];
        const strengths = dark ? [.62,.76,.90] : [.06,.11,.18];
        ['keepers','yours','finish'].forEach((name,i) => {
          // Mixing only with white keeps the selected RGB hue, without gray overlays.
          const background = blend(source,white,strengths[i]);
          let ink = foregrounds.reduce((a,b) => contrast(a,background) >= contrast(b,background) ? a : b);
          if (contrast(ink,background) < 4.6) ink = contrast(black,background) >= contrast(white,background) ? black : white;
          let body = ink;
          for (let amount = .18; amount >= 0; amount -= .01) {
            const candidate = blend(background,ink,amount);
            if (contrast(candidate,background) >= 4.6) { body = candidate; break; }
          }
          root.style.setProperty(`--workflow-${name}-bg`,`color-mix(in srgb,var(--brand-solid) ${strengths[i] * 100}%,white)`);
          root.style.setProperty(`--workflow-${name}-ink`,hex(ink));
          root.style.setProperty(`--workflow-${name}-body`,hex(body));
        });
      };
      this.observer = new MutationObserver(() => {
        if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.refresh(); });
      });
      this.observer.observe(document.documentElement,{attributes:true,attributeFilter:['style','data-brand-mode']});
      this.refresh();
      this.motion = window.ClipzyWorkflowMotion ? new window.ClipzyWorkflowMotion(root) : null;
    }
    destroy() {
      this.motion?.destroy();
      this.observer.disconnect();
      cancelAnimationFrame(this.frame);
    }
  }
  window.ClipzyBenefitsBento = ClipzyBenefitsBento;
})();
