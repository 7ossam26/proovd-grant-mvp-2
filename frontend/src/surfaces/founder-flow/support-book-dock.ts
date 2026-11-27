/** Keep the fixed bookshelf attached to a heading that can move independently of its size. */
export function observeSupportBookDock(shelf: HTMLElement, dock: HTMLElement, refresh: () => void) {
  const page = shelf.closest('.ff');
  const clear = () => {
    delete shelf.dataset.guideDocked;
    delete shelf.dataset.guideDockReady;
    for (const property of ['left','top','right','bottom','--guide-cover-height','--guide-cover-top']) shelf.style.removeProperty(property);
  };
  const place = () => {
    if (!window.matchMedia('(max-width:600px)').matches) { clear(); return; }
    shelf.dataset.guideDocked = 'true';
    const rect = dock.getBoundingClientRect();
    // Editing removes the dock from layout. Keep the last valid coordinates
    // and don't reveal the books until a visible dock has been measured again.
    if (page?.getAttribute('data-input-active') === 'true' || rect.width < 1 || rect.height < 1) {
      shelf.dataset.guideDockReady = 'false';
      return;
    }
    const left = `${rect.right - shelf.offsetWidth}px`;
    const top = `${rect.top + (rect.height - shelf.offsetHeight) / 2}px`;
    const headlineBottom = dock.parentElement!.getBoundingClientRect().bottom;
    const coverHeight = Math.max(100,Math.min(360,window.innerHeight * .44,window.innerHeight - headlineBottom - 56));
    const coverTop = Math.max(headlineBottom + 24,(window.innerHeight - coverHeight) / 2);
    const heightValue = `${coverHeight}px`, topValue = `${coverTop}px`;
    if (shelf.style.left !== left || shelf.style.top !== top
      || shelf.style.getPropertyValue('--guide-cover-height') !== heightValue
      || shelf.style.getPropertyValue('--guide-cover-top') !== topValue) {
      shelf.style.setProperty('--guide-cover-height',heightValue);
      shelf.style.setProperty('--guide-cover-top',topValue);
      Object.assign(shelf.style, {left, top, right:'auto', bottom:'auto'});
      refresh();
    }
    shelf.dataset.guideDockReady = 'true';
  };
  const sizes = new ResizeObserver(place);
  // ResizeObserver cannot see a GSAP top/transform tween: the heading moves
  // without resizing. Its ancestors' style updates arrive before paint, so
  // measure there too, including the final frame of a keyboard return.
  const positions = new MutationObserver(place);
  for (let node: HTMLElement | null = dock; node; node = node.parentElement) {
    sizes.observe(node);
    positions.observe(node, {attributes:true, attributeFilter:['style','class','hidden','data-input-active']});
    if (node === page) break;
  }
  const viewport = window.visualViewport;
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  viewport?.addEventListener('resize', place);
  viewport?.addEventListener('scroll', place);
  place();
  return () => {
    sizes.disconnect();
    positions.disconnect();
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    viewport?.removeEventListener('resize', place);
    viewport?.removeEventListener('scroll', place);
    clear();
  };
}
