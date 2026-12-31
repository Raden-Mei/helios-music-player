// Helios 1.0 · 5.0 perspective tensor lattice, refined.
// The original 5.0 home drew two opposing perspective grids around a vanishing
// point with a soft central mist.  This version keeps exactly that language and
// reworks its optics: calmer line weights, brighter major axes, sparser
// intersection studs, a clean horizon glow and a few quiet glints travelling
// along the grid. No rings, no extraneous patterns, no coloured dark mode.
const atmo={base:null,w:0,h:0,dpr:1,dark:false,stamp:'',bar:0,foot:0,cy:0,step:0,near:0,far:0,last:0,drawn:-1,ready:false};
function buildAtmoBase(w,h,dpr,dark){
  const c=document.createElement('canvas');c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);
  const g=c.getContext('2d');g.scale(dpr,dpr);g.clearRect(0,0,w,h);
  const bar=document.querySelector('header').offsetHeight,foot=document.querySelector('footer').offsetHeight;
  const contentH=h-bar-foot,cy=bar+contentH*.485,cx=w*.5;
  const near=Math.max(120,contentH*.50),far=Math.max(48,contentH*.155),step=Math.max(w/16.5,contentH*.102);
  atmo.bar=bar;atmo.foot=foot;atmo.cy=cy;atmo.step=step;atmo.near=near;atmo.far=far;
  // 5.0 chamber atmosphere, tuned toward a cleaner high-key lab at day and a
  // pure graphite chamber at night.
  const sky=g.createLinearGradient(0,0,0,h);
  if(dark){sky.addColorStop(0,'#151617');sky.addColorStop(.32,'#212223');sky.addColorStop(.485,'#292a2b');sky.addColorStop(.64,'#212223');sky.addColorStop(1,'#141516')}
  else{sky.addColorStop(0,'#d9dbde');sky.addColorStop(.30,'#e8e9eb');sky.addColorStop(.475,'#f5f5f4');sky.addColorStop(.62,'#ebebeb');sky.addColorStop(1,'#d8dadd')}
  g.fillStyle=sky;g.fillRect(0,0,w,h);
  // soft far-wall light behind the vanishing point
  let gr=g.createRadialGradient(cx,cy,0,cx,cy,Math.max(w*.40,h*.45));
  if(dark){gr.addColorStop(0,'rgba(240,240,240,.043)');gr.addColorStop(.5,'rgba(185,185,185,.019)');gr.addColorStop(1,'rgba(0,0,0,0)')}
  else{gr.addColorStop(0,'rgba(255,255,255,.90)');gr.addColorStop(.5,'rgba(255,255,255,.34)');gr.addColorStop(1,'rgba(255,255,255,0)')}
  g.fillStyle=gr;g.fillRect(0,0,w,h);
  if(prefs.bg===0)return c;
  const ink=dark?'235,235,235':'38,41,45';
  // ── two opposing perspective planes: ceiling (-) and floor (+) ────────────
  for(const sign of [-1,1]){
    const plane=sign<0?.68:1;
    g.save();g.translate(cx,cy);g.scale(1,sign);
    const edge=Math.max(h-cy,cy)+2;
    // rays converge on the horizon and fan out to the frame
    const count=Math.ceil(cx/step*near/far);
    for(let i=-count;i<=count;i++){
      const x=i*step, major=i%4===0||i===0;
      const a=(dark?.106:.155)*plane*(major?1.42:.82)*(i===0?1.25:1);
      g.strokeStyle='rgba('+ink+','+a.toFixed(3)+')';g.lineWidth=major?.95:.72;
      g.beginPath();g.moveTo(x*far/near,far);g.lineTo(x*edge/near,edge);g.stroke();
    }
    // depth rings: dense near the horizon, opening toward the viewer
    const rows=16;
    for(let j=0;j<=rows;j++){
      const y=near/(1+j*(near/far-1)/rows);
      const major=j%4===0||j===rows;
      const a=(dark?.095:.145)*plane*(major?1.38:.76)*clamp(j/2,.25,1);
      g.strokeStyle='rgba('+ink+','+a.toFixed(3)+')';g.lineWidth=major?1.0:.72;
      g.beginPath();g.moveTo(-cx,y);g.lineTo(cx,y);g.stroke();
      // sparse intersection studs on major rows only
      if(major&&j>0){
        for(let i=-count+1;i<count;i++){
          if(i%3!==0)continue;
          const x=i*step*y/near;if(Math.abs(x)>cx-8)continue;
          const s=j===rows?2.0:1.5;
          g.fillStyle='rgba('+ink+','+(dark?.24:.34)*plane+')';g.fillRect(x-s/2,y-s/2,s,s);
        }
      }
    }
    g.restore();
  }
  // horizon line: a quiet band of light rather than a hard stroke
  const horiz=g.createLinearGradient(0,cy,w,cy);
  horiz.addColorStop(0,'rgba('+ink+',0)');horiz.addColorStop(.18,'rgba('+ink+','+(dark?.13:.25)+')');horiz.addColorStop(.5,'rgba('+ink+','+(dark?.21:.42)+')');horiz.addColorStop(.82,'rgba('+ink+','+(dark?.13:.25)+')');horiz.addColorStop(1,'rgba('+ink+',0)');
  g.strokeStyle=horiz;g.lineWidth=1;g.beginPath();g.moveTo(0,cy+.5);g.lineTo(w,cy+.5);g.stroke();
  if(!dark){g.strokeStyle='rgba(255,255,255,.58)';g.lineWidth=1;g.beginPath();g.moveTo(w*.10,cy-1.1);g.lineTo(w*.90,cy-1.1);g.stroke()}
  // central optical mist: lyrics and cards live in a clean breathing space
  g.save();g.translate(cx,cy);g.scale(w*.43,contentH*.88);
  const mist=g.createRadialGradient(0,0,0,0,0,1),paper=dark?'33,34,35':'247,247,246';
  for(const [p,a] of [[0,.985],[.30,.94],[.57,.66],[.80,.26],[1,0]])mist.addColorStop(p,'rgba('+paper+','+a+')');
  g.fillStyle=mist;g.fillRect(-1,-1,2,2);g.restore();
  // gentle edge vignette to ground the chamber
  gr=g.createLinearGradient(0,0,0,h);
  if(dark){gr.addColorStop(0,'rgba(0,0,0,.17)');gr.addColorStop(.16,'rgba(0,0,0,0)');gr.addColorStop(.86,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.16)')}
  else{gr.addColorStop(0,'rgba(40,46,54,.10)');gr.addColorStop(.15,'rgba(40,46,54,0)');gr.addColorStop(.87,'rgba(40,46,54,0)');gr.addColorStop(1,'rgba(40,46,54,.09)')}
  g.fillStyle=gr;g.fillRect(0,0,w,h);
  return c;
}
function drawAtmoScene(now,animated){
  if(!atmo.ready||!atmo.base)return;
  const surface=$('stage'),g=surface.getContext('2d');g.save();g.setTransform(1,0,0,1,0,0);g.drawImage(atmo.base,0,0);g.restore();
  if(prefs.bg===0)return;
  const dark=atmo.dark,w=atmo.w,h=atmo.h,cy=atmo.cy,cx=w*.5,step=atmo.step,near=atmo.near,far=atmo.far;
  const t=animated?now/1000:0;
  let live=.16;try{if(typeof engine!=='undefined'&&(mode==='system'||mode==='file'&&!audio.paused)&&!frozen)live=clamp((engine.mom+46)/32,.08,.55)}catch{}
  const maxY=Math.max(h-cy,cy)+30;
  g.save();g.scale(atmo.dpr,atmo.dpr);
  // A few glints ride outward along major tensor lines. They are the only
  // moving parts of the background: no floating blobs, no HUD glyphs.
  const beams=[
    {i:4,sign:1,phase:.10,speed:.045,len:.11},
    {i:-4,sign:1,phase:.46,speed:.036,len:.085},
    {i:0,sign:1,phase:.74,speed:.028,len:.07},
    {i:8,sign:-1,phase:.24,speed:.034,len:.085},
    {i:-4,sign:-1,phase:.68,speed:.042,len:.10}
  ];
  for(const b of beams){
    const p=((t*b.speed+b.phase)%1+1)%1;
    const out=.09+.22*live+(b.sign>0?0:.18);
    const yc=far*.85+p*(maxY-far*.85),len=b.len*(maxY-far)+36;
    const y0=Math.max(far*.65,yc-len*.5),y1=Math.min(maxY,yc+len*.5);
    const x0=cx+b.i*step*y0/near,x1=cx+b.i*step*y1/near;
    const sy0=cy+b.sign*y0,sy1=cy+b.sign*y1;
    const grad=g.createLinearGradient(x0,sy0,x1,sy1);
    grad.addColorStop(0,'rgba(255,255,255,0)');
    grad.addColorStop(.5,'rgba(255,255,255,'+(dark?out*.32:out*.85)+')');
    grad.addColorStop(1,'rgba(255,255,255,0)');
    g.strokeStyle=grad;g.lineWidth=b.i===0?1.5:1.15;g.lineCap='round';
    g.beginPath();g.moveTo(x0,sy0);g.lineTo(x1,sy1);g.stroke();
    if(b.i===0){g.fillStyle='rgba(255,255,255,'+(dark?out*.35:out*.9)+')';g.beginPath();g.arc((x0+x1)/2,(sy0+sy1)/2,1.45,0,TAU);g.fill()}
  }
  // One slow atmospheric breath across the vanishing line; almost invisible.
  const br=.5+.5*Math.sin(t*.42);
  const gx=g.createRadialGradient(cx,cy,0,cx,cy,w*.28);
  gx.addColorStop(0,'rgba(255,255,255,'+(dark?.01+.006*br:.035+.03*br)+')');gx.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gx;g.fillRect(cx-w*.28,cy-h*.2,w*.56,h*.4);
  g.restore();
}
function layoutStage(){
  const w=innerWidth,h=innerHeight,dpr=Math.min(2,devicePixelRatio||1),dark=!!prefs.dark;
  if(!w||!h||!$('stage'))return;
  const bar=document.querySelector('header').offsetHeight,foot=document.querySelector('footer').offsetHeight;
  const stamp=[w,h,dpr,dark,bar,foot].join('/');
  if(atmo.stamp===stamp&&atmo.base){atmo.ready=true;refreshType();return}
  atmo.stamp=stamp;atmo.w=w;atmo.h=h;atmo.dpr=dpr;atmo.dark=dark;
  const surface=$('stage');surface.width=Math.round(w*dpr);surface.height=Math.round(h*dpr);
  atmo.base=buildAtmoBase(w,h,dpr,dark);atmo.ready=true;atmo.last=0;atmo.drawn=-1;
  drawAtmoScene(performance.now(),false);refreshType();
}
function resetAtmosphere(){atmo.stamp='';layoutStage();atmo.drawn=-1}
function atmosphereFrame(now){
  if(!atmo.ready||!atmo.base)return;
  const still=frozen||(window.HeliosLibrary?.state.open||aurPlaylist.open)||mode==='file'&&audio.paused;
  if(still&&atmo.drawn>=0)return;
  const bgMode=prefs.bg===0?0:reduceMotion()?1:prefs.bg;
  if(bgMode<2){if(atmo.drawn!==bgMode){drawAtmoScene(now,false);atmo.drawn=bgMode}return}
  if(now-(atmo.last||0)<1000/Math.min(24,prefs.fps)-.8)return;atmo.last=now;atmo.drawn=2;drawAtmoScene(now,true);
}
