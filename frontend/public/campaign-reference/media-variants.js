(() => {
 'use strict';
 const registry=window.ClipzyMediaVariants||{},types=['podcast','blog','course'];
 // Start the approved set independently of earlier gallery selections.
 const key=window.ProovdCampaignScope.key('media-variants');
 const defaults={podcast:'podcast-spotify',blog:'blog-newspaper',course:'course-udemy'};
 const samples={
  podcast:{who:'Financial Audit',creator:'Caleb Hammer',episodeTitle:"Financial Audit's Most Toxic Wife",heading:'',body:'',meta:'',media:'./assets/75fe3098431d2b4b967731855e73e198.webp',alt:'Financial Audit podcast cover artwork'},
  blog:{who:'The Creator Ledger',heading:'The cheapest way to turn your streams into short videos',body:'Sample excerpt. The sentence or two where the post mentions Clipzy goes here.',meta:'Alex Morgan  Oct 2, 2026',media:'',alt:''},
  course:{who:'Taylor Brooks',heading:'Personal Finance Fundamentals',body:'',meta:'',media:'./assets/course-thumbnail.webp',alt:'Course thumbnail showing a presenter beside savings and financial growth artwork'}
 };
 function read(){
  let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{}
  return Object.fromEntries(types.map(type=>[type,saved[type]==='original'||registry[type]?.some(v=>v.id===saved[type])?saved[type]:defaults[type]]));
 }
 let choices=read(),mounted=null,hiddenOriginal=null,signature='',frame=0;
 try{localStorage.setItem(key,JSON.stringify(choices));}catch{}
 const originalStyles=new WeakMap();
 function restore(){
  mounted?.remove();mounted=null;signature='';
  if(hiddenOriginal){const style=originalStyles.get(hiddenOriginal);hiddenOriginal.style.removeProperty('display');if(style?.value)hiddenOriginal.style.setProperty('display',style.value,style.priority);hiddenOriginal=null;}
 }
 function originalData(original,type){
  const text=selector=>original.querySelector(selector)?.textContent.trim()||'';
  const image=original.querySelector('img');
  return {...samples[type],who:type==='podcast'?text('.pc-show'):type==='blog'?text('.bc-brand'):type==='course'?text('.cc-instructor'):samples[type].who,
   ...(type==='podcast'?{creator:samples.podcast.creator,episodeTitle:text('.pc-title')}:{}),
   heading:text('h2'),body:type==='blog'?text('.bc-excerpt'):text('.source-quote'),meta:type==='blog'?text('.bc-byline-value'):text('.source-footer'),media:image?.getAttribute('src')||'',alt:image?.getAttribute('alt')||''};
 }
 function render(type,id,data=samples[type]){return registry[type]?.find(v=>v.id===id)?.render(data)||'';}
 function apply(){
  const media=document.getElementById('hero-media');if(!media){if(mounted)restore();return;}
  const host=media.querySelector('#hero-media-content')||media;
  const original=host.querySelector('.hero-podcast,.hero-blog,.hero-course');
  if(!original){if(mounted)restore();return;}
  const type=types.find(type=>original.classList.contains('hero-'+type)),id=choices[type];
  if(!registry[type]?.some(v=>v.id===id)){if(mounted)restore();return;}
  const data=originalData(original,type),next=JSON.stringify([type,id,data]);
  if(signature===next&&mounted?.parentNode===host)return;
  restore();const template=document.createElement('template');template.innerHTML=render(type,id,data);
  const node=template.content.firstElementChild;if(!node)return;
  originalStyles.set(original,{value:original.style.getPropertyValue('display'),priority:original.style.getPropertyPriority('display')});
  original.style.setProperty('display','none','important');hiddenOriginal=original;
  node.dataset.mediaVariant=id;node.dataset.mediaType=type;
  // Keep the restored carousel controls beneath the active media.
  host.append(node);mounted=node;signature=next;
 }
 function schedule(){if(frame)return;frame=requestAnimationFrame(()=>{frame=0;apply();});}
 function setChoice(type,id){
  if(!types.includes(type)||(id!=='original'&&!registry[type]?.some(v=>v.id===id)))return false;
  choices={...choices,[type]:id};let saved=true;
  try{localStorage.setItem(key,JSON.stringify(choices));}catch{saved=false;}
  schedule();window.dispatchEvent(new CustomEvent('clipzy:media-choice',{detail:{type,id,saved}}));return saved;
 }
 window.ClipzyMediaLab={registry,samples,key,read,setChoice,render,getChoices:()=>({...choices})};
 window.addEventListener('storage',event=>{if(event.key===key||event.key===null){choices=read();schedule();}});
 async function requestedPreview(){
  const type=new URL(location.href).searchParams.get('media');if(!types.includes(type))return;
  const index={podcast:3,blog:6,course:8}[type];
  if(window.ClipzyHero){await window.ClipzyHero.goTo(index,{animate:false});schedule();return;}
  const pause=document.querySelector('#hero .cp-auto[aria-pressed="true"]');pause?.click();
  for(let i=0;i<index;i++){
   document.querySelector('#hero [data-hero-action="next"]')?.click();
   await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  schedule();
 }
 function boot(){
  if(document.body.dataset.mediaGallery)return;
  let requested=false;
  const observer=new MutationObserver(()=>{
   schedule();if(!requested&&document.querySelector('#hero [data-hero-action="next"]')){requested=true;requestedPreview();}
  });
  observer.observe(document.body,{childList:true,subtree:true,characterData:true});
  schedule();if(document.querySelector('#hero [data-hero-action="next"]')){requested=true;requestedPreview();}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();
