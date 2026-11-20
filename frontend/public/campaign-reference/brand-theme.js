/* Semantic campaign palette. Media uses its own independent palette. */
(() => {
'use strict';
const key=window.ProovdCampaignScope.key('brand-color'),settingsKey=window.ProovdCampaignScope.key('brand-settings'),defaults={color:'#9147FF',mode:'light',vibe:50};
const valid=v=>/^#[0-9a-f]{6}$/i.test(v||''),validMode=m=>m==='light'||m==='dark';
const rgb=h=>h.slice(1).match(/../g).map(n=>parseInt(n,16));
const hex=v=>'#'+v.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
// A palette entry is a plain colour or a gradient the Founder set in the Color
// step (2026-11-20): `linear-gradient(<0–360>deg, #RRGGBB, #RRGGBB)` and nothing
// looser, because the text is written into the page's CSS. It is read into its
// parts and written back out from them, never passed through as given.
const GRADIENT=/^linear-gradient\(\s*(\d{1,3})deg\s*,\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)$/i;
function gradient(v){
 const m=typeof v==='string'?v.trim().match(GRADIENT):null;
 return m&&+m[1]<=360?{angle:+m[1],stops:[m[2].toUpperCase(),m[3].toUpperCase()]}:null;
}
const gradientCss=(angle,stops)=>`linear-gradient(${angle}deg, ${stops[0]}, ${stops[1]})`;
// An entry in its one written form, or null when it is neither kind. A gradient
// between two equal stops is that colour.
function swatch(v){
 if(typeof v==='string'&&valid(v))return v.toUpperCase();
 const g=gradient(v);
 return g?(g.stops[0]===g.stops[1]?g.stops[0]:gradientCss(g.angle,g.stops)):null;
}
// The one colour an entry stands for wherever a gradient cannot go — text,
// borders, focus rings, the tints mixed from it, and working out its role: the
// colour itself, or the stop a gradient starts from.
function solidOf(v){const s=swatch(v);return s&&(gradient(s)?gradient(s).stops[0]:s);}
const lum=c=>rgb(c).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
// OKLCH separates perceived lightness, color intensity and hue. Gamut mapping
// reduces chroma only when a requested tone cannot be displayed in sRGB.
function toLch(color){
 const [r,g,b]=rgb(color).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
 const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
 const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
 const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
 const L=.2104542553*l+.793617785*m-.0040720468*s;
 const a=1.9779984951*l-2.428592205*m+.4505937099*s;
 const q=.0259040371*l+.7827717662*m-.808675766*s;
 return {L,C:Math.hypot(a,q),h:Math.atan2(q,a)};
}
function linearLch(L,C,h){
 const a=C*Math.cos(h),b=C*Math.sin(h);
 const l=(L+.3963377774*a+.2158037573*b)**3;
 const m=(L-.1055613458*a-.0638541728*b)**3;
 const s=(L-.0894841775*a-1.291485548*b)**3;
 return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s];
}
function tone(L,C,h){
 const inGamut=channels=>channels.every(v=>v>=-.000001&&v<=1.000001);
 let channels=linearLch(L,C,h);
 if(!inGamut(channels)){
  let low=0,high=C;
  for(let i=0;i<24;i++){const mid=(low+high)/2;if(inGamut(linearLch(L,mid,h)))low=mid;else high=mid;}
  channels=linearLch(L,low,h);
 }
 return hex(channels.map(v=>{v=Math.max(0,Math.min(1,v));return 255*(v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055);}));
}
// Yellows and limes cannot be darkened at a fixed hue: they turn olive. Painters
// and palette systems rotate them toward orange as they darken (Bezold–Brücke),
// so a dark yellow reads as amber/gold instead of khaki. Other hues are untouched.
function warmHue(h,fromL,toL){
 const deg=((h*180/Math.PI)%360+360)%360,gap=deg-100;
 if(toL>=fromL||Math.abs(gap)>=48)return h;
 const weight=Math.cos(gap/48*Math.PI/2),amount=Math.min(1,(fromL-toL)/.4);
 return h-(30*weight*amount)*Math.PI/180;
}
function contrastTone(L,C,h,backgrounds,target=4.7,refL=null){
 const hueAt=l=>refL===null?h:warmHue(h,refL,l);
 const passes=c=>backgrounds.every(bg=>contrast(c,bg)>=target);
 const seed=tone(L,C,hueAt(L));if(passes(seed))return seed;
 const end=lum(backgrounds[0])<.25?1:0;
 let fail=L,pass=end;
 for(let i=0;i<28;i++){const mid=(fail+pass)/2;if(passes(tone(mid,C,hueAt(mid))))pass=mid;else fail=mid;}
 return tone(pass,C,hueAt(pass));
}
// APCA (WCAG 3 draft) models perceived lightness contrast far better than the
// WCAG 2 ratio for choosing label polarity: WCAG 2 picks black text on mid blues,
// reds and oranges where white is clearly more legible.
function apca(text,background){
 const y=c=>{const [r,g,b]=rgb(c).map(n=>(n/255)**2.4),Y=.2126729*r+.7151522*g+.072175*b;return Y<.022?Y+(.022-Y)**1.414:Y;};
 const t=y(text),b=y(background);
 if(b>t){const S=(b**.56-t**.57)*1.14;return S<.1?0:(S-.027)*100;}
 const S=(b**.65-t**.62)*1.14;return S>-.1?0:(S+.027)*100;
}
// A label for any filled brand color: white where it reads well, otherwise a deep
// ink of the same hue (never pure black, which looks harsh on saturated fills).
function labelFor(fill){
 const {C,h}=toLch(fill),white='#ffffff',dark=tone(.22,Math.min(.035,C*.25),h);
 // White must clear both models: APCA Lc 60 (perceptual, for button labels) and
 // the WCAG 2 3:1 floor for large/bold text. Otherwise the deep ink, which on
 // these lighter fills is the more legible and the compliant choice.
 const w=Math.abs(apca(white,fill));
 if(w>=60&&contrast(white,fill)>=3)return white;
 return contrast(dark,fill)>=contrast(white,fill)?dark:white;
}
// A gradient as the colours it passes through: both stops and three points
// between them, mixed channel by channel as the browser paints it.
function gradientSamples(stops){
 const a=rgb(stops[0]),b=rgb(stops[1]);
 return [0,.25,.5,.75,1].map(t=>hex(a.map((v,i)=>v+(b[i]-v)*t)));
}
// One label for a whole gradient fill. White only where it clears both of
// labelFor's tests on every part of the gradient; otherwise whichever of white
// and the deep ink keeps more contrast at its weakest point, so the harder stop
// decides and the label reads from one end to the other.
function labelAcross(stops){
 const samples=gradientSamples(stops),white='#ffffff';
 if(samples.every(s=>Math.abs(apca(white,s))>=60&&contrast(white,s)>=3))return white;
 const {C,h}=toLch(stops[0]),dark=tone(.22,Math.min(.035,C*.25),h);
 const weakest=label=>Math.min(...samples.map(s=>contrast(label,s)));
 return weakest(dark)>=weakest(white)?dark:white;
}
const validVibe=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
function singlePalette(color,mode='light',vibe=50){
 const energy=(validVibe(vibe)?vibe:50)/100;
 const dark=mode==='dark',{L,C:rawC,h}=toLch(color),C=rawC<.004?0:rawC;
 const t=(lightness,chroma)=>tone(lightness,chroma,warmHue(h,L,lightness));
 // Dark ground sits near #121212, not pure black: light text on true black
 // halates, and saturated accents vibrate against it.
 const surface=t(dark?.175+.025*energy:.993-.01*energy,Math.min(dark?.012+.024*energy:.002+.008*energy,C*(dark?.10+.16*energy:.02+.06*energy)));
 const raised=t(dark?.225+.035*energy:.998,Math.min(dark?.02+.035*energy:.002,C*(dark?.16+.22*energy:.015)));
 // Large areas carry little chroma (area principle); intensity belongs to small marks.
 const section=t(dark?.265+.06*energy:.982-.032*energy,Math.min(dark?.026+.042*energy:.010+.026*energy,C*(dark?.25+.30*energy:.12+.20*energy)));
 const backgrounds=[surface,raised,section];
 const ink=contrastTone(dark?.935:.345,Math.min(dark?.026+.04*energy:.045+.12*energy,C*(dark?.16+.20*energy:.28+.60*energy)),h,backgrounds,7,L);
 const body=contrastTone(dark?.825:.43,Math.min(.017,C*.09),h,backgrounds,5);
 const muted=contrastTone(dark?.735:.51,Math.min(.024,C*.13),h,backgrounds,4.7);
 // The accent is the brand's voice: Vibe nudges its intensity but never drains it
 // to a dusty tone. Dark mode desaturates slightly so it does not glow.
 const accent=contrastTone(L,C*(dark?.72+.28*energy:.88+.27*energy),h,backgrounds,4.7,L);
 const solid=color.toUpperCase();
 const on=labelFor;
 // Hover moves away from its label, so the label always gains contrast on hover.
 const hoverFor=fill=>{const f=toLch(fill),away=on(fill)==='#ffffff'?-1:1,next=Math.max(.04,Math.min(.99,f.L+away*(.035+.03*energy)));return tone(next,f.C,warmHue(f.h,f.L,next));};
 const hover=hoverFor(solid);
 const border=t(dark?.40:.855,Math.min(dark?.065:.038,C*.27));
 const controlBorder=contrastTone(dark?.58:.64,Math.min(.07,C*.36),h,backgrounds,3.1);
 const buttonBorder=backgrounds.every(bg=>contrast(solid,bg)>=3)?solid:controlBorder;
 return {surface,raised,section,ink,body,muted,accent,solid,'button-border':buttonBorder,
  'on-solid':on(solid),'on-accent':on(accent),'on-muted':body,hover,'on-hover':on(hover),border,
  track:t(dark?.365:.89,Math.min(.07,C*.38)),'control-border':controlBorder,focus:accent};
}

const gradientTokens=['solid-gradient','hover-gradient','graphic-gradient'];
const rolesAllowed=new Set(['auto','primary','dark','light','secondary']);
const roleLabels={primary:'Primary',dark:'Dark anchor',light:'Light anchor',secondary:'Supporting accent',related:'Related tone'};
function colorEntries(colors,color){
 const seen=new Set();
 // An entry's `color` is a plain colour or a gradient, kept whole (see `swatch`).
 const entries=(Array.isArray(colors)?colors:[]).filter(item=>item&&swatch(item.color)).slice(0,4).map(item=>{
  let role=rolesAllowed.has(item.role)?item.role:'auto';
  if(role!=='auto'){if(seen.has(role))role='auto';else seen.add(role);}
  return {color:swatch(item.color),role};
 });
 return entries.length?entries:[{color:valid(color)?color.toUpperCase():defaults.color,role:'primary'}];
}
function rolePlan(entries,preferred){
 // Roles are worked out from one colour per entry (a gradient's first stop);
 // `paint` keeps what the entry really is, for the fills that can show it.
 const measured=entries.map((entry,index)=>{const color=solidOf(entry.color);return {role:entry.role,index,color,paint:entry.color,...toLch(color)};});
 const descriptor=(item,source)=>({color:item.color,paint:item.paint,index:item.index,source});
 const assigned=role=>measured.find(item=>item.role===role);
 const available=measured.filter(item=>item.role==='auto');
 let primary=assigned('primary')||available.find(item=>item.color===preferred?.toUpperCase());
 if(!primary)primary=[...available].sort((a,b)=>(b.C*(b.L>.25&&b.L<.9?1:.5))-(a.C*(a.L>.25&&a.L<.9?1:.5)))[0]||measured[0];
 const primaryDescriptor=descriptor(primary,primary.role==='primary'?'assigned':'inferred');
 const pool=available.filter(item=>item.index!==primary.index);
 const hueGap=(a,b)=>Math.min(Math.abs(a.h-b.h),2*Math.PI-Math.abs(a.h-b.h));
 const family=pool.filter(item=>primary.C>.015&&item.C>.015&&hueGap(item,primary)<Math.PI/6);
 const darkAssigned=assigned('dark'),lightAssigned=assigned('light');
 const nearDark=[...pool].filter(item=>item.L<=.28&&item.C<=.10).sort((a,b)=>a.L-b.L)[0];
 const nearLight=[...pool].filter(item=>item.L>=.93&&item.C<=.065).sort((a,b)=>b.L-a.L)[0];
 const darkest=family.length?[primary,...family].sort((a,b)=>a.L-b.L)[0]:primary;
 const lightest=family.length?[primary,...family].sort((a,b)=>b.L-a.L)[0]:primary;
 const darkItem=darkAssigned||nearDark||(darkest.L<primary.L-.045?darkest:primary);
 const lightItem=lightAssigned||nearLight||(lightest.L>primary.L+.045?lightest:primary);
 const dark=descriptor(darkItem,darkAssigned?'assigned':nearDark?'inferred':'derived');
 const light=descriptor(lightItem,lightAssigned?'assigned':nearLight?'inferred':'derived');
 const delta=(a,b)=>Math.hypot(a.L-b.L,a.C*Math.cos(a.h)-b.C*Math.cos(b.h),a.C*Math.sin(a.h)-b.C*Math.sin(b.h));
 const candidates=pool.filter(item=>item.index!==darkItem.index&&item.index!==lightItem.index&&item.C>.015&&
  ((hueGap(item,primary)>Math.PI/8&&delta(item,primary)>.08)||Math.abs(item.L-primary.L)>.15||Math.abs(item.C-primary.C)>.09));
 const secondaryItem=assigned('secondary')||candidates.sort((a,b)=>delta(b,primary)-delta(a,primary))[0];
 return {primary:primaryDescriptor,dark,light,secondary:secondaryItem?descriptor(secondaryItem,secondaryItem.role==='secondary'?'assigned':'inferred'):null};
}
function normalizeSettings(input={}){
 const color=valid(input.color)?input.color.toUpperCase():defaults.color;
 const colors=colorEntries(input.colors,color),plan=rolePlan(colors,color);
 return {color:plan.primary.color,mode:validMode(input.mode)?input.mode:defaults.mode,
  vibe:validVibe(input.vibe)?input.vibe:defaults.vibe,colors};
}
function resolveRoles(input={}){
 const settings=normalizeSettings(input);
 return rolePlan(settings.colors,settings.color);
}
function roleAssignments(input={}){
 const settings=normalizeSettings(input),plan=resolveRoles(settings);
 return settings.colors.map((entry,index)=>{
  const explicit=entry.role!=='auto'&&plan[entry.role]?.index===index?entry.role:null;
  const role=explicit||(['primary','dark','light','secondary'].find(role=>plan[role]?.index===index))||'related';
  const label=roleLabels[role]+(role!=='primary'&&plan.primary.index===index?' (also primary)':'');
  return {index,color:entry.color,role,label,source:plan[role]?.source||'inferred'};
 });
}
function palette(color,mode='light',vibe=50,colors){
 const settings=normalizeSettings({color,mode,vibe,colors}),plan=resolveRoles(settings);
 const result=singlePalette(settings.color,settings.mode,settings.vibe),dark=settings.mode==='dark',energy=settings.vibe/100;
 const hasDark=plan.dark.index!==plan.primary.index||settings.colors[plan.dark.index].role==='dark';
 const hasLight=plan.light.index!==plan.primary.index||settings.colors[plan.light.index].role==='light';
 const darkTone=toLch(plan.dark.color),lightTone=toLch(plan.light.color);
 if(!dark&&hasLight){
  result.surface=lightTone.L>=.93&&lightTone.C<=.065?plan.light.color:tone(.988,Math.min(.008,lightTone.C*.08),lightTone.h);
  const base=toLch(result.surface);
  result.raised=tone(Math.min(.999,Math.max(.995,base.L+.008)),Math.min(.005,base.C*.5),base.h);
 }
 if(dark&&hasDark){
  result.surface=darkTone.L<=.22&&darkTone.C<=.10?plan.dark.color:tone(.175+.025*energy,Math.min(.035,darkTone.C*.25),darkTone.h);
  const base=toLch(result.surface);
  result.raised=tone(Math.min(.30,Math.max(base.L+.05,.225+.035*energy)),Math.min(.05,base.C*1.5),base.h);
 }
 const backgrounds=[result.surface,result.raised,result.section];
 if(!dark&&hasDark){
  result.ink=contrastTone(Math.min(.345,darkTone.L),darkTone.C,darkTone.h,backgrounds,7);
  result.body=contrastTone(.43,Math.min(.017,darkTone.C*.3),darkTone.h,backgrounds,5);
  result.muted=contrastTone(.51,Math.min(.024,darkTone.C*.4),darkTone.h,backgrounds,4.7);
 }
 if(dark&&hasLight){
  result.ink=contrastTone(Math.max(.935,lightTone.L),Math.min(.05,lightTone.C),lightTone.h,backgrounds,7);
  result.body=contrastTone(.825,Math.min(.017,lightTone.C*.5),lightTone.h,backgrounds,5);
  result.muted=contrastTone(.735,Math.min(.024,lightTone.C*.65),lightTone.h,backgrounds,4.7);
 }
 for(const [role,target] of [['ink',7],['body',5],['muted',4.7],['accent',4.7],['control-border',3.1]]){
  const value=toLch(result[role]);result[role]=contrastTone(value.L,value.C,value.h,backgrounds,target);
 }
 result['on-muted']=result.body;result.focus=result.accent;
 // Fluorescent brand colors (very light and at the edge of the sRGB gamut, like
 // neon green or lime) vibrate as large fills. Large fills get a slightly calmer
 // tone of the same hue; small accents keep their full intensity.
 // Light mode keeps the brand fill (tamed only if fluorescent). In dark mode a dark brand fill would
 // sink into the ground and the primary action would read as a hole, so its
 // tone is lifted (same hue and chroma) until the fill separates at 3:1.
 const fillOf=c=>{
  const raw=toLch(c);if(raw.C>.2&&raw.L>.78){const L2=raw.L-.04;c=tone(L2,Math.min(raw.C,.19),warmHue(raw.h,raw.L,L2));}
  if(dark&&contrast(c,result.surface)<3){const value=toLch(c);c=contrastTone(value.L,value.C,value.h,[result.surface],3);}
  return c;
 };
 // Hover moves a fill away from its label (`away`: -1 darker under white, 1 lighter under the deep ink).
 const hoverOf=(c,away)=>{const f=toLch(c),next=Math.max(.04,Math.min(.99,f.L+away*(.035+.03*energy)));return tone(next,f.C,warmHue(f.h,f.L,next));};
 result.solid=fillOf(result.solid);
 result['button-border']=backgrounds.every(bg=>contrast(result.solid,bg)>=3)?result.solid:result['control-border'];
 result.hover=hoverOf(result.solid,labelFor(result.solid)==='#ffffff'?-1:1);
 result['on-solid']=labelFor(result.solid);result['on-hover']=labelFor(result.hover);
 // A gradient primary (2026-11-20). Each stop goes through what a plain brand
 // fill does (`fillOf`), and the fills that can show a gradient paint it at the
 // Founder's angle: the `*-gradient` tokens, there only while the primary is one
 // (brand-coverage.css paints them over the plain colour). Everything worked out
 // from one colour — `solid` itself for text, borders and mixes, the accent, the
 // tints — keeps coming from the first stop. The label is the one that reads
 // along the whole gradient, and hover moves both stops away from it.
 const primaryGradient=gradient(plan.primary.paint);
 if(primaryGradient){
  const stops=primaryGradient.stops.map(fillOf),label=labelAcross(stops);
  const hovered=stops.map(c=>hoverOf(c,label==='#ffffff'?-1:1));
  result.hover=hovered[0];
  result['on-solid']=label;result['on-hover']=labelAcross(hovered);
  result['solid-gradient']=gradientCss(primaryGradient.angle,stops);
  result['hover-gradient']=gradientCss(primaryGradient.angle,hovered);
  // The progress fill shows the same gradient as the buttons, not a darkened one.
  result['graphic-gradient']=result['solid-gradient'];
  // A border cannot be a gradient: none while every part of the fill stands
  // off the page by itself, the control border's ring when some part does not.
  result['button-border']=gradientSamples(stops).every(c=>backgrounds.every(bg=>contrast(c,bg)>=3))?'transparent':result['control-border'];
 }
 result['on-accent']=labelFor(result.accent);
 result.support=result.accent;
 if(plan.secondary){
  const value=toLch(plan.secondary.color);
  result.support=contrastTone(value.L,value.C*(dark?.72+.28*energy:.88+.27*energy),value.h,backgrounds,4.7,value.L);
 }
 result['on-support']=labelFor(result.support);
 // Graphic tone: the brand fill darkened (or lifted) only as far as needed to
 // read as a shape against the page (3:1). Progress bars and tints use it, so
 // they stay the same green as the button instead of jumping to the text green.
 {const f=toLch(result.solid);result.graphic=contrastTone(f.L,f.C,f.h,[result.surface,result.raised],3,f.L);
  // Tint: a soft wash of the brand for secondary buttons and badges. Its text
  // and marks stay as close to the brand as legibility allows, instead of
  // falling back to a dark, desaturated ink.
  const tintL=dark?.31+.03*energy:.94-.015*energy,tintC=Math.min(dark?.075:.075+.02*energy,f.C*(dark?.42:.4));
  result.tint=tone(tintL,tintC,warmHue(f.h,f.L,tintL));
  result['tint-hover']=tone(tintL+(dark?.04:-.03),Math.min(tintC*1.25,f.C),warmHue(f.h,f.L,tintL));
  result['on-tint']=contrastTone(f.L,f.C,f.h,[result.tint,result['tint-hover']],4.6,f.L);
  result['tint-mark']=contrastTone(f.L,f.C,f.h,[result.tint],3,f.L);}
 return result;
}
function readSettings(){
 try{
  const saved=JSON.parse(localStorage.getItem(settingsKey)||'null');
  if(saved&&typeof saved==='object')return normalizeSettings(saved);
  const legacy=localStorage.getItem(key);return normalizeSettings({color:valid(legacy)?legacy:defaults.color});
 }catch{return normalizeSettings(defaults);}
}
function saveSettings(color,mode,vibe=50,colors){
 if(!valid(color)||!validMode(mode))return false;
 try{localStorage.setItem(settingsKey,JSON.stringify(normalizeSettings({color,mode,vibe,colors})));return true;}catch{return false;}
}
function apply(color=defaults.color,mode='light',vibe=50,colors){
 const settings=normalizeSettings({color,mode,vibe,colors}),r=document.documentElement;
 const values=palette(settings.color,settings.mode,settings.vibe,settings.colors);
 Object.entries(values).forEach(([name,value])=>{
  r.style.setProperty('--brand-'+name,value);r.style.setProperty('--campaign-'+name,value);
 });
 // The gradient tokens, and the mark the page's CSS paints them by, go when the primary is a plain colour again.
 gradientTokens.forEach(name=>{if(!(name in values)){r.style.removeProperty('--brand-'+name);r.style.removeProperty('--campaign-'+name);}});
 if(values['solid-gradient'])r.dataset.brandGradient='true';else delete r.dataset.brandGradient;
 r.dataset.brandTheme='true';r.dataset.brandMode=settings.mode;r.dataset.brandVibe=settings.vibe;r.style.colorScheme=settings.mode;
}
const read=()=>readSettings().color,refresh=()=>{const s=readSettings();apply(s.color,s.mode,s.vibe,s.colors);};
window.ClipzyBrand={key,settingsKey,defaults,valid,validMode,validVibe,gradient,swatch,solidOf,palette,contrast,apca,labelFor,apply,read,readSettings,saveSettings,normalizeSettings,resolveRoles,roleAssignments};refresh();
window.addEventListener('storage',e=>{if([key,settingsKey,null].includes(e.key))refresh();});
window.addEventListener('message',e=>{
 if(window.parent===window||e.source!==window.parent||e.origin!==new URL(document.baseURI).origin)return;
 if(e.data?.type==='clipzy:brand:set'&&valid(e.data.color)&&validMode(e.data.mode))apply(e.data.color,e.data.mode,e.data.vibe,e.data.colors);
});
if(window.parent!==window)window.parent.postMessage({type:'clipzy:brand:ready'},location.origin);
})();
