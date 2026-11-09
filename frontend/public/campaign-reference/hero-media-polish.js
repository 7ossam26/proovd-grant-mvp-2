/* Connected handoff: retain the outgoing image until its replacement is ready. */
(() => {
 'use strict';
 const EASE='cubic-bezier(.22,.7,.25,1)';
 class ClipzyMediaMotion {
  constructor(root){
   this.root=root;this.content=root.querySelector('.cp-content');this.busy=false;this.sequence=0;this.animations=[];
   this.preference=matchMedia('(prefers-reduced-motion: reduce)');
   this.onPreference=()=>{if(this.preference.matches)this.finish();};
   this.onResize=()=>this.finish();this.onVisibility=()=>{if(document.hidden)this.finish();};
   this.preference.addEventListener('change',this.onPreference);window.addEventListener('resize',this.onResize);document.addEventListener('visibilitychange',this.onVisibility);
  }
  snapshot(){
   const ghost=this.content.cloneNode(true),sources=[this.content,...this.content.querySelectorAll('*')],copies=[ghost,...ghost.querySelectorAll('*')];
   // Freeze the outgoing card's own palette and geometry before the kind changes.
   // This read happens once per explicit navigation, never on a scroll/frame loop.
   sources.forEach((n,i)=>{const c=copies[i],style=getComputedStyle(n);c.style.cssText=[...style].map(k=>`${k}:${style.getPropertyValue(k)}`).join(';');c.removeAttribute('id');c.removeAttribute('aria-live');});
   ghost.className='cp-media-ghost';ghost.setAttribute('aria-hidden','true');ghost.inert=true;
   Object.assign(ghost.style,{position:'absolute',left:'0',top:this.content.offsetTop+'px',margin:'0',width:this.content.getBoundingClientRect().width+'px',height:this.content.getBoundingClientRect().height+'px',pointerEvents:'none',zIndex:'3',overflow:'visible',transform:'none',opacity:'1'});
   this.root.appendChild(ghost);return ghost;
  }
  animate(node,frames,options){const a=node.animate(frames,{duration:360,easing:EASE,fill:'both',...options});this.animations.push(a);return a.finished.catch(()=>{});}
  async ready(){
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const images=[...this.content.querySelectorAll('img')];let timer;
   await Promise.race([Promise.all(images.map(i=>i.decode?.().catch(()=>{}))),new Promise(r=>timer=setTimeout(r,300))]);clearTimeout(timer);
  }
  cleanup(){this.animations.forEach(a=>a.cancel());this.animations=[];this.ghost?.remove();this.ghost=null;if(this.original){for(const[k,v]of Object.entries(this.original)){if(v)this.content.style.setProperty(k,v);else this.content.style.removeProperty(k);}}this.original=null;this.busy=false;}
  settled(){this.root.dispatchEvent(new CustomEvent('clipzy:media-settled',{bubbles:true,detail:{reducedMotion:this.preference.matches}}));}
  finish(){if(!this.busy)return;++this.sequence;this.cleanup();this.settled();}
  async transition(commit,direction=1){
   if(this.destroyed)return false;this.finish();const token=++this.sequence;this.busy=true;
   this.original=Object.fromEntries(['height','overflow','opacity','transform','will-change'].map(k=>[k,this.content.style.getPropertyValue(k)]));
   const from=this.content.getBoundingClientRect().height;
   const animated=!this.preference.matches&&!document.hidden&&!!this.content.animate;
   try{
    if(animated)this.ghost=this.snapshot();
    // Keep the replacement behind the retained card during image decoding.
    if(animated)this.content.style.opacity='0';
    commit();await this.ready();if(token!==this.sequence||this.destroyed)return false;
    const to=this.content.getBoundingClientRect().height;
    if(!animated){this.cleanup();this.settled();return true;}
    this.content.style.willChange='transform,opacity';this.content.style.overflow='visible';this.content.style.opacity='1';
    const distance=Math.min(24,this.content.clientWidth*.055)*(direction<0?-1:1);
    const jobs=[this.animate(this.ghost,[{opacity:1,transform:'translateX(0)'},{opacity:0,transform:`translateX(${-distance}px)`}],{duration:280}),this.animate(this.content,[{opacity:0,transform:`translateX(${distance}px)`},{opacity:1,transform:'none'}],{duration:360})];
    if(Math.abs(from-to)>.5)jobs.push(this.animate(this.content,[{height:from+'px'},{height:to+'px'}],{duration:360}));
    await Promise.all(jobs);if(token!==this.sequence)return false;this.cleanup();this.settled();return true;
   }catch(e){if(token===this.sequence){this.cleanup();this.settled();}return false;}
  }
  destroy(){this.destroyed=true;this.finish();this.preference.removeEventListener('change',this.onPreference);window.removeEventListener('resize',this.onResize);document.removeEventListener('visibilitychange',this.onVisibility);}
 }
 window.ClipzyMediaMotion=ClipzyMediaMotion;
})();
