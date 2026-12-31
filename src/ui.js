const icons={
 top:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 12l6-6',
 cc:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2M10 10a2.6 3.2 0 1 0 0 4M18 10a2.6 3.2 0 1 0 0 4',
 lyrics:'M4 6h11M4 11h8M4 16h6M19 10v8.2M19 18.2a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 0 1 4.6 0M19 10l3-1.1v3.2',
 sun:'M12 7.2a4.8 4.8 0 1 0 0 9.6 4.8 4.8 0 0 0 0-9.6M12 .8v2.3M12 20.9v2.3M4.1 4.1l1.65 1.65M18.25 18.25l1.65 1.65M.8 12h2.3M20.9 12h2.3M4.1 19.9l1.65-1.65M18.25 5.75l1.65-1.65',
 moon:'M20.7 15.1A8.65 8.65 0 0 1 8.9 3.3 8.9 8.9 0 1 0 20.7 15.1M17.1 4.1l.55 1.55 1.55.55-1.55.55-.55 1.55-.55-1.55-1.55-.55 1.55-.55z',
panels:'M3 5l5 2v10l-5 2z M21 5l-5 2v10l5 2z M12 7v10',
layers:'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5M2 17l10 5 10-5',
ruler:'M3 7h18v10H3z M7 7v4m5-4v6m5-6v4',
grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
freq:'M3 16v-5m4 8V6m5 15V3m5 15V8m4 7v-4',
box:'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5M12 12v10',
level:'M3 18a10 10 0 1 1 18 0M6 13H4m16 0h-2M7 7l1 1m4-4v2m5 2-4 5 M14 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
down:'M6 9l6 6 6-6',
freeze:'M12 2v20M3.34 7l17.32 10M3.34 17 20.66 7 M9 4l3 3 3-3M9 20l3-3 3 3M3.8 10.5 8 9.4 6.9 5.2m10.2 13.6L16 14.6l4.2-1.1M3.8 13.5 8 14.6l-1.1 4.2M17.1 5.2 16 9.4l4.2 1.1',
settings:'M10 2h4l.7 2.3 2 .9 2.2-1.1 2.4 3-1.45 2 .46 2.09L22 12.6l-.8 3.6-2.6.3-1.5 1.63.08 2.55L13.7 22 12 20.1l-2.3.04L8 21.5 4.8 19.3l.7-2.4-1-1.9-2.4-.77L2 10.6l2.3-1 1-2.1L4.65 5.2 7.7 3.15 9.4 4.4z M15.45 12a3.45 3.45 0 1 0-6.9 0 3.45 3.45 0 1 0 6.9 0',
min:'M5 12h14',max:'M5 5h14v14H5z',restore:'M5 8h11v11H5z M8 8V5h11v11h-3',close:'M5 5l14 14M19 5 5 19',
expand:'M8.5 4H4v4.5M15.5 4H20v4.5M4 15.5V20h4.5M20 15.5V20h-4.5',
shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
orbit:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M4.6 6.9C-4 10 6 17 17 17s4-7 2.4-8M12 3c-6 6-4 15 0 18 5-3 6-13 0-18',
reset:'M3 10a9 9 0 1 1 2.3 8M3 4v6h6',
wave:'M2 12h3l2.5-7 4 15 3.5-16 3 11 1.5-3H22',
heat:'M3 6V4m0 10V9m0 11v-3M7.5 11V4m0 16v-6M12 7V4m0 11v-5m0 10v-2m4.5-6V4m0 16v-5M21 9V4m0 16v-8',
bars:'M3 5h14M3 10h9M3 15h18M3 20h12',
phase:'M12 2v20M2 12h20M18 6C10-2-2 10 6 18s20-4 12-12M6 6l12 12',
balance:'M4 7h16M4 17h16M8 4v6m8 4v6',
trend:'M3 3v18h18M6 15l5-6 4 4 6-8',
sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
copy:'M8 8h12v13H8zM4 16V3h11v2',
folder:'M3 16V5a1 1 0 0 1 1-1h5l3 3h7a1 1 0 0 1 1 1v2M3 19l2.3-8h17l-2.2 8a1.2 1.2 0 0 1-1.2 1H4a1 1 0 0 1-1-1',
prev:'M5 5v14M19 5 8 12l11 7z',next:'M19 5v14M5 5l11 7-11 7z',
play:'M7 4.5a.7.7 0 0 1 1-.6l12 7.4a.8.8 0 0 1 0 1.4L8 20.1a.7.7 0 0 1-1-.6z',
pause:'M6.5 5h3v14h-3zM14.5 5h3v14h-3z',
repeat:'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3',
one:'M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3M11 11l1.5-1v4',
volume:'M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12',
mute:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
list:'M3 5h18M3 11h11M3 17h9M19 17V9l3 1M19 17a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0',
 check:'M4 12l5 5L20 6',sound:'M4 4h16v12H4zM8 20h8M12 16v4',
 shuffle:'M3 7h3.2c5.2 0 6.2 10 11.6 10H21M18 4l3 3-3 3M3 17h3.2c1.9 0 3.3-1.4 4.4-3.1M14.3 8.9C15.5 7.7 16.6 7 18.2 7H21M18 14l3 3-3 3',
 heart:'M12 20.2 4.8 13.3a4.8 4.8 0 0 1 0-6.9 4.9 4.9 0 0 1 7 0l.2.2.2-.2a4.9 4.9 0 0 1 7 0 4.8 4.8 0 0 1 0 6.9z',
 plus:'M12 5v14M5 12h14',trash:'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',edit:'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.2 2',arrow:'M5 12h14M13 6l6 6-6 6',
};
const svg=k=>'<svg class="ico" data-i="'+k+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[k]+'" '+(['play','pause','prev','next'].includes(k)?'fill="currentColor"':'')+'/></svg>';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
all('i[data-i]').forEach(e=>e.outerHTML=svg(e.dataset.i));
const DEFAULT={dark:false,n:8192,floor:90,smoothing:.23,hold:true,span:8,wave:0,plot:0,gain:1.4,lu:0,typeSize:1,defocus:1,auto:true,fps:40,volume:68,
 layout:["spectrum","heat","phase","wave","loudness","bands"],view:'monitor',overlay:false,deck:'spectrum',look:0,subMode:0,rate:1,bg:2,shuffle:false,resume:true,trackInfo:true};
