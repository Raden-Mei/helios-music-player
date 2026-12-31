// Helios 1.0 · live sound-image field.
// The stereo tracker (mix.js) produces stable, anonymous partial groups.  This
// renderer gives each group a quiet pastel "静域" anchored in a neutral field:
// x follows pan balance with a centre dead-band, y follows spectral height,
// opacity follows level/coherence and a restrained scale follows state.
const fieldLookNames=['静域','等高线','声像粒子'];
const fieldView={
  inited:false, canvas:null, ctx:null, w:0, h:0, dpr:1, nodes:new Map(),
  hover:-1, pinned:-1, phase:0, last:0, lastDraw:0, hudAt:0, engine:null,
  drawOrder:[], flat:0, dirty:true, draws:0
};
const fieldSoftStep=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)};
const fieldMixHeight=oct=>1.389+1.275*clamp((oct-Math.log2(29))/Math.log2(17600/29));
// One geometry for both the plotted regions and the engraved coordinates:
// x is stereo balance (dead-band around centre) and y is log-frequency height.
// They are a two-dimensional reading aid, not source localisation.
const fieldPanX=balance=>Math.sign(balance)*Math.pow(Math.max(0,Math.abs(balance)-.055)/.945,.88)*1.2;
const fieldScreenX=(x,W)=>W*.5+(x/1.2)*W*.42;
const fieldScreenY=(y,H)=>H*.5-((y-2.03)/.60)*H*.30;
const fieldFreqY=(f,H)=>fieldScreenY(fieldMixHeight(Math.log2(f)),H);
const fieldFreqTicks=[[50,'50'],[200,'200'],[1000,'1k'],[5000,'5k'],[17600,'17.6k']];
const fieldBalanceTicks=[[-1,'L 100%'],[-.5,'L 50%'],[0,'C 0'],[.5,'R 50%'],[1,'R 100%']];

