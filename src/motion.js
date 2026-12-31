// A WebView transition's update callback can run even after skipTransition().
// Keep one owner. A new action supersedes an uncommitted action of its own kind,
// but commits a pending action of another kind (switching page and theme together).
let pageMotion=null,surface=null,readerOrigin='monitor';
const requestedPage=()=>pageMotion?.value??view;
const requestedDark=()=>surface?.kind==='theme'?surface.value:prefs.dark;
function restoreSurface(t){
  if(surface!==t)return;
  surface=null;
  if(t.kind==='theme'){
    window.__themeVT=null;document.documentElement.classList.remove('theme-vt');
  }
}
function settleSurface(kind){
  if(pageMotion)finishPageMotion(pageMotion,kind!=='page');
  const t=surface;if(!t)return;
  try{
    if(t.kind!==kind)t.commit();
    t.vt?.skipTransition();
  }finally{restoreSurface(t)}
}
function transitionSurface(kind,value,update){
  const job={kind,value,applied:false};
  surface=job;
  job.commit=()=>{
    if(surface!==job||job.applied)return;
    job.applied=true;update();
  };
  try{
    const vt=job.vt=document.startViewTransition(job.commit);
    window.__themeVT=vt;
    // A superseded transition rejects ready even if its update succeeded.
    vt.ready.catch(err=>{if(err.name!=='AbortError')console.warn('Transition',err)});
    vt.updateCallbackDone.catch(err=>console.error('Scene commit',err));
    vt.finished.then(()=>restoreSurface(job),()=>restoreSurface(job));
  }catch(err){
    try{job.commit()}finally{restoreSurface(job)}
  }
}
let exitingUI=false;
const easing='cubic-bezier(.19,.81,.21,1)';
function pulsePanel(el){
  if(el&&!reduceMotion())el.animate([{opacity:.3,filter:'blur(4px)',scale:.965},{opacity:1,filter:'none',scale:1}],{duration:390,easing});
}
function initFeedback(){
  const activeKeys=new WeakMap();
  function press(b,x,y){
    if(!b||b.disabled||reduceMotion())return;
    const icon=b.querySelector('svg')||b;
    activeKeys.get(b)?.cancel();
    activeKeys.set(b,icon.animate([{scale:.87},{scale:1.041,offset:.53},{scale:1}],{duration:250,easing}));
    if(x||y){
      const pulse=document.createElement('i');
      pulse.className='inkPulse';
      pulse.style.cssText='left:'+x+'px;top:'+y+'px;color:'+getComputedStyle(b).color;
      document.body.append(pulse);pulse.onanimationend=()=>pulse.remove();
      setTimeout(()=>pulse.remove(),480);
    }
  }
  document.addEventListener('click',e=>press(e.target.closest?.('button,input[type=range]'),e.clientX,e.clientY),true);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)return;
    lastStep=performance.now();dirty=true;
    if(!reduceMotion())document.body.animate([{opacity:.46},{opacity:1}],{duration:215,easing});
  });
  audio.addEventListener('play',()=>press($('play')));
  audio.addEventListener('pause',()=>press($('play')));
}
function windowCommand(key){
  if(exitingUI)return;
  if(reduceMotion()||key==='close'){send(key);return}
  if(key==='max'){
    send(key);$('dashboard').animate([{opacity:.65,scale:.993},{opacity:1,scale:1}],{duration:270,easing});return;
  }
  const a=document.body.animate([{opacity:1,scale:1,translate:'0 0'},{opacity:.28,scale:.958,translate:'0 2.1vh'}],{duration:154,easing:'ease-in'});
  a.onfinish=()=>send(key);
}
function playViewSweep(old,next){
  const sweep=$('sceneSweep');if(!sweep||reduceMotion())return;
  const dir=viewOrder.indexOf(next)>=viewOrder.indexOf(old)?1:-1;
  sweep.getAnimations().forEach(a=>a.cancel());
  sweep.animate([
    {opacity:0,transform:'translateX('+(dir>0?-4:102)+'vw)',offset:0},
    {opacity:.44,transform:'translateX('+(dir>0?34:64)+'vw)',offset:.42},
    {opacity:0,transform:'translateX('+(dir>0?102:-4)+'vw)',offset:1}
  ],{duration:458,easing:'cubic-bezier(.33,1,.68,1)'});
}
// Keep glass in the live compositing tree. A named snapshot of a backdrop-filter
// can outlive the card in WebView2. Only the global theme uses a snapshot.
function measureLane(){
  const lane=$('lyricStage'),r=lane.getBoundingClientRect();
  if(!r.width||!flow.shown)return null;
  return {x:r.left+r.width/2,y:r.top+r.height/2,size:parseFloat(getComputedStyle($('lyrics')).fontSize)*r.width/Math.max(1,lane.offsetWidth)};
}
let laneTracks=[];
function returnLane(from,ms=310){
  const lane=$('lyricStage');
  laneTracks.forEach(a=>a.cancel());laneTracks=[];
  lane.getAnimations().forEach(a=>a.cancel());
  const to=measureLane();if(!from||!to||!to.size)return laneTracks;
  const dx=from.x-to.x,dy=from.y-to.y,ratio=from.size/to.size;
  const timing={duration:ms,easing:'cubic-bezier(.2,.76,.22,1)'};
  // The mask must follow the lyric lane horizontally, otherwise the leading
  // characters clip against the destination column during split transitions.
  if(Math.abs(dx)+Math.abs(dy)>=1)laneTracks.push($('lyrics').animate([{translate:dx+'px '+dy+'px'},{translate:'0 0'}],timing));
  if(Math.abs(ratio-1)>.003)laneTracks.push(lane.animate([{scale:ratio},{scale:1}],timing));
  return laneTracks;
}
function finishPageMotion(job,commit){
  if(pageMotion!==job)return;
  pageMotion=null;
  job.tracks.forEach(a=>a.cancel());
  if(commit&&!job.applied)job.apply();
  document.body.classList.remove('page-motion');
  $('sceneSweep').getAnimations().forEach(a=>a.cancel());
}
function beginPageMotion(old,next,apply,from,interrupted){
  const job=pageMotion={value:next,apply,applied:false,tracks:[]};
  const body=document.body,field=$('fieldLayer'),dash=$('dashboard');
  body.classList.add('page-motion');
  syncViewChrome(next);playViewSweep(old,next);
  const run=(el,start,end,duration,delay=0,out=false)=>{
    const a=el.animate([start,end],{duration,delay,easing:out?'cubic-bezier(.3,0,.6,1)':'cubic-bezier(.18,.77,.23,1)',fill:'both'});
    job.tracks.push(a);
  };
  const move=(enter)=>{
    const gap=enter?26:18;
    const slide=(el,x,y,n=0)=>{
      const away={translate:x+'px '+y+'px',opacity:0},at={translate:'0 0',opacity:1};
      run(el,enter?away:at,enter?at:away,enter?282:112,enter?n*19:0,!enter);
    };
    if(view==='stage')slide(dash,-gap,0);
    if(view==='monitor')for(const card of all('#dashboard article:not([hidden])')){
      slide(card,card.dataset.side==='left'?-gap:gap,0,Number(card.dataset.position-1)%3);
    }
    if(field.getClientRects().length)slide(field,view==='stage'?-gap:0,view==='stage'?0:10,1);
  };
  const done=()=>Promise.all(job.tracks.map(a=>a.finished.catch(()=>{})));
  const enter=()=>{
    if(pageMotion!==job)return;
    job.tracks.splice(0).forEach(a=>a.cancel());
    job.applied=true;apply();
    if(pageMotion!==job)return;
    const travel=returnLane(from,old==='lyrics'?366:328);
    job.tracks.push(...travel);
    move(true);
    done().then(()=>finishPageMotion(job,false));
  };
  if(old==='lyrics'||interrupted){enter();return}
  move(false);done().then(enter);
}
function outro(){
  const run=(el,frames,duration,delay=0)=>{
    if(!el||el.hidden)return;
    el.animate(frames,{duration,delay,easing:'cubic-bezier(.47,0,.62,.96)',fill:'forwards'});
  };
  document.body.classList.add('exiting');
  for(const el of all('article:not([hidden])')){
    const dir=el.dataset.side==='left'?-1:1;
    run(el,[{translate:'0 0'},{translate:dir*6+'vw 0',scale:.925,opacity:0}],248,Math.abs(+el.style.getPropertyValue('--row'))*36);
  }
  run($('standby'),[{opacity:1},{opacity:0,scale:.96}],210);
  run($('lyrics'),[{scale:1},{scale:.954,filter:'blur(8px)',opacity:0}],282);
  run(document.querySelector('header'),[{translate:'0 0'},{translate:'0 -100%',opacity:0}],247,42);
  run(document.querySelector('footer'),[{translate:'0 0'},{translate:'0 100%',opacity:0}],247,42);
  for(const el of all('#dialog,#tip,#toast,#shade,#fileRail,#entry,#drop,#fieldLayer,#deckBar,#libraryPanel,#libraryVeil,#collectionPanel,#collectionVeil'))run(el,[{}, {opacity:0}],172);
  run($('stage'),[{opacity:1},{opacity:0}],238,120);
}
function exitApp(){
  if(exitingUI)return;exitingUI=true;settleSurface();snapshotPlayer();
  if(reduceMotion()){send('closed');return}
  outro();
  setTimeout(()=>send('closed'),387);
}