let prefs={...DEFAULT,layout:[...DEFAULT.layout]};
try{prefs={...prefs,...JSON.parse(localStorage.getItem('helios.stage.50')||'{}')}}catch{}
// Older 1.0 previews stored the overlay as its own view; fold it back into the
// monitor home as the optional layer it was always meant to be.
if(prefs.view==='veil'){prefs.view='monitor';prefs.overlay=true}
// Reject an invalid stored scalar before constructing analysis buffers.
for(const [key,values] of Object.entries({n:[2048,4096,8192,16384,32768],plot:[0,1,2],wave:[0,1,2],
  lu:[0,1,2],look:[0,1,2],bg:[0,1,2],subMode:[0,1,2],fps:[20,40,60],floor:[60,90,120],span:[.02,.1,2,4,8,12,20],
  typeSize:[.81,1,1.16],defocus:[0,.55,1],rate:[.75,1,1.25,1.5],gain:[1,1.4,2,4],smoothing:[.55,.23,.08]})){
  if(!values.includes(prefs[key]))prefs[key]=DEFAULT[key];
}
for(const key of ['dark','hold','auto','overlay','shuffle'])if(typeof prefs[key]!=='boolean')prefs[key]=DEFAULT[key];
if(!Number.isFinite(prefs.volume)||prefs.volume<0||prefs.volume>100)prefs.volume=DEFAULT.volume;
function save(){try{localStorage.setItem('helios.stage.50',JSON.stringify(prefs))}catch{}}
const host=window.chrome?.webview;
const send=s=>host?.postMessage(s);
let mode='system',view='',frozen=false,endpoint='',devices=[],info=null,ready=false,problem='',observed=!prefs.auto;
let engine=new Engine(48000,prefs.n),lastData=0,lastStep=0,bootTime=performance.now(),lastRender=0,lastMeter=0,dirty=true;
let toastTimer,anchor=null,resetAnimation=0;
const reduceMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const audio=$('audio'),queue=[];
let ctx,gain,processor,src,trackURL,current=-1,repeat=0,muted=false;
function toast(s){put('toast',s);$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2300)}
function unfreeze(){if(frozen)freeze()}
function freeze(){
  frozen=!frozen;fieldView.dirty=true;document.body.classList.toggle('holding',frozen);$('freeze').classList.toggle('active',frozen);$('freeze').title=(frozen?'继续':'冻结')+'分析  F';
  syncProcessor();
  if(!frozen){lastStep=performance.now();engine.partial=[];engine.hop=0;engine.clearBlock()}
  toast(frozen?'分析已冻结，播放不受影响':'已恢复实时分析');
}
function reset(rate=engine.rate){
  engine=new Engine(rate,prefs.n);dirty=true;lastStep=performance.now();lastData=lastStep;
  syncProcessor();
}
function standby(){
  if(mode==='file'){audio.pause();send('source:'+endpoint)}
  unfreeze();mode='preview';loopText=null;observed=false;
  reset(info?.rate||48000);refreshSource();
}
function system(id=''){
  requestId++;
  loopText=null;endpoint=id;audio.pause();unfreeze();ready=false;problem='';mode='system';observed=true;
  reset(info?.rate||48000);send('source:'+id);refreshSource();
}
function refreshSource(){
  let live=mode==='system',file=mode==='file';
  document.body.classList.toggle('preview',mode==='preview');
  $('standby').hidden=mode!=='preview';
  document.body.classList.toggle('waiting',live&&!ready);
  put('sourceName',live?(problem?'设备离线':ready?'系统音频':'正在连接'):file?'本地播放':'待播放');
  $('source').title=live?(info?.label||'选择系统音频设备'):file?'分析播放器音量调节前的音频':'系统有声音时自动切换 · 选择播放设备';
  if(file&&queue[current]){
    let f=queue[current],meta=typeof metaForFile==='function'?metaForFile(f):{};
    let title=meta.title||f.name.replace(/\.[^\.]+$/,'');
    put('track',title);
    let bits=[];if(meta.artist)bits.push(meta.artist);if(meta.album)bits.push(meta.album);
    bits.push((meta.format||f.name.split('.').pop()).toUpperCase());
    // File properties come from container headers. The AudioWorklet device
    // rate is only the analysis clock; never present it as the file's rate.
    const fileRate=+meta.sampleRate||0;
    bits.push((fileRate>0?(fileRate%1000===0?String(fileRate/1000):(fileRate/1000).toFixed(1)):engine.rate/1000)+' kHz'+(fileRate>0?'':' 分析'));
    if(+meta.bits>0)bits.push(+meta.bits+'-bit');
    bits.push(+meta.channels===1?'单声道':+meta.channels===2?'立体声':+meta.channels>2?meta.channels+' 声道':'实时分析');
    put('format',f._offline?'文件离线 · 请重新扫描曲库':bits.join(' · '));
    document.title=title+' — Helios';
    if(typeof renderTrackCover==='function')renderTrackCover(f);
    if(typeof syncMediaSession==='function')syncMediaSession(title,meta,f);
  }else if(mode==='preview'){
    put('track',queue.length?'播放队列 · '+queue.length+' 首':'未在播放');
    put('format',problem?'系统设备离线，正在重试':'等待系统音频');
    document.title='Helios · 音乐播放器';
    if(typeof renderTrackCover==='function')renderTrackCover(null);
    if(typeof syncMediaSession==='function')syncMediaSession(null);
  }else{
    put('track',info?.label||'系统音频');
    put('format',problem?'设备连接失败 · 自动重试中':info?info.rate/1000+' kHz   ·   '+info.bits+'-bit'+(info.fp?' Float':'')+'   ·   '+(info.channels===2?'Stereo':info.channels===1?'Mono':info.channels+' ch · 前置 L/R'):'正在连接播放设备');
    document.title='Helios · 音乐播放器';
    if(typeof renderTrackCover==='function')renderTrackCover(null);
    if(typeof syncMediaSession==='function')syncMediaSession(null);
  }
  $('track').title=$('track').textContent;
  updatePlayer();
}
function receive(m){
  let now=performance.now();
  if(m.type==='closing'){exitApp();return}
  if(typeof m==='string'){
    if(!m.startsWith('pcm')||!ready||frozen||!['preview','system'].includes(mode))return;
    let j=m.indexOf('|');if(Number(m.substring(3,j))!==info.revision)return;
    let encoded=m.slice(j+1),a;
    if(Uint8Array.fromBase64)a=Uint8Array.fromBase64(encoded);
    else{let s=atob(encoded);a=new Uint8Array(s.length);for(let i=0;i<a.length;i++)a[i]=s.charCodeAt(i)}
    let samples=new Float32Array(a.buffer,a.byteOffset,a.byteLength/4);
    if(!observed||mode==='preview'){
      let audible=false;
      for(let i=0;i<samples.length;i++)if(Math.abs(samples[i])>.00006){audible=true;break}
      if(audible){observed=true;if(mode==='preview'){mode='system';reset(info.rate);refreshSource();}}
      else if(mode==='preview')return;
    }
    engine.feed(samples);lastData=lastStep=now;dirty=true;
  }else if(m.type==='devices')devices=m.items;
  else if(m.type==='ready'){
    ready=true;problem='';info=m;
    if(mode==='system')reset(m.rate);
    refreshSource();
  }else if(m.type==='error'){
    ready=false;problem=m.code;refreshSource();
  }else if(m.type==='max'){
    document.body.classList.toggle('max',m.maximized);
    $('max').innerHTML=svg(m.maximized?'restore':'max');$('max').title=m.maximized?'还原':'最大化';
  }
}
const panText=x=>Math.abs(x)<.005?'居中':(x<0?'L ':'R ')+Math.round(Math.abs(x)*100)+'%';
function numbers(){
  let e=engine,t=e.fft,valid=e.rms>-110;
  put('centroid',t.centroid?Math.round(t.centroid):'—');
  put('rolloff',t.roll?Math.round(t.roll):'—');put('crest',valid?e.crest.toFixed(1):'—');
  put('corr',valid&&e.corr!==null?(e.corr>=0?'+':'')+e.corr.toFixed(2):'—');
  $('corPos').hidden=!valid||e.corr==null;
  $('corPos').style.left=((1+e.corr)*49)+'%';
  put('width',valid?e.width.toFixed(2):'—');put('balance',valid?panText(e.balance):'—');
  let sides=['瞬时','短时','综合'],units=[e.mom,e.short,e.int],j=prefs.lu;
  put('momentary',n1(units[j]));put('short',n1(units[(j+1)%3]));put('integrated',n1(units[(j+2)%3]));put('tp',n1(e.maxTP));
  put('m1Title',sides[(j+1)%3]+' LUFS');put('m2Title',sides[(j+2)%3]+' LUFS');
  if($('detail').clientWidth){
    let rows=[['测量时长',fmtTime(e.total*e.frame/e.rate)],['分析采样率',e.rate/1000+' kHz'],['RMS',n1(e.rms)+' dBFS'],['过载帧数',e.clip],['左声道直流',(100*e.dcL).toFixed(2)+'%'],['右声道直流',(100*e.dcR).toFixed(2)+'%'],['峰均比',valid?n1(e.crest)+' dB':'—'],['峰值响度比',e.int>-100?n1(e.maxTP-e.int)+' LU':'—']];
    if(!$('metrics').children.length)$('metrics').innerHTML=rows.map(([k])=>'<div class="metric"><small>'+k+'</small><b></b></div>').join('');
    all('.metric b').forEach((elt,i)=>elt.textContent=rows[i][1]);
  }
  if(typeof fieldHud==='function')fieldHud();
}
function redraw(){
  if(folded||document.hidden||document.body.classList.contains('field-expanded'))return;
  draw('fftC',spectrum);draw('waveC',waveform);draw('heatC',spectrogram);draw('levelsC',levels);
  draw('phaseC',phase);draw('stereoC',(c,w,h)=>bands(c,w,h,true));draw('bandsC',(c,w,h)=>bands(c,w,h));
  draw('trendC',trend);
}
function frame(now){
  requestAnimationFrame(frame);
  if(exitingUI||document.hidden)return;
  if(typeof atmosphereFrame==='function')atmosphereFrame(now);
  captionFrame(now);
  if(typeof imagingFrame==='function')imagingFrame(now);
  if(!observed&&mode==='system'&&now-bootTime>650&&prefs.auto&&!frozen&&!(typeof aurRestoringSession!=='undefined'&&aurRestoringSession))standby();
  if(!frozen){
    if(mode==='system'&&now-lastData>110){
      let n=Math.min(8,Math.floor((now-lastStep)/25));
      for(let i=0;i<n;i++)engine.feed(new Float32Array(engine.frame*2));
      if(n>0){dirty=true;lastStep+=25*n;if(now-lastStep>250)lastStep=now;}
    }
  }
  if(now-lastRender>=1000/prefs.fps-2&&dirty){
    redraw();dirty=false;lastRender=now;
    put('dominant',engine.fft.main?engine.fft.main.toFixed(1):'—');
  }
  if(now-lastMeter>=90&&!document.hidden){if(!folded)numbers();progress();lastMeter=now;}
}
let menuExit=null;
function closeMenu(instant=false){
  if(anchor&&!['cc','list','hold','downloads','overlayToggle','freeze'].includes(anchor.id))anchor.classList.remove('active');
  if(anchor)anchor.setAttribute('aria-expanded','false');
  if(anchor?.id==='cc')anchor.classList.toggle('active',!!flow.shown);
  anchor=null;document.body.classList.remove('selecting');
  if(menu.hidden)return;
  menu.inert=true;
  const hide=()=>{menu.hidden=true;menu.classList.remove('selectorPanel');menuExit=null};
  if(instant||reduceMotion()){if(menuExit){menuExit.onfinish=null;menuExit.cancel()}hide();return}
  if(menuExit)return;
  menuExit=menu.animate([{opacity:1,scale:1},{opacity:0,scale:.967}],{duration:158,easing:'ease-out'});
  menuExit.onfinish=hide;
}
const menu=$('dialog');
function position(){
  if(!anchor||menu.classList.contains('selectorPanel'))return;
  if(!anchor.isConnected||!anchor.getClientRects().length){closeMenu(true);return}
  let r=anchor.getBoundingClientRect(),h=menu.offsetHeight,w=menu.offsetWidth;
  menu.style.left=clamp(r.right-w,9,innerWidth-w-9)+'px';
  menu.style.top=clamp((r.bottom+h+9>innerHeight&&r.top>h)?r.top-h-7:r.bottom+7,8,innerHeight-h-8)+'px';
}
function openMenu(id,width,builder,force=false){
  let button=$(id),same=anchor===button;
  if(same&&!force){closeMenu();return}
  const resume=same&&force,oldTop=resume?menu.scrollTop:0;
  closeMenu(true);menu.inert=false;
  anchor=button;button.setAttribute('aria-expanded','true');button.classList.add('active');
  for(const anim of menu.getAnimations())anim.cancel();
  menu.replaceChildren();menu.style.width=width+'px';menu.hidden=false;
  builder();
  if(id.startsWith('config-')){menu.classList.add('selectorPanel');document.body.classList.add('selecting');buildSelector()}
  position();menu.scrollTop=oldTop;
  menu.querySelector('details')?.addEventListener('toggle',position);
  if(!reduceMotion()&&!resume)menu.animate([{opacity:0,scale:'.96',translate:'0 6px'},{opacity:1,scale:1,translate:'0 0'}],{duration:242,easing:'cubic-bezier(.18,.85,.2,1)'});
}
function node(tag,html,clazz='',parent=menu){
  let el=document.createElement(tag);el.className=clazz;el.innerHTML=html;parent.append(el);return el;
}
const sep=()=>node('div','','sep');
function opt(text,selected,action,icon=''){
  let b=node('button',(icon?svg(icon):'')+'<span>'+esc(text)+'</span>'+(selected?svg('check'):''),'opt'+(selected?' selected':''));
  b.onclick=()=>{closeMenu();action()};b.title=text;return b;
}
function optionGroup(label,key,choices){
  const line=node('div','','prefLine');
  node('small',label,'',line);let div=node('div','','group',line);div.dataset.key=key;
  for(let [value,name] of choices){
    let b=node('button',name,prefs[key]===value?'selected':'',div);
    b.setAttribute('aria-pressed',prefs[key]===value);
    b.onclick=()=>{
      change(key,value);
      for(const sibling of div.children){
        sibling.classList.toggle('selected',sibling===b);sibling.setAttribute('aria-pressed',sibling===b);
      }
    };
  }
}
function restoreWorkspace(){
  settleSurface();closeMenu(true);
  Object.assign(prefs,DEFAULT,{layout:[...DEFAULT.layout]});
  showView('monitor',{instant:true,force:true});
  change('n',prefs.n);applyAppearance();applyPlaybackRate();volume();
  resetLyricLayout();refreshType();resetAtmosphere();syncOverlayChrome();updatePlayer();
  pulsePanel($('dashboard'));toast('播放器已恢复默认设置');
}
function settings(force=false){
  openMenu('settings',428,()=>{
    node('div','<strong>播放器设置</strong><span>HELIOS　/　01</span>','row prefsTitle');
    optionGroup('外观　T','dark',[[false,'晨雾'],[true,'石墨']]);
    optionGroup('声像显示','look',[[0,'静域'],[1,'等高线'],[2,'粒子']]);
    optionGroup('网格背景','bg',[[2,'流转'],[1,'静帧'],[0,'关闭']]);
    optionGroup('字幕大小','typeSize',[[.81,'小'],[1,'标准'],[1.16,'大']]);
    optionGroup('远处字幕模糊','defocus',[[0,'关闭'],[.55,'轻柔'],[1,'标准']]);
    optionGroup('双语字幕','subMode',[[0,'双语'],[1,'仅原文'],[2,'仅译文']]);
    optionGroup('启动时恢复','resume',[[true,'恢复并暂停'],[false,'不恢复']]);
    opt('忘记手动打开的文件记录',false,()=>{send('files:forget');HeliosLibrary.state.scanned=false;toast('已清除打开记录，保留当前队列和原文件')});
    optionGroup('播放速度','rate',[[.75,'0.75×'],[1,'1×'],[1.25,'1.25×'],[1.5,'1.5×']]);
    optionGroup('频谱平滑','smoothing',[[.55,'快速'],[.23,'标准'],[.08,'平稳']]);
    optionGroup('波形显示增益','gain',[[1,'原始'],[1.4,'1.4 ×'],[2,'2 ×'],[4,'4 ×']]);
    optionGroup('绘图帧率上限','fps',[[20,'20 FPS'],[40,'40 FPS'],[60,'60 FPS']]);
    optionGroup('启动时无声音','auto',[[true,'显示播放入口'],[false,'只显示监测']]);
    opt('首次使用引导',false,()=>{closeMenu(true);setTimeout(()=>window.HeliosTour&&window.HeliosTour.start(true),180)},'orbit');
    sep();opt('恢复默认面板布局',false,()=>{expand(null,true);expandField(false,true);prefs.layout=[...DEFAULT.layout];prefs.deck=prefs.layout[0];arrange();save();pulsePanel($('dashboard'))},'panels');
    opt('恢复默认播放器设置',false,restoreWorkspace,'reset');
    const hotkeys=node('details','<summary>键盘快捷键</summary>','keys');
    node('p','1 监测首页　·　2 纯字幕　·　3 声像分栏　　H　监测 / 纯字幕<br>V　在监测首页叠加 / 收起声像叠影<br>滚轮或拖动浏览歌词，单击跳转，松开后自动跟随<br>↑ / ↓　切换歌词　　L　显示或隐藏字幕<br>Page Up / Down　切换监测窗口 / 放大项<br>F　冻结分析　　R　重新测量　　Esc　返回<br>空格　播放或暂停　　Ctrl + O　打开文件　　M　静音<br>Ctrl + K　搜索曲库　　U　播放队列与歌单　　S　随机播放','',hotkeys);
    opt('测量说明与第三方许可',false,about,'sliders');
  },force);
}
function about(){
  openMenu('settings',355,()=>{
    node('div','<strong>Helios　1.0.4　·　音乐播放器</strong>','row');
    node('p','Helios 是一款本地音乐播放器，支持专辑封面、同步歌词、歌单和实时声音可视化。应用自身不登录、不上传使用数据、不回传遥测；界面运行于系统 Microsoft Edge WebView2 Runtime，运行时自身的更新/诊断策略由系统管理，详见隐私说明。');
    node('p','系统输入通过 WASAPI 读取播放设备的混音。多声道只取前置左右声道，单声道复制到双声道。所有分析均在本机进行。');
    node('p','声像是双声道节目信号的启发式可视化：在频域按短时能量、左右平衡、相关与谐波邻近提取匿名跟踪组（最多 12 组，不是声源数），将峰簇与未入选的残差谱带画在半透明平面上。灰度、淡浓与形态只编码相对强度与统计状态；纵轴是对数频带位置，不代表空间高度或前后距离。');
    node('p','横向为 RMS 平衡估计 b=(RMS_R−RMS_L)/(RMS_R+RMS_L)，不是声像角度或能量百分比；左右相关 ρ 是 400 ms 零延迟、未去均值的归一化相关（频带内为互谱实部的功率加权和），不是双耳 IACC/ITD。去相关 w 是左右散布矩阵短/长轴的均方根比，取值 0–1 无量纲，不是混响或经听感校准的宽度。声像读数用于聆听参考，不能识别真实乐器、数量、方位、距离或三维空间。');
    node('p','系统回环不带歌词时钟。打开本地音乐会自动识别自带歌词：MP3/WAV 的 ID3（USLT、SYLT、TXXX）、FLAC 与 Ogg Vorbis/Opus 评论、MP4/M4A 的 ©lyr；有时间标记的直接同步，无时间的纯文本按曲长自动滚动。同名 LRC、SRT、VTT 外置字幕优先。');
    node('p','响度采用 K 加权，400 ms 瞬时、3 s 短时和双门限综合估计，真峰值使用 4 倍样本插值；这些是接近 ITU-R BS.1770 / EBU R128 思路的实时估计，并非标准符合性认证。冻结时停止累积，切换曲目或来源会重新计量，同一曲内拖动进度保留综合响度历史。');
    node('p','播放器读取音量调节前的双声道 PCM。底栏文件采样率与位深来自容器头；实时频谱使用分析时钟，可能受播放设备重采样影响，不能当作原文件离线计量结果。支持的编码取决于 WebView2 解码器。歌单、按曲歌词偏移与偏好保存在本机浏览器数据目录；下载曲库引用已扫描的本地文件，不复制音频。');
    opt('WebView2 许可',false,()=>openMenu('settings',410,()=>{node('p',esc(license))}),'copy');
    opt('项目许可证 · MIT',false,()=>openMenu('settings',410,()=>{node('p',typeof HELIOS_LICENSE==='string'?HELIOS_LICENSE:'MIT License')}),'check');
    opt('返回设置',false,()=>settings(true));
  },true)
}
function sources(){
  openMenu('source',345,()=>{
    node('small','系统输出 · WASAPI 回环');
    opt('跟随默认播放设备',!endpoint&&['system','preview'].includes(mode),()=>system(),'sound');
    devices.forEach(x=>opt(x.label,endpoint===x.id&&['system','preview'].includes(mode),()=>system(x.id)));
    if(problem)node('p','设备暂时不可用 · '+esc(problem));
    sep();node('small','其他音源');
    opt('本地播放器',mode==='file',()=>current>=0?playFile(current,false):pick(),'list');
    if(mode==='preview')node('p','打开曲库选择歌曲，或直接播放系统声音。');
    if(info&&mode!=='file')node('p',esc(info.label)+'<br>'+info.rate/1000+' kHz　'+info.bits+'-bit'+(info.fp?' Float':'')+'　'+info.channels+' ch');
  });
}
function change(key,val){
  if(key==='dark'){setTheme(val);return}
  prefs[key]=val;save();dirty=true;controls();
  if(key==='typeSize'||key==='defocus')refreshType(true);
  if(key==='subMode'&&typeof resetLyricLayout==='function')resetLyricLayout();
  if(key==='resume'){if(!val){localStorage.removeItem(placeKey);aurRemoveSession()}else snapshotPlayer()}
  if(key==='rate'&&typeof applyPlaybackRate==='function')applyPlaybackRate();
  if(key==='look'&&typeof fieldHud==='function'){fieldHud();fieldPinText()}
  if(key==='bg'&&typeof resetAtmosphere==='function')resetAtmosphere();
  if(key==='n'){
    engine.fft=new FFT(val);engine.mix=engine.fft.mix;
    engine.fft.transform(engine.L,engine.R,engine.idx,engine.rate,prefs.smoothing);
    if(typeof fieldView!=='undefined'){fieldView.engine=null;fieldView.nodes.clear()}
  }
  if(key==='auto'&&!val&&mode==='preview')system(endpoint);
}
const choices={
  plot:[[0,'频谱曲线'],[1,'30 段柱状'],[2,'120 段柱状']],
  fft:[2048,4096,8192,16384,32768].map(n=>[n,'FFT '+n]),
  waveMode:[[0,'立体声'],[1,'左声道'],[2,'右声道']],
  span:[.02,.1,2,4,8,12,20].map(t=>[t,t<1?t*1000+' ms':t+' s']),
  range:[60,90,120].map(v=>[v,'−'+v+' 至 0 dB']),
  luMode:[[0,'瞬时响度'],[1,'短时响度'],[2,'综合响度']]
};
function controls(){
  for(let [id,arr] of Object.entries(choices)){
    let key=({fft:'n',waveMode:'wave',range:'floor',luMode:'lu'})[id]||id;
    if(id==='range')put('floor','−'+prefs.floor);
    else $(id).innerHTML=esc(arr.find(a=>a[0]===prefs[key])[1])+svg('down');
    $(id).onclick=()=>openMenu(id,164,()=>arr.forEach(([v,t])=>opt(t,v===prefs[key],()=>change(key,v))));
  }
  $('hold').classList.toggle('active',prefs.hold);
}
function resetMeter(){
  reset();
  toast('已重置测量和图表历史');
}
function startUI(){
  initPanels();
  $('hold').onclick=()=>change('hold',!prefs.hold);
  $('reMeter').onclick=resetMeter;$('freeze').onclick=freeze;
  $('theme').onclick=e=>setTheme(!requestedDark(),{x:e.clientX||0,y:e.clientY||0});
  $('settings').onclick=()=>settings();$('source').onclick=sources;
  $('export').onclick=async()=>{
    let s='Helios · '+$('sourceName').textContent+' · '+$('track').textContent+'\n'+all('.metric').map(r=>r.children[0].innerText+'  '+r.children[1].innerText).join('\n')+
    '\n瞬时 LUFS  '+n1(engine.mom)+'\n短时 LUFS  '+n1(engine.short)+'\n综合 LUFS  '+n1(engine.int)+'\n最大真峰值 dBTP  '+n1(engine.maxTP);
    try{await navigator.clipboard.writeText(s);toast('统计数据已复制')}catch{toast('无法写入剪贴板')}
  };
  all('.plot canvas').forEach(el=>{
    el.onpointermove=e=>{
      if(!selectedPanel)return;
      if(!['fftC','waveC','heatC','trendC'].includes(el.id))return;
      pointer={id:el.id,x:e.offsetX,y:e.offsetY};dirty=true;
    };
    el.onpointerleave=()=>{pointer={};$('tip').hidden=true;dirty=true};
  });
  document.addEventListener('pointerdown',e=>{if(!menu.contains(e.target)&&!anchor?.contains(e.target))closeMenu()});
  window.onresize=()=>{settleSurface();dirty=true;layoutStage();position()};
  for(let key of ['min','max','close'])$(key).onclick=()=>windowCommand(key);
  let bar=document.querySelector('header'),drag;
  bar.onmousedown=e=>{if(e.button===0&&!e.target.closest('button'))drag=[e.screenX,e.screenY]};
  bar.onmousemove=e=>{if(drag&&e.buttons===1&&Math.hypot(e.screenX-drag[0],e.screenY-drag[1])>4){drag=null;send('drag')}};
  document.addEventListener('mouseup',()=>drag=null);
  bar.ondblclick=e=>{if(!e.target.closest('button'))windowCommand('max')};
  if(host)['w','e','n','nw','ne','s','sw','se'].forEach((dir,i)=>{
    let div=node('div','','resize',document.body),s=div.style;
    s.cursor=dir+'-resize';
    if(dir.includes('w'))s.left=0;if(dir.includes('e'))s.right=0;if(dir.includes('s'))s.bottom=0;if(dir.includes('n'))s.top=0;
    s.width=dir.length>1?'8px':i<2?'5px':'100%';s.height=dir.length>1?'8px':i<2?'100%':'5px';
    div.onmousedown=e=>{if(e.button===0)send('resize:'+(i+1))};
  });
  document.onkeydown=e=>{
    if(e.defaultPrevented||e.isComposing)return;
    if(aurPlaylist.open||window.HeliosLibrary?.state.open){
      if(e.code==='KeyU'&&aurPlaylist.open&&!e.target.matches?.('input,textarea')&&!e.repeat&&!e.ctrlKey&&!e.altKey)closeCollection();
      return;
    }
    if(e.key==='Escape'){if(anchor)closeMenu();else if(document.body.classList.contains('field-expanded'))expandField(false);else if(selectedPanel)expand(null);else if(flow.browse!==null)followLyrics();else if(requestedPage()==='lyrics')showView(readerOrigin);return}
    if(e.ctrlKey&&e.code==='KeyO'){e.preventDefault();pick();return}
    if(e.target.matches?.('input,textarea,[contenteditable]'))return;
    if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    if(e.code==='KeyT'){change('dark',!requestedDark());return}
    if(e.code==='KeyP'&&mode==='system'&&loopText){closeMenu();pauseLoop();return}
    if(e.code==='KeyL'){toggleLyrics();return}
    if(e.code==='KeyH'){showView(requestedPage()==='lyrics'?'monitor':'lyrics');return}
    if(e.code==='Digit1'){showView('monitor');return}
    if(e.code==='Digit2'){showView('lyrics');return}
    if(e.code==='Digit3'){showView('stage');return}
    if(e.code==='KeyV'&&typeof toggleOverlay==='function'){toggleOverlay();return}
    if(e.code==='KeyU'&&typeof toggleCollection==='function'){toggleCollection();return}
    if(e.code==='KeyS'&&typeof toggleShuffle==='function'){toggleShuffle();return}
    if(document.body.classList.contains('field-expanded')&&['ArrowUp','ArrowDown','PageUp','PageDown'].includes(e.code))return;
    if(view==='stage'&&!selectedPanel&&!anchor&&['PageUp','PageDown'].includes(e.code)&&typeof cycleDeck==='function'){e.preventDefault();cycleDeck(e.code==='PageUp'?-1:1);return}
    if(!selectedPanel&&!anchor&&e.target.tagName!=='INPUT'&&['ArrowUp','ArrowDown'].includes(e.code)&&flow.data){e.preventDefault();jumpLyric(flow.index+(e.code==='ArrowUp'?-1:1));return}
    if(e.key==='Tab')return;
    if(e.code==='Space'){e.preventDefault();$('play').click()}
    else if(e.code==='KeyF')freeze();
    else if(e.code==='KeyR')resetMeter();
    else if(e.code==='KeyM')$('volumeIcon').click();
    else if(e.target.tagName!=='INPUT'&&mode==='file'&&['ArrowRight','ArrowLeft'].includes(e.code))audio.currentTime=clamp(audio.currentTime+(e.code==='ArrowRight'?5:-5),0,audio.duration||0);
  };
  artwork();initPlayer();initCaptions();applyAppearance();showView(prefs.view||'monitor',{instant:true});controls();initTerminal();refreshSource();
  host?.addEventListener('message',e=>receive(e.data));
  requestAnimationFrame(frame);send('init');
  $('browseHelios').onclick=()=>HeliosLibrary.openLibrary();
  $('openHelios').onclick=pick;
  if(!host)standby();
}