function fieldTint(f,bed,dark){
  let rgb=f<115?[.42,.46,.55]:f<270?[.27,.49,.88]:f<630?[.20,.77,.72]:
      f<1250?[.97,.47,.37]:f<2600?[.98,.73,.24]:f<5200?[.54,.45,.92]:[.30,.78,.94];
  if(bed&&f>=115&&f<5200)rgb=[.32,.66,.82];
  // Night is strictly monochrome: groups become translucent graphite / paper
  // membranes, with level carried only by luminance, opacity and scale.
  if(dark){const g=Math.round(190+55*clamp(Math.log2(Math.max(45,f)/45)/9.8));const v=bed?g-14:g;return [v,v,v]}
  return rgb.map(v=>Math.round(255*clamp(v*.90+.055)));
}
function fieldShape(t){
  const level=clamp((t.dB+72)/60),amount=level**.74;
  const spread=t.width,extent=clamp(t.span*.88),pulse=1+.105*t.attack;
  const room=1-.42*Math.abs(t.balance);
  const centre=1-fieldSoftStep(.055,.21,Math.abs(t.balance));
  const x=fieldPanX(t.balance);
  const y=fieldMixHeight(t.height),z=t.depth;
  const high=clamp((t.height-9)/3.4),low=clamp((7.66-t.height)/1.7);
  let rx=(.087+amount*(.202+.525*spread+.19*extent+.112*low+.11*high))*room;
  let ry=(.061+amount*(.184+.245*extent))*(1-.36*spread)*(1-.29*high);
  if(t.bed){rx=(.24+.63*spread+.18*extent)*(.59+.54*amount)*room;ry=.04+amount*(.074+.18*extent)}
  else if(t.phaseState==='opposed'){rx=Math.max(rx,.175+amount*.12);ry=Math.max(ry,.14+amount*.09)}
  // Centre dead-band: jitter inside ±0.055 never wanders off the anchored centre.
  const coherence=t.corr===null?.62:t.bed?.46:(t.corr+1)*.5;
  let opacity=.235+.37*level+.20*coherence+.075*clamp(t.attack)+.065*centre-.15*spread;
  if(t.bed)opacity-=.07;
  opacity=clamp(opacity,.22,.95);
  const stateScale=clamp(.79+.21*level+.105*opacity-.11*spread+.03*centre,.78,1.14);
  const zoom=pulse*(.995+.005*stateScale);
  const regionRx=rx*zoom*1.4*stateScale*(t.bed?1.07:1);
  const regionRy=ry*zoom*1.14*stateScale*(t.bed?.94:1);
  return {x,y,z,rx,ry,level,regionRx,regionRy,opacity,center:centre,stateScale,spread};
}
function fieldEllipse(c,rx,ry,seed,phase,wob=0){
  const n=72;
  for(let i=0;i<=n;i++){
    const a=i/n*TAU;
    const k=1+wob*(.58*Math.sin(a*3+seed+phase*.72)+.29*Math.sin(a*5-seed*.62-phase*.41)+.16*Math.sin(a*7+seed*1.71+phase*.23));
    const x=Math.cos(a)*rx*k,y=Math.sin(a)*ry*k;
    if(i===0)c.moveTo(x,y);else c.lineTo(x,y);
  }
  c.closePath();
}
function fieldRgba(rgb,a){return 'rgba('+rgb[0]+','+rgb[1]+','+rgb[2]+','+clamp(a,0,1).toFixed(3)+')'}
function fieldMixRgb(rgb,target,amount){return [0,1,2].map(i=>Math.round(rgb[i]+(target[i]-rgb[i])*amount))}
function fieldDots(id){
  let s=(Math.imul(id,9301)+49297)>>>0;const out=[];
  const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
  for(let i=0;i<54;i++){
    out.push({r:Math.sqrt(rnd())*.92,a:rnd()*TAU,v:(rnd()-.5)*.35,size:.65+rnd()*1.65,light:.25+rnd()*.75});
  }
  return out;
}
function initImaging(){
  if(fieldView.inited)return;
  const cv=$('imagingC');if(!cv)return;
  fieldView.canvas=cv;fieldView.ctx=cv.getContext('2d');fieldView.inited=true;
  cv.addEventListener('pointermove',e=>{
    if(view!=='stage'||selectedPanel)return;
    const hit=fieldHit(e.offsetX,e.offsetY);
    if(hit!==fieldView.hover){fieldView.hover=hit;cv.style.cursor=hit>=0?'pointer':'default';fieldPinText()}
  });
  cv.addEventListener('pointerleave',()=>{if(fieldView.hover>=0){fieldView.hover=-1;cv.style.cursor='default';fieldPinText()}});
  cv.addEventListener('click',e=>{
    if(view!=='stage'||selectedPanel)return;
    const hit=fieldHit(e.offsetX,e.offsetY);
    fieldView.pinned=hit>=0&&hit===fieldView.pinned?-1:hit;
    if(!reduceMotion())$('fieldLayer').animate([{filter:'brightness(1.03)'},{filter:'none'}],{duration:340,easing});
    fieldPinText();
  });
  const look=$('fieldLook');
  if(look)look.onclick=()=>openMenu('fieldLook',172,()=>{
    node('small','声像显示　·　静域为默认');
    fieldLookNames.forEach((label,i)=>opt(label,prefs.look===i,()=>change('look',i)));
    sep();node('p','静域：静态椭圆边界，只让不透明度与尺度随声音呼吸。\n等高线：同一组数据的细线读法。\n声像粒子：同一组数据的点云读法。');
  });
  const ex=$('fieldExpand');if(ex)ex.onclick=e=>{e.stopPropagation();expandField()};
  const layer=$('fieldLayer'),head=layer.querySelector('.fieldHeading');
  layer.addEventListener('pointerenter',()=>{if(view==='stage')layer.classList.add('over')});
  layer.addEventListener('pointerleave',()=>layer.classList.remove('over'));
  if(head)head.addEventListener('click',e=>{if(!e.target.closest('button')&&view==='stage'&&!selectedPanel&&!document.body.classList.contains('field-expanded'))expandField()});
  fieldView.w=0;
}
function expandField(on,instant=false){
  if(!instant&&pageMotion)settleSurface();
  const layer=$('fieldLayer');if(!layer)return;
  const expanded=document.body.classList.contains('field-expanded'),target=typeof on==='boolean'?on:!expanded;
  if(target===expanded)return;
  if(target){
    if(selectedPanel)expand(null);
    closeMenu();pointer={};$('tip').hidden=true;
  }
  const from=layer.getBoundingClientRect();layer.getAnimations().forEach(a=>a.cancel());layer.classList.remove('over');
  document.body.classList.toggle('field-expanded',target);layer.classList.toggle('zoom',target);
  const btn=$('fieldExpand');if(btn){btn.innerHTML=svg(target?'shrink':'expand');btn.title=target?'返回监测 · Esc':'聚焦声像';btn.setAttribute('aria-label',btn.title)}
  if(target){$('dashboard').inert=true;$('lyrics').inert=true}
  else if(view==='stage'){$('dashboard').inert=false;$('lyrics').inert=!!selectedPanel}
  fieldView.w=0;fieldView.dirty=true;
  if(!instant&&!reduceMotion()){
    const to=layer.getBoundingClientRect();
    if(from.width&&to.width&&from.height&&to.height)layer.animate([
      {translate:(from.left-to.left)+'px '+(from.top-to.top)+'px',scale:(from.width/to.width)+' '+(from.height/to.height),opacity:.84,transformOrigin:'top left'},
      {translate:'0 0',scale:'1 1',opacity:1,transformOrigin:'top left'}
    ],{duration:target?410:320,easing});
  }
}
function fieldHit(x,y){
  // A pinned region keeps priority while the pointer is inside it, so clicking
  // the same spot again reliably releases the lock even when audio moved layers.
  if(fieldView.pinned>=0){
    const p=fieldView.nodes.get(fieldView.pinned);
    if(p&&p.alpha>=.08){const dx=(x-p.x)/Math.max(1,p.rx),dy=(y-p.y)/Math.max(1,p.ry);if(dx*dx+dy*dy<=1.02)return p.id}
  }
  const order=fieldView.drawOrder;
  for(let i=order.length-1;i>=0;i--){
    const n=order[i];if(!n||n.alpha<.08)continue;
    const dx=(x-n.x)/Math.max(1,n.rx),dy=(y-n.y)/Math.max(1,n.ry);
    if(dx*dx+dy*dy<=1.02)return n.id;
  }
  return -1;
}
function fieldDisplayFreq(f){return f>=1000?(f/1000).toFixed(2)+' kHz':Math.round(f)+' Hz'}
function fieldNote(t,shape){
  const type=t.bed?'残差谱带':t.peaks>1?'峰簇 · '+t.peaks+' 个谱峰':'谱峰';
  const phase=t.phaseState==='opposed'?'  ·  强负相关':t.phaseState==='wide'?'  ·  低相关（斜纹）':'';
  const freq=t.bed?fieldDisplayFreq(2**t.height)+' 重心':fieldDisplayFreq(t.root);
  const zone=shape.center>.62?'中心静域':shape.center>.22?'中心过渡区':'侧向声像区';
  return {type,phase,freq,zone};
}
function fieldPinText(refresh=false){
  if(!refresh)fieldView.dirty=true;
  const tip=$('fieldPin');if(!tip)return;
  const active=fieldView.pinned>=0?fieldView.pinned:fieldView.hover;
  const n=active>=0?fieldView.nodes.get(active):null;
  if(!n||!n.t||view!=='stage'){tip.hidden=true;$('fieldLayer')?.classList.remove('locked');return}
  const note=fieldNote(n.t,n.shape);
  tip.innerHTML='<div class="pinHead"><b>'+esc(note.freq)+'</b><i>'+esc(note.type+note.phase)+'</i></div>'+
    '<div class="pinGrid"><span><small>显示区段</small><strong>'+note.zone+'</strong></span>'+
    '<span><small>RMS 平衡</small><strong>'+panText(n.t.balance)+'</strong></span>'+
    '<span><small>组电平 · 平均声道</small><strong>'+n1(n.t.dB)+' dBFS</strong></span>'+
    '<span><small>去相关 w</small><strong>'+(+n.t.width).toFixed(2)+'</strong></span>'+
    '<span><small>频带相关 ρ</small><strong>'+(n.t.corr===null?'—':n.t.corr.toFixed(2))+'</strong></span></div>'+
    '<div class="pinFoot">'+(fieldView.pinned>=0?'已锁定 · 再次点击画面或该区域解除':'点击区域锁定读数')+'</div>';
  tip.hidden=false;
  const layer=$('fieldLayer'),cr=fieldView.canvas.getBoundingClientRect(),lr=layer.getBoundingClientRect();
  const ox=cr.left-lr.left,oy=cr.top-lr.top,LW=layer.clientWidth,LH=layer.clientHeight;
  const tw=tip.offsetWidth,th=tip.offsetHeight;
  let tx=clamp(ox+n.x+18,8,Math.max(8,LW-tw-8)),ty=oy+n.y-th-14;
  if(ty<8)ty=clamp(oy+n.y+18,8,Math.max(8,LH-th-8));
  ty=clamp(ty,8,Math.max(8,LH-th-8));
  tip.style.transform='translate3d('+tx+'px,'+ty+'px,0)';
  $('fieldLayer').classList.toggle('locked',fieldView.pinned>=0);
  if(!refresh&&!reduceMotion())tip.animate([{opacity:0,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:190,easing});
}
function fieldHud(){
  const countEl=$('fieldCount');
  if(countEl)put('fieldCount',String(engine.mix?.objects?.length||0));
  const lookEl=$('fieldLook');if(lookEl&&lookEl.dataset.look!==String(prefs.look)){lookEl.dataset.look=prefs.look;lookEl.innerHTML=esc(fieldLookNames[prefs.look]||'静域')+svg('down')}
  const note=$('fieldModeLabel');if(note)put('fieldModeLabel',(prefs.dark?'NIGHT':'DAY')+' / '+['DIFFUSE','CONTOUR','PARTICLE'][prefs.look||0]);
}

// Quiet engraved coordinates for the stage field. Balance sits along the foot
// and log-frequency runs up the right-hand gauge, both evaluated through the
// same mapping as the regions. Drawn before the regions so data always stays
// on top; ink is the existing graphite/paper grey (never a new hue).
function fieldAxes(c,W,H,ink){
  const wordCol='rgba('+ink+',.35)',valueCol='rgba('+ink+',.46)',tickCol='rgba('+ink+',.28)';
  // Same family and weight as the original corner captions; only the focused,
  // wide field earns one extra step of size so the scale stays readable.
  const fs=W>=820?10.5:9;
  c.font='600 '+fs+'px Bahnschrift, Segoe UI, sans-serif';c.textBaseline='middle';
  // Qualitative height zones, anchored at a decade each on the frequency map.
  c.textAlign='left';c.fillStyle=wordCol;
  c.fillText('HIGH',10,fieldFreqY(10000,H));
  c.fillText('MID',10,fieldFreqY(1000,H));
  c.fillText('LOW',10,fieldFreqY(100,H));
  // Calibrated frequency ticks on the right edge, in Hz.
  c.textAlign='right';c.fillStyle=valueCol;c.fillText('Hz',W-10,10);
  c.fillStyle=tickCol;
  for(const [f] of fieldFreqTicks)c.fillRect(W-16,fieldFreqY(f,H),5,1);
  c.fillStyle=valueCol;
  for(const [f,label] of fieldFreqTicks){
    c.fillText(label,W-24,fieldFreqY(f,H));
  }
  // Stereo balance along the foot: sign follows panText (negative = left).
  c.fillStyle=tickCol;
  for(const [b] of fieldBalanceTicks)c.fillRect(Math.round(fieldScreenX(fieldPanX(b),W)),H-16,1,4);
  c.textAlign='center';c.fillStyle=valueCol;
  for(const [b,label] of fieldBalanceTicks)c.fillText(label,fieldScreenX(fieldPanX(b),W),H-7);
  c.textAlign='left';
}

function fieldResize(force=false){
  const cv=fieldView.canvas;if(!cv)return;
  const r={width:cv.clientWidth||cv.offsetWidth,height:cv.clientHeight||cv.offsetHeight};if(r.width<8||r.height<8)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(force||Math.abs(r.width-fieldView.w)>.5||Math.abs(r.height-fieldView.h)>.5||fieldView.dpr!==dpr){
    fieldView.w=r.width;fieldView.h=r.height;fieldView.dpr=dpr;
    cv.width=Math.round(r.width*dpr);cv.height=Math.round(r.height*dpr);
    fieldView.ctx.setTransform(dpr,0,0,dpr,0,0);
    fieldView.dirty=true;
  }
}

function imagingFrame(now){
  if(!fieldView.inited)return;
  if(!trackImage||selectedPanel||document.hidden)return;
  const overlay=view==='monitor';
  const paused=frozen||(mode==='file'&&audio.paused);
  const reduced=reduceMotion();
  if(!fieldView.dirty&&fieldView.engine===engine&&fieldView.pow===prefs.look&&fieldView.dpr===Math.min(2,devicePixelRatio)){
    if(paused||now-fieldView.lastDraw<1000/prefs.fps-.8)return;
  }
  fieldResize();
  const W=fieldView.w,H=fieldView.h;if(W<8||H<8)return;
  const dt=clamp((now-(fieldView.last||now-30))/1000,0,.08);fieldView.last=now;
  if(fieldView.engine!==engine||fieldView.pow!==prefs.look){
    if(fieldView.engine!==engine){fieldView.nodes.clear();fieldView.hover=fieldView.pinned=-1;fieldView.phase=0;if($('fieldPin')&&!$('fieldPin').hidden)fieldPinText()}
    fieldView.engine=engine;fieldView.pow=prefs.look;fieldView.dirty=true;
  }
  const mix=engine.mix;
  if(!mix)return;
  const live=new Set();
  for(const t of mix.objects){
    live.add(t.id);
    let n=fieldView.nodes.get(t.id);
    if(!n){
      n={id:t.id,x:0,y:H*.5,rx:1,ry:1,opacity:0,target:null,shape:null,color:null,phase:t.id*2.39996,focus:0,fade:0,spawn:true,dots:fieldDots(t.id),age:0};
      const s=fieldShape(t),col=fieldTint(2**t.height,t.bed,prefs.dark);
      n.x=fieldScreenX(s.x,W);n.y=fieldScreenY(s.y,H);
      n.color=col;n.rx=1;n.ry=1;fieldView.nodes.set(t.id,n);
    }
    n.t=t;n.shape=fieldShape(t);n.targetColor=fieldTint(2**t.height,t.bed,prefs.dark);n.age++;
  }
  const activeId=fieldView.pinned>=0?fieldView.pinned:fieldView.hover;
  const glide=reduced||paused||fieldView.dirty?1:1-Math.exp(-dt*11.5);
  for(const [id,n] of fieldView.nodes){
    if(!live.has(id)||!n.t){n.fade+=glide*(0-n.fade);n.opacity+=glide*(0-n.opacity);if(n.fade<.012&&n.opacity<.012)fieldView.nodes.delete(id);continue}
    const t=n.t,s=n.shape;
    const tx=fieldScreenX(s.x,W);
    const ty=fieldScreenY(s.y,H);
    const unit=Math.min(W,H*1.55)*(overlay?.225:.30);
    const rx=Math.max(7,s.regionRx*unit),ry=Math.max(5,s.regionRy*unit*.84);
    const fadeTarget=clamp(t.fade*1.12,0,1);
    const opTarget=clamp(s.opacity*(t.bed?.74:.94)*(overlay?.82:1),0,1);
    n.x+=(tx-n.x)*glide;n.y+=(ty-n.y)*glide;n.rx+=(rx-n.rx)*glide;n.ry+=(ry-n.ry)*glide;
    n.fade+=(fadeTarget-n.fade)*glide;n.opacity+=(opTarget-n.opacity)*glide;
    if(!n.color)n.color=n.targetColor.slice();else for(let i=0;i<3;i++)n.color[i]+=(paused||fieldView.dirty?1:glide*.38)*(n.targetColor[i]-n.color[i]);
    const ft=(activeId===id?1:0);n.focus+=(ft-n.focus)*Math.min(1,glide*1.5);
    if(!paused&&!reduced)n.phase+=dt*(.28+1.15*s.level);
    n.shape=s;n.t=t;
  }

  const c=fieldView.ctx;c.save();c.clearRect(0,0,W,H);
  // The field keeps a totally neutral ground; every hue below belongs to data.
  const dark=prefs.dark,ink=dark?'245,245,245':'26,29,28';
  if(view==='stage'){
    const g=c.createLinearGradient(0,0,W,H);
    if(dark){g.addColorStop(0,'rgba(34,34,34,.72)');g.addColorStop(.56,'rgba(19,19,19,.50)');g.addColorStop(1,'rgba(29,29,29,.76)')}
    else{g.addColorStop(0,'rgba(250,251,247,.66)');g.addColorStop(.55,'rgba(239,244,238,.42)');g.addColorStop(1,'rgba(232,239,233,.72)')}
    c.fillStyle=g;c.fillRect(0,0,W,H);
    c.strokeStyle='rgba('+ink+',.075)';c.lineWidth=1;
    for(let k=1;k<=4;k++){const y=H*k/5;c.beginPath();c.moveTo(0,y+.5);c.lineTo(W,y+.5);c.stroke()}
    for(let k=-2;k<=2;k++){const x=W*.5+k*W*.2;c.beginPath();c.moveTo(x+.5,0);c.lineTo(x+.5,H);c.stroke()}
    c.setLineDash([2,5]);c.strokeStyle='rgba('+ink+',.15)';c.beginPath();c.moveTo(W*.5,0);c.lineTo(W*.5,H);c.stroke();c.setLineDash([]);
    fieldAxes(c,W,H,ink);
  }
  const list=[...fieldView.nodes.values()].filter(n=>n.opacity>.015&&n.fade>.012);
  // Soft diffuse beds are the paper; salient partials are printed on top.
  list.sort((a,b)=>(a.t?.bed?0:1)-(b.t?.bed?0:1)||a.opacity-b.opacity);
  fieldView.drawOrder=list.slice().sort((a,b)=>b.y-a.y);
  const activeNode=activeId>=0?fieldView.nodes.get(activeId):null;
  for(const n of list){
    const t=n.t,s=n.shape;if(!t||!s)continue;
    const dim=activeNode&&activeNode.id!==n.id?.30:1;
    const alpha=n.opacity*n.fade*dim;
    const rgb=n.color;
    c.save();c.translate(n.x,n.y);c.rotate(-.035*t.balance);
    const rx=n.rx,ry=n.ry;
    const rimRgb=fieldMixRgb(rgb,dark?[255,255,255]:[255,255,250],.48);
    const shadowAlpha=alpha*(n.focus>.4?.75:.62);
    if(prefs.look===1){ // 等高线
      c.lineCap='round';
      for(let k=0;k<5;k++){
        const f=.34+k*.155;
        c.beginPath();fieldEllipse(c,rx*f,ry*f,n.id,n.phase,.028);
        c.strokeStyle=fieldRgba(k===4?rimRgb:rgb,alpha*(.26+k*.06)*(t.bed?.60:1));
        c.lineWidth=k===4?1.5:.9;c.stroke();
      }
      c.beginPath();c.moveTo(-rx*.16,0);c.lineTo(rx*.16,0);c.moveTo(0,-ry*.16);c.lineTo(0,ry*.16);
      c.strokeStyle=fieldRgba(rimRgb,alpha*.75);c.lineWidth=1;c.stroke();
    }else if(prefs.look===2){ // 声像粒子
      const dots=t.bed?n.dots.slice(0,26):n.dots;
      c.beginPath();fieldEllipse(c,rx,ry,n.id,n.phase,.02);c.strokeStyle=fieldRgba(rimRgb,alpha*(t.bed?.18:.34));c.lineWidth=.8;c.stroke();
      for(let i=0;i<dots.length;i++){
        const d=dots[i],ang=d.a+n.phase*d.v*.55,rr=d.r*(1+.022*Math.sin(n.phase*.8+i));
        const dotRgb=fieldMixRgb(rgb,dark?[255,255,255]:[255,255,250],d.light*.45);
        const x=Math.cos(ang)*rx*rr,y=Math.sin(ang)*ry*rr;
        const da=alpha*d.light*(t.bed?.42:.88);
        c.fillStyle=fieldRgba(dotRgb,da);
        const sz=d.size*(t.bed?.72:1)*(view==='stage'?.88:1);
        c.beginPath();c.arc(x,y,sz,0,TAU);c.fill();
      }
      if(t.phaseState==='wide'){
        c.beginPath();fieldEllipse(c,rx*.72,ry*.72,n.id,n.phase,.02);c.setLineDash([2,4]);c.strokeStyle=fieldRgba(rimRgb,alpha*.35);c.stroke();c.setLineDash([]);
      }
      if(t.phaseState==='opposed'){
        c.beginPath();fieldEllipse(c,rx*.52,ry*.52,n.id,n.phase,.02);c.strokeStyle=fieldRgba(rimRgb,alpha*.30);c.lineWidth=.9;c.stroke();
      }
    }else{ // 静域
      const glow=Math.max(rx,ry);
      if(t.bed){
        const gr=c.createRadialGradient(-rx*.12,-ry*.18,0,0,0,glow*1.04);
        gr.addColorStop(0,fieldRgba(rimRgb,shadowAlpha*.62));gr.addColorStop(.52,fieldRgba(rgb,shadowAlpha*.50));gr.addColorStop(1,fieldRgba(rgb,0));
        c.beginPath();fieldEllipse(c,rx,ry,n.id,n.phase,.045);c.fillStyle=gr;c.fill();
      }else if(t.phaseState==='opposed'){
        c.beginPath();fieldEllipse(c,rx,ry,n.id,n.phase,.026);fieldEllipse(c,rx*.64,ry*.64,n.id+.6,n.phase,.02);
        const gr=c.createRadialGradient(0,0,Math.min(rx,ry)*.32,0,0,glow);
        gr.addColorStop(0,fieldRgba(rgb,0));gr.addColorStop(.56,fieldRgba(rgb,shadowAlpha*.46));gr.addColorStop(.84,fieldRgba(rimRgb,shadowAlpha*.90));gr.addColorStop(1,fieldRgba(rgb,0));
        c.fillStyle=gr;c.fill('evenodd');
        c.beginPath();fieldEllipse(c,rx,ry,n.id,n.phase,.026);c.strokeStyle=fieldRgba(rimRgb,alpha*.62);c.lineWidth=1;c.stroke();
        c.beginPath();fieldEllipse(c,rx*.64,ry*.64,n.id+.6,n.phase,.02);c.strokeStyle=fieldRgba(rimRgb,alpha*.38);c.lineWidth=.8;c.stroke();
        // sparse broken ring lines underline the phase inversion
        c.setLineDash([1,5]);c.beginPath();fieldEllipse(c,rx*.86,ry*.86,n.id+.3,n.phase,.02);c.strokeStyle=fieldRgba(rimRgb,alpha*.50);c.stroke();c.setLineDash([]);
      }else{
        const gr=c.createRadialGradient(-rx*.28,-ry*.32,0,0,0,glow*1.04);
        gr.addColorStop(0,fieldRgba(rimRgb,shadowAlpha*.90));
        gr.addColorStop(.46,fieldRgba(rgb,shadowAlpha*.62));
        gr.addColorStop(.82,fieldRgba(rgb,shadowAlpha*.34));
        gr.addColorStop(1,fieldRgba(rgb,shadowAlpha*.09));
        c.beginPath();fieldEllipse(c,rx,ry,n.id,n.phase,.026);c.fillStyle=gr;c.fill();
        c.strokeStyle=fieldRgba(rimRgb,alpha*.62);c.lineWidth=1.05;c.stroke();
        // one gloss highlight and two quiet inner contours
        const gl=c.createRadialGradient(-rx*.30,-ry*.36,0,-rx*.30,-ry*.36,glow*.62);
        gl.addColorStop(0,fieldRgba(dark?[252,252,252]:[255,255,252],alpha*(dark?.21:.34)));gl.addColorStop(1,fieldRgba(dark?[252,252,252]:[255,255,252],0));
        c.beginPath();fieldEllipse(c,rx*.90,ry*.90,n.id,n.phase,.018);c.fillStyle=gl;c.fill();
        c.beginPath();fieldEllipse(c,rx*.76,ry*.76,n.id+.2,n.phase,.016);c.strokeStyle=fieldRgba(rimRgb,alpha*.24);c.lineWidth=.8;c.stroke();
        c.setLineDash([2,6]);c.beginPath();fieldEllipse(c,rx*.56,ry*.56,n.id+.4,n.phase,.014);c.strokeStyle=fieldRgba(rimRgb,alpha*.40);c.stroke();c.setLineDash([]);
        if(t.phaseState==='wide'){
          c.save();c.beginPath();fieldEllipse(c,rx*.95,ry*.95,n.id,n.phase,.018);c.clip();
          c.strokeStyle=fieldRgba(rimRgb,alpha*.34);c.lineWidth=.8;
          for(let k=-Math.ceil((rx+ry)/9);k<=Math.ceil((rx+ry)/9);k++){
            const off=k*8.5;
            c.beginPath();c.moveTo(-rx*1.1,off-rx*1.1);c.lineTo(rx*1.1,off+rx*1.1);c.stroke();
            c.beginPath();c.moveTo(-rx*1.1,off+rx*1.1);c.lineTo(rx*1.1,off-rx*1.1);c.stroke();
          }
          c.restore();
        }
        if(n.focus>.08){c.beginPath();fieldEllipse(c,rx*1.035,ry*1.035,n.id,n.phase,.024);c.strokeStyle='rgba(235,123,21,'+(n.focus*.82).toFixed(3)+')';c.lineWidth=1.5;c.stroke()}
      }
    }
    c.restore();
  }
  c.restore();fieldView.lastDraw=now;fieldView.draws++;fieldView.dirty=false;
  if(paused||now-(fieldView.hudAt||0)>160){fieldView.hudAt=now;fieldHud();if(activeId>=0)fieldPinText(true)}
}

// Expose a tiny read-only snapshot for QA and diagnostics.
function fieldSnapshot(){
  return {
    view,look:prefs.look,objects:engine.mix?.objects?.length||0,nodes:fieldView.nodes.size,
    w:Math.round(fieldView.w),h:Math.round(fieldView.h),draws:fieldView.draws,
    list:[...fieldView.nodes.values()].filter(n=>n.opacity>.05).map(n=>({id:n.id,x:+n.x.toFixed(1),y:+n.y.toFixed(1),rx:+n.rx.toFixed(1),ry:+n.ry.toFixed(1),opacity:+n.opacity.toFixed(2),state:n.t?.phaseState,balance:+((n.t?.balance)||0).toFixed(2),freq:Math.round(n.t?.root||0),bed:!!n.t?.bed}))
  };
}
