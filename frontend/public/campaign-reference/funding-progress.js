(() => {
 'use strict';
 const variants=window.ClipzyFundingVariants||[],key=window.ProovdCampaignScope.key('funding-variant');
 const data=Object.freeze({count:412,goal:500,days:8,percent:82.4,avatars:['./assets/30b2c5d764be821984e6074eeb1dae03.jpg','./assets/be932026e0821c835fb1acad88992f21.jpg']});
 const valid=id=>id==='original'||variants.some(v=>v.id===id);
 const preview=new URL(location.href).searchParams.get('funding');
 function readChoice(){try{const id=localStorage.getItem(key);return valid(id)?id:'original';}catch{return 'original';}}
 let choice=readChoice(),mounted=null,signature='',frame=0;
 const original=()=>`<div class="funding-original"><div class="funding-original-row"><span class="funding-original-count"><span class="funding-avatars" aria-hidden="true"><img src="${data.avatars[0]}" alt="" width="30" height="30"><img src="${data.avatars[1]}" alt="" width="30" height="30"></span><span><strong>${data.count}</strong> of ${data.goal} preordered</span></span><span class="funding-original-deadline">${data.days} days left</span></div><div class="funding-original-track" role="progressbar" aria-label="Campaign preorder progress" aria-valuenow="${data.percent}" aria-valuemin="0" aria-valuemax="100" aria-valuetext="${data.count} of ${data.goal} preorders"><span data-funding-fill style="width:${data.percent}%"></span></div></div>`;
 function render(id){return id==='original'?original():variants.find(v=>v.id===id)?.render(data)||'';}
 const currentChoice=()=>valid(preview)?preview:choice;
 function apply(){
  const region=document.getElementById('hero-funding');if(!region)return;
  const fallback=region.querySelector(':scope > .funding-original');if(!fallback)return;
  const id=currentChoice();if(signature===id&&(!mounted||mounted.parentNode===region))return;
  mounted?.remove();mounted=null;fallback.hidden=id!=='original';
  if(id!=='original'){
   const template=document.createElement('template');template.innerHTML=render(id);mounted=template.content.firstElementChild;
   if(mounted){mounted.dataset.fundingVariant=id;region.append(mounted);}
  }
  region.dataset.fundingChoice=id;signature=id;
 }
 function schedule(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;apply();});}
 function setChoice(id){
  if(!valid(id))return false;choice=id;let saved=true;
  try{localStorage.setItem(key,id);}catch{saved=false;}
  schedule();window.dispatchEvent(new CustomEvent('clipzy:funding-choice',{detail:{id,saved}}));return saved;
 }
 window.ClipzyFunding={variants,data,key,readChoice,setChoice,render,currentChoice};
 window.addEventListener('storage',event=>{if(event.key===key||event.key===null){choice=readChoice();schedule();}});
 function boot(){
  if(document.body.dataset.fundingGallery)return;
  new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true});schedule();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
