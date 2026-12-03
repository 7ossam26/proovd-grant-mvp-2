/* CSS draws the corners. This observer only assigns each element's radius,
   keeps its border-space intact, and selects the required small-size fallback. */
(() => {
  'use strict';
  const candidates=new Set(),pending=new Set();
  let frame=0;
  /* The hero's cards (hero-cards.js) are the dashboard's and draw their own corners: their layers are left as they are. */
  const allowed=node=>node instanceof HTMLElement && !node.closest('.cp-media-ghost') && !node.closest('.hero-live') && (node.closest('#campaign-page')||node.matches('.cp-perks-button')) && !node.classList.contains('corner-focus-wrap');
  const queue=node=>{if(allowed(node)){pending.add(node);if(!frame)frame=requestAnimationFrame(flush);}};
  const resize=new ResizeObserver(entries=>entries.forEach(entry=>queue(entry.target)));
  const cssNumber=(value,size)=>value.includes('%')?(parseFloat(value)||0)*size/100:parseFloat(value)||0;
  function update(node) {
    if(!node.isConnected){resize.unobserve(node);candidates.delete(node);return;}
    // Read the original rules without our padding/border substitutions.
    node.removeAttribute('data-css-corners');
    const style=getComputedStyle(node),width=node.offsetWidth,height=node.offsetHeight;
    const radii=['borderTopLeftRadius','borderTopRightRadius','borderBottomLeftRadius','borderBottomRightRadius'].map(key=>cssNumber(style[key],Math.min(width,height)));
    const radius=Math.max(...radii);
    if(!radius)return;
    if(!candidates.has(node)){candidates.add(node);resize.observe(node);}
    node.style.setProperty('--radius',radius+'px');
    const parent=node.parentElement;
    if(parent?.classList.contains('corner-focus-wrap'))parent.style.setProperty('--radius',radius+'px');
    if(width<radius*3.2||height<radius*3.2||!width||!height){node.dataset.cssCorners='round';return;}
    const edges=['Top','Right','Bottom','Left'];
    const borders=edges.map(edge=>parseFloat(style['border'+edge+'Width'])||0);
    const padding=edges.map((edge,i)=>(parseFloat(style['padding'+edge])||0)+borders[i]+'px').join(' ');
    const shadows=[];
    if(borders.every(value=>value===borders[0])){
      if(borders[0])shadows.push('inset 0 0 0 '+borders[0]+'px '+style.borderTopColor);
    }else{
      const offsets=[[0,borders[0]],[-borders[1],0],[0,-borders[2]],[borders[3],0]];
      edges.forEach((edge,i)=>{if(borders[i])shadows.push('inset '+offsets[i][0]+'px '+offsets[i][1]+'px 0 '+style['border'+edge+'Color']);});
    }
    node.style.setProperty('--corner-padding',padding);
    node.style.setProperty('--corner-stroke',shadows.join(',')||'inset 0 0 0 transparent');
    node.style.setProperty('--corner-shadow',style.boxShadow==='none'?'0 0 0 transparent':style.boxShadow);
    node.dataset.cssCorners='mask';
  }
  function flush(){frame=0;const nodes=[...pending];pending.clear();nodes.forEach(update);}
  function scan(root){if(root.nodeType!==1)return;queue(root);root.querySelectorAll('*').forEach(queue);}
  const mutation=new MutationObserver(records=>records.forEach(record=>{
    record.addedNodes.forEach(scan);
    record.removedNodes.forEach(node=>{if(node.nodeType===1)[node,...node.querySelectorAll('[data-css-corners]')].forEach(element=>{if(!element.isConnected){resize.unobserve(element);candidates.delete(element);}});});
  }));
  mutation.observe(document.body,{childList:true,subtree:true});
  scan(document.body);
  window.addEventListener('resize',()=>candidates.forEach(queue),{passive:true});
  document.fonts?.ready.then(()=>candidates.forEach(queue));
  new MutationObserver(()=>candidates.forEach(queue)).observe(document.documentElement,{attributes:true,attributeFilter:['style','data-brand-theme']});
  // Refresh border colours for hover/focus without clipping the wrapper's ring.
  ['focusin','focusout','pointerover','pointerout'].forEach(type=>document.addEventListener(type,event=>{
    const target=event.target.closest?.('[data-css-corners]');if(target)queue(target);
  },{passive:true}));
})();
