/* Twenty funding-progress layouts. All render the same supplied campaign facts. */
(() => {
  'use strict';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const data = input => {
    const count=Number(input.count),goal=Number(input.goal),days=Number(input.days);
    return {count,goal,days,percent:Math.max(0,Math.min(100,Number(input.percent))),avatars:Array.isArray(input.avatars)?input.avatars:[]};
  };
  const count = d => `<p class="fv-count"><strong>${esc(d.count)}</strong><span>of ${esc(d.goal)} preordered</span></p>`;
  const days = d => `<p class="fv-days"><strong>${esc(d.days)}</strong> days left</p>`;
  const percent = d => `<p class="fv-percent">${esc(d.percent)}<span>%</span></p>`;
  const people = d => d.avatars.length?`<span class="fv-people" aria-hidden="true">${d.avatars.slice(0,2).map(src=>`<img src="${esc(src)}" alt="" width="30" height="30">`).join('')}</span>`:'';
  const bar = (d,extra='') => `<div class="fv-track ${extra}" role="progressbar" aria-label="Campaign preorder progress" aria-valuenow="${esc(d.percent)}" aria-valuemin="0" aria-valuemax="100" aria-valuetext="${esc(d.count)} of ${esc(d.goal)} preorders"><span class="fv-fill" data-funding-fill style="width:${d.percent}%"></span>${extra.includes('fv-segmented')?'<span class="fv-segment-mask" aria-hidden="true"></span>':''}</div>`;
  const root = (n,d,content) => `<article class="funding-variant fv-${String(n).padStart(2,'0')}" aria-label="${esc(d.count)} of ${esc(d.goal)} preordered; ${esc(d.days)} days left"><div class="fv-content">${content}</div></article>`;
  const definitions = [
    ['Wide baseline','A familiar count-and-deadline row above a wider, thicker progress bar.',d=>`<div class="fv-row">${count(d)}${days(d)}</div>${bar(d)}`],
    ['Count takes the lead','An oversized preorder total leads the reading order; the deadline follows the bar.',d=>`${count(d)}${bar(d)}<div class="fv-row fv-bottom">${people(d)}${days(d)}</div>`],
    ['Progress first','The bar is the opening element, with the count and deadline aligned beneath it.',d=>`${bar(d)}<div class="fv-row">${count(d)}${days(d)}</div>`],
    ['Two clear columns','Count and time have equal space, with a shared full-width track below.',d=>`<div class="fv-stat-grid"><div>${count(d)}</div><div class="fv-time-cell">${days(d)}</div></div>${bar(d)}`],
    ['Preorder sentence','One large, plain sentence carries the preorder total; the deadline sits below the rail.',d=>`${count(d)}${bar(d)}${days(d)}`],
    ['Rail between the facts','The track occupies the middle of a single horizontal information band.',d=>`<div class="fv-inline-count">${count(d)}</div><div class="fv-inline-rail">${bar(d)}</div><div class="fv-inline-time">${days(d)}</div>`],
    ['Count beside the rail','A dedicated count column sits next to a broad track with the deadline above.',d=>`<div class="fv-number-cell">${count(d)}</div><div class="fv-rail-cell">${days(d)}${bar(d)}</div>`],
    ['Deadline column','The deadline has its own quiet side panel, while the count and rail stay together.',d=>`<div class="fv-main-cell">${count(d)}${bar(d)}</div><div class="fv-deadline-cell">${days(d)}</div>`],
    ['Centered commitment','The count, full-width track, and deadline form a centered vertical sequence.',d=>`${count(d)}${bar(d)}${days(d)}`],
    ['Measured completion','The derived completion percentage sits beside the track, with campaign facts above.',d=>`<div class="fv-row">${count(d)}${days(d)}</div><div class="fv-rail-row">${bar(d)}${percent(d)}</div>`],
    ['Ten-part track','Ten evenly divided sections make the same continuous 82.4% progress easy to scan.',d=>`<div class="fv-row">${count(d)}${days(d)}</div>${bar(d,'fv-segmented')}`],
    ['Goal endpoints','A wider rail shows the start and the 500-preorder goal, with the current count above.',d=>`<div class="fv-row">${count(d)}${days(d)}</div>${bar(d)}<div class="fv-scale" aria-hidden="true"><span>0</span><span>${esc(d.goal)}</span></div>`],
    ['Percentage on the right','A large completion figure anchors one end of the header, followed by a thick rail.',d=>`<div class="fv-row fv-main-row">${count(d)}${percent(d)}</div>${bar(d)}<div class="fv-row fv-bottom">${people(d)}${days(d)}</div>`],
    ['Community and deadline','The existing supporter portraits sit alongside the total; the deadline stays separate.',d=>`<div class="fv-community">${people(d)}${count(d)}</div>${bar(d)}<div class="fv-row fv-bottom">${days(d)}${percent(d)}</div>`],
    ['Count over a broad rail','A large total sits at the left of a wide progress column with a clear deadline footer.',d=>`<div class="fv-number-cell">${count(d)}</div><div class="fv-rail-cell">${bar(d)}<div class="fv-row fv-bottom">${days(d)}${percent(d)}</div></div>`],
    ['Open strip','A border-free information strip separates the count, rail, and deadline into three rows.',d=>`<div class="fv-row">${people(d)}${count(d)}</div>${bar(d)}${days(d)}`],
    ['Stacked facts','The count and deadline share a left-aligned header; the progress rail spans the area beneath.',d=>`<div class="fv-facts-stack">${count(d)}${days(d)}</div><div class="fv-rail-cell">${bar(d)}${percent(d)}</div>`],
    ['Deadline above the rail','The remaining time is first, with a thick progress rail and the preorder count below.',d=>`<div class="fv-row">${days(d)}${percent(d)}</div>${bar(d)}${count(d)}`],
    ['Two-level progress band','The top band groups the campaign facts; the lower band gives the rail its own space.',d=>`<div class="fv-band-facts">${count(d)}${days(d)}</div><div class="fv-band-rail">${bar(d)}</div>`],
    ['Goal and time summary','A large completion percentage supports the full count, followed by a divided rail and deadline.',d=>`<div class="fv-summary-number">${percent(d)}</div><div class="fv-summary-copy">${count(d)}${bar(d,'fv-segmented')}<div class="fv-row fv-bottom">${people(d)}${days(d)}</div></div>`]
  ];
  window.ClipzyFundingVariants=definitions.map(([name,note,render],index)=>({id:`funding-${String(index+1).padStart(2,'0')}`,name,note,render:input=>{const d=data(input);return root(index+1,d,render(d));}}));
})();
