/* Measure intrinsic offer content, never the already-stretched column. */
(() => {
  'use strict';
  class ClipzyHeroAlignment {
    constructor(hero) {
      this.hero=hero;
      this.action=hero?.querySelector('#hero-action');
      this.carousel=hero?.querySelector('#hero-carousel');
      this.media=hero?.querySelector('#hero-media');
      this.controls=hero?.querySelector('.cp-controls');
      this.frame=0;
      this.destroyed=false;
      this.originalAlignment=hero?.getAttribute('data-media-alignment');
      this.properties=['--hero-column-height','--hero-aligned-media-height','--hero-reference-height'];
      this.original=new Map(this.properties.map(name=>[name,[hero?.style.getPropertyValue(name)||'',hero?.style.getPropertyPriority(name)||'']]));
      this.schedule=()=>{if(!this.destroyed&&!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;this.update();});};
      if(!this.action||!this.carousel||!this.media||!this.controls)return;
      this.observer=new ResizeObserver(this.schedule);
      [hero,this.carousel,this.controls,...this.action.children].forEach(node=>this.observer.observe(node));
      this.mutations=new MutationObserver(this.schedule);
      this.mutations.observe(this.media,{childList:true,subtree:true,attributes:true,attributeFilter:['data-kind']});
      window.addEventListener('resize',this.schedule,{passive:true});
      document.fonts?.addEventListener('loadingdone',this.schedule);
      document.fonts?.ready.then(this.schedule);
      this.update();
    }
    outerHeight(node) {
      const s=getComputedStyle(node),number=p=>parseFloat(s[p])||0;
      let height=number('height');
      if(s.boxSizing!=='border-box')height+=number('paddingTop')+number('paddingBottom')+number('borderTopWidth')+number('borderBottomWidth');
      return height+number('marginTop')+number('marginBottom');
    }
    intrinsicMediaHeight() {
      return 0; // Every slide is the dashboard's card now, one shape for all (2026-12-03): none is measured by its content.
      const card=[...this.media.querySelector('.cp-content').children].find(node=>getComputedStyle(node).display!=='none');
      if(!card)return 0;
      // Read the article's natural height, independent of the previous frame.
      const saved=['height','min-height'].map(name=>[name,card.style.getPropertyValue(name),card.style.getPropertyPriority(name)]);
      card.style.setProperty('height','auto','important');
      card.style.setProperty('min-height','0','important');
      const height=this.outerHeight(card);
      saved.forEach(([name,value,priority])=>value?card.style.setProperty(name,value,priority):card.style.removeProperty(name));
      return height;
    }
    update() {
      if(this.destroyed||!this.action)return;
      const columns=matchMedia('(min-width:901px)').matches;
      this.hero.dataset.mediaAlignment=columns?'columns':'stacked';
      if(!columns){this.properties.forEach(name=>this.hero.style.removeProperty(name));return;}
      const width=parseFloat(getComputedStyle(this.carousel).width)||this.carousel.clientWidth;
      const controls=this.outerHeight(this.controls);
      const natural=[...this.action.children].reduce((height,child)=>height+this.outerHeight(child),0);
      // One frame for every slide: the dashboard card's proportions (376 x 556.5), never a card's own content height.
      const total=Math.max(width*556.5/376+controls,natural);
      const values=[total,Math.max(0,total-controls),total];
      this.properties.forEach((name,index)=>{
        const value=values[index].toFixed(3)+'px';
        if(this.hero.style.getPropertyValue(name)!==value)this.hero.style.setProperty(name,value);
      });
    }
    destroy() {
      this.destroyed=true;cancelAnimationFrame(this.frame);this.observer?.disconnect();this.mutations?.disconnect();
      window.removeEventListener('resize',this.schedule);document.fonts?.removeEventListener('loadingdone',this.schedule);
      if(!this.hero)return;
      if(this.originalAlignment===null)this.hero.removeAttribute('data-media-alignment');else this.hero.setAttribute('data-media-alignment',this.originalAlignment);
      this.original.forEach(([value,priority],name)=>value?this.hero.style.setProperty(name,value,priority):this.hero.style.removeProperty(name));
    }
  }
  window.ClipzyHeroAlignment=ClipzyHeroAlignment;
})();
