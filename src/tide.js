// Only nearby lyric cues have DOM nodes.
const flow={data:null,index:0,pos:0,target:0,from:0,start:0,duration:0,lastPos:NaN,
  browse:null,until:0,drag:null,shown:false,hideTimer:0,step:80,revision:0,stamp:0};
function refreshType(animate=false){
  const e=$('lyrics'),h=innerHeight-document.querySelector('header').offsetHeight-document.querySelector('footer').offsetHeight;
  const oldSize=parseFloat(e.style.getPropertyValue('--size'));
  let size;
  if(view==='stage'){
    const r=e.getBoundingClientRect(),lane=Math.max(240,r.width||innerWidth*.46),lf=Math.max(240,r.height||h);
    size=Math.min(lane*.055,lf*.069)*prefs.typeSize;flow.step=Math.max(size*1.68,lf*.105);
  }else if(view==='veil'){
    size=Math.min(innerWidth*.046,h*.079)*prefs.typeSize;flow.step=Math.max(size*1.67,h*.105);
  }else if(view==='lyrics'){
    size=Math.min(innerWidth*.046,h*.082)*prefs.typeSize;flow.step=Math.max(size*1.67,h*.12);
  }else{
    // 5.0 original monitor home: central lyric lane between the six cards.
    size=Math.min(innerWidth*(folded?.046:.033),h*(folded?.082:.068))*prefs.typeSize;
    flow.step=Math.max(size*1.67,h*(folded?.12:.105));
  }
  e.style.setProperty('--size',size.toFixed(2)+'px');
  flow.revision++;flow.lastPos=NaN;
  if(animate&&oldSize&&oldSize!==size&&!reduceMotion()){
    $('lyricStage').animate([{scale:oldSize/size,opacity:.73},{scale:1,opacity:1}],{duration:510,easing});
  }
}
function resetLyricLayout(){
  lyricPool.clear();$('lyricStage')?.replaceChildren();flow.data=null;flow.pos=flow.target=flow.from=0;flow.duration=0;flow.lastPos=NaN;
  flow.revision++;refreshType(true);dirty=true;
}
function hasCaptions(){return !!(mode==='file'&&subCurrent||mode==='system'&&loopText)}
function toggleLyrics(){
  if(!hasCaptions()){$('cc').click();return}
  subsOn=!subsOn;
  closeMenu();
  toast(subsOn?'已显示字幕':'已隐藏字幕 · 按 L 恢复');
}
function lineLimit(idx){
  return clamp(idx,0,Math.max(0,(flow.data?.length||1)-1));
}
function followLyrics(){
  flow.browse=null;flow.drag=null;flow.until=0;
  $('lyrics').classList.remove('browsing','panning');
}
function browseLine(index){
  if(!flow.data)return;
  flow.browse=lineLimit(index);flow.until=performance.now()+2350;
  $('lyrics').classList.add('browsing');
}
function jumpLyric(idx){
  if(!flow.data)return;
  idx=lineLimit(Math.round(idx));
  if(mode==='system'&&loopText&&flow.data[idx])alignLoop(flow.data[idx].start+loopText.delay+.001,loopText.running);
  else if(mode==='file'&&subCurrent&&audio.duration&&flow.data[idx])
    audio.currentTime=clamp(flow.data[idx].start+subCurrent.delay,0,Math.max(0,audio.duration-.025));
  followLyrics();
  flow.index=idx;
  const span=lyricPool.get(idx)?.firstElementChild;
  if(span&&!reduceMotion())span.animate([{scale:.94,opacity:.7},{scale:1.025,offset:.56},{scale:1,opacity:1}],{duration:360,easing:'ease-out'});
}
function initLyricGestures(){
  const area=$('lyrics');
  area.addEventListener('wheel',e=>{
    if(!flow.data||e.ctrlKey||!e.deltaY||selectedPanel)return;
    e.preventDefault();
    const step=e.deltaMode!==0?Math.sign(e.deltaY):clamp(e.deltaY/100,-2,2);
    browseLine((flow.browse??flow.index)+step);
  },{passive:false});
  let skipClick=false;
  area.onpointerdown=e=>{
    if(e.button!==0||!e.isPrimary||!flow.data)return;
    skipClick=false;
    flow.drag={y:e.clientY,base:flow.pos,id:e.pointerId};
  };
  area.onpointermove=e=>{
    const drag=flow.drag;
    if(!drag||drag.id!==e.pointerId)return;
    const dy=drag.y-e.clientY;
    if(!skipClick&&Math.abs(dy)<6)return;
    if(!skipClick){skipClick=true;if(e.isTrusted)area.setPointerCapture(drag.id);area.classList.add('panning')}
    browseLine(drag.base+dy/flow.step);
  };
  const release=e=>{
    if(flow.drag?.id!==e.pointerId)return;
    flow.drag=null;area.classList.remove('panning');
    if(skipClick&&flow.browse!==null){
      browseLine(Math.round(flow.browse));
      setTimeout(()=>{skipClick=false},0);
    }
  };
  area.onpointerup=area.onpointercancel=area.onlostpointercapture=release;
  area.onpointerleave=e=>{if(!area.hasPointerCapture(e.pointerId))release(e)};
  area.onclick=e=>{
    if(skipClick){skipClick=false;return}
    const line=e.target.closest('.lyricLine');
    if(line)jumpLyric(line._key);else followLyrics();
  };
  area.onkeydown=e=>{
    if(e.key==='Enter'){e.preventDefault();jumpLyric(flow.browse??flow.index)}
  };
}
function makeLine(idx,text){
  const el=document.createElement('div');el.className='lyricLine';el._key=idx;
  let [first,...other]=String(text).split('\n'),second=other.join('\n');
  if(prefs.subMode===1)second='';
  else if(prefs.subMode===2){first=second||first;second='';}
  const main=document.createElement('span'),trans=document.createElement('span');
  main.textContent=first;trans.textContent=second;
  el.append(main,trans);el.setAttribute('aria-label',String(text));
  $('lyricStage').append(el);lyricPool.set(idx,el);
  return el;
}
function displayWaterfall(lines,pos,active){
  const center=Math.round(pos),radius=7;
  const from=Math.max(0,center-radius),to=Math.min(lines.length-1,center+radius);
  for(const [idx,el] of lyricPool)if(idx<from||idx>to){el.remove();lyricPool.delete(idx)}
  const nodes=[];
  for(let i=from;i<=to;i++){
    const item=lines[((i%lines.length)+lines.length)%lines.length];
    const el=lyricPool.get(i)||makeLine(i,item.text);
    if(el._stamp!==flow.revision){
      // Fit the main line to the lane, while keeping a bilingual translation at a
      // constant, readable fraction of the base size instead of shrinking it twice.
      const main=el.firstChild.textContent||'',trans=el.lastChild.textContent||'',hasTrans=!!trans.trim();
      const n=Array.from(main).reduce((a,ch)=>a+(ch.charCodeAt(0)<128?.56:1),0);
      const cap=view==='stage'?11.6:view==='veil'?13.2:view==='lyrics'?15.5:12.5;
      const factor=Math.max(hasTrans?.60:.48,Math.min(1,cap/Math.max(1,n),hasTrans?.86:1));
      el.style.fontSize=factor.toFixed(4)+'em';
      if(hasTrans){
        el.lastChild.style.fontSize=(.48/factor).toFixed(4)+'em';
        el.lastChild.style.marginTop='.34em';
      }else{
        el.lastChild.style.fontSize='';el.lastChild.style.marginTop='';
      }
    }
    nodes.push(el);
  }
  // Read layout in one pass. Long lines and translations get their own space.
  for(const el of nodes)if(el._stamp!==flow.revision){
    el._height=el.offsetHeight;el._stamp=flow.revision;
  }
  const samples=nodes.map(el=>{
    const d=el._key-pos;
    const a=Math.abs(d);
    const focus=1/(1+1.68*a*a);
    const s=.72+.28*focus-.032*Math.min(a,5)+.014*d;
    return {el,d,a,s,focus,h:el._height*s};
  });
  let y=0,zero=0;
  for(let i=0;i<samples.length;i++){
    const cur=samples[i],prev=samples[i-1];
    const step=prev?Math.max((cur.h+prev.h)*.5+flow.step*.18,flow.step*(.81+.38*Math.max(cur.focus,prev.focus))):0;
    y+=step;cur.y=y;
    if(cur.d<=0)zero=y;
    else if(prev&&prev.d<0)zero=y-step*cur.d;
  }
  for(const {el,d,a,s,y} of samples){
    const st=el.style;
    const bright=el._key===active;
    const blur=clamp(a*.67+Math.max(0,a-1)*.26,0,5)*prefs.defocus;
    const alpha=(.61*Math.exp(-a*.258)+.39*Math.exp(-a*a*1.9))*clamp((6-a)/1.7);
    st.transform='translate3d(-50%,calc(-50% + '+(y-zero).toFixed(2)+'px),0) scale('+s.toFixed(4)+')';
    st.setProperty('--opacity',(alpha*(active===null&&a<.5?.54:1)).toFixed(3));
    st.setProperty('--soft',blur.toFixed(2)+'px');
    if(el.classList.contains('is-active')!==bright){
      el.classList.toggle('is-active',bright);el.setAttribute('aria-current',bright);
    }
    st.zIndex=String(50-Math.round(a*6));
  }
}
function captionFrame(now=performance.now()){
  const area=$('lyrics'),data=mode==='file'&&subCurrent?lyricLines(subCurrent):mode==='system'?loopText?.lines:null;
  const show=!!(subsOn&&data?.length);
  const needHint=view==='lyrics'&&!show&&mode!=='preview';
  if($('captionHint').hidden===needHint)$('captionHint').hidden=!needHint;
  if(needHint&&$('captionHint').lastChild.textContent!==(data?.length?'显示歌词':'载入歌词'))
    $('captionHint').lastChild.textContent=data?.length?'显示歌词':'载入歌词';
  if(show!==flow.shown){
    flow.shown=show;clearTimeout(flow.hideTimer);area.getAnimations().forEach(a=>{if(!(a instanceof CSSTransition))a.cancel()});
    $('cc').classList.toggle('active',show);$('cc').setAttribute('aria-pressed',show);
    if(show){
      area.hidden=false;
      if(!reduceMotion())area.animate([{opacity:0,translate:'0 2vh'},{opacity:1,translate:'0 0'}],{duration:440,easing:'ease-out'});
    }else flow.hideTimer=setTimeout(()=>{area.hidden=true},reduceMotion()?0:300);
    area.classList.toggle('off',!show);
  }
  if(!show){
    if(flow.data){flow.data=null;followLyrics()}
    return
  }
  let idx,hot;
  {
    const t=mode==='system'?loopTime(now)-loopText.delay:audio.currentTime-subCurrent.delay;
    let lo=0,hi=data.length;
    while(lo<hi){let m=(lo+hi)>>1;if(data[m].start<=t)lo=m+1;else hi=m}
    idx=Math.max(0,lo-1);
    hot=lo>0&&(data[idx].end==null||t<data[idx].end)?idx:null;
  }
  if(flow.data!==data||!lyricPool.size){
    followLyrics();flow.data=data;lyricPool.clear();$('lyricStage').replaceChildren();
    flow.pos=flow.target=idx;flow.duration=0;flow.lastPos=NaN;
  }
  flow.index=idx;
  if(flow.browse!==null&&!flow.drag&&now>=flow.until)followLyrics();
  const target=flow.browse??idx;
  if(flow.target!==target){
    flow.from=flow.pos;flow.start=now;flow.target=target;
    const nextGap=(data[idx+1]?.start??(data[idx].start+2))-data[idx].start;
    flow.duration=flow.browse!==null?(flow.drag?48:245):clamp(nextGap*510,115,640);
    if(Math.abs(flow.from-target)>5.5){
      flow.from=target+Math.sign(flow.from-target)*1.15;flow.duration=350;
      if(!reduceMotion())$('lyricStage').animate([{opacity:.18},{opacity:1}],{duration:320});
    }
    if(reduceMotion())flow.duration=0;
  }
  let u=flow.duration?clamp((now-flow.start)/flow.duration):1;
  const ease=u<.3?u*u/.3:1-(1-u)*(1-u)/.7;
  flow.pos=u>=1?target:flow.from+(target-flow.from)*ease;
  if(flow.lastPos===flow.pos&&flow.hot===hot)return;
  flow.lastPos=flow.pos;flow.hot=hot;
  displayWaterfall(data,flow.pos,hot);
}
