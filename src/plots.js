const C={grid:'#1d1d1d14',text:'#6e6e6e',mint:'#1e1e1e',violet:'#7a7a7a',blue:'#5b5b5b',white:'#1e1e1e',amber:'#989898'};
const $=id=>document.getElementById(id), all=q=>[...document.querySelectorAll(q)];
const put=(id,s)=>{let e=$(id);s=String(s);if(e.textContent!==s)e.textContent=s};
const n1=x=>x<=-99||!isFinite(x)?'−∞':x.toFixed(1).replace('-','−');
const fmtTime=t=>{let s=Math.max(0,Math.floor(t||0));return (s>=3600?Math.floor(s/3600)+':':'')+String(Math.floor(s/60)%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
const freqText=f=>f>=1000?+(f/1000).toFixed(1)+'k':String(Math.round(f));
// Monochrome heat ramp for the light theme: paper white → ink black.
const colourStops=['#f5f5f5','#e9e9e9','#d7d7d7','#c0c0c0','#a4a4a4','#878787','#6a6a6a','#4e4e4e','#353535','#212121','#121212'];
const heatLUT=Array.from({length:256},(_,i)=>{
  let a=i/255*(colourStops.length-1),j=Math.min(Math.floor(a),colourStops.length-2);
  return [1,3,5].map(k=>Math.round(parseInt(colourStops[j].slice(k,k+2),16)*(1-a+j)+parseInt(colourStops[j+1].slice(k,k+2),16)*(a-j)));
});
let pointer={}, phaseAngle=0;
function draw(id,func){
  let canvas=$(id);
  if(selectedPanel&&!selectedPanel.contains(canvas))return;
  let w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  let ratio=Math.min(Math.max(1.55,window.devicePixelRatio*1.1),2.3);
  let c=canvas.getContext('2d');
  if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
    canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
  }
  c.setTransform(ratio,0,0,ratio,0,0);c.clearRect(0,0,w,h);
  c.save();c.lineJoin='round';c.lineCap='round';
  func(c,w,h,pointer.id===id?pointer:null);c.restore();
}
function stroke(c,col,line=1){c.strokeStyle=col;c.lineWidth=line;c.stroke()}
function rule(c,x,y,u,v,col=C.grid,t=1){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);stroke(c,col,t)}
function txt(c,s,x,y,col=C.text,align='left',size=11,font='Consolas'){
  c.font=size+'px '+font;c.textAlign=align;c.textBaseline='middle';c.fillStyle=col;c.fillText(s,x,y);
}
function dotted(c,x,y,u,v,col=(prefs.dark?'#e8e8e864':'#35353555')){c.setLineDash([3,4]);rule(c,x,y,u,v,col);c.setLineDash([])}
function ramp(c,x,y,u,v,colors){
  let g=c.createLinearGradient(x,y,u,v);colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
}
function round(c,x,y,w,h,r,col){
  c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=col;c.fill();
}
function circle(c,x,y,r,col){c.beginPath();c.arc(x,y,r,0,TAU);c.fillStyle=col;c.fill()}
function cursorTip(c,p,lines){
  if(!p)return;
  const el=$('tip');
  el.textContent=lines;el.hidden=false;
  let box=c.canvas.getBoundingClientRect();
  el.style.left=clamp(box.left+p.x+15,6,innerWidth-el.offsetWidth-10)+'px';
  el.style.top=clamp(box.top+p.y-el.offsetHeight-10,3,innerHeight-el.offsetHeight-4)+'px';
}
function freqScale(c,x,y,w,h){
  let scale=w>800?[20,30,50,70,100,150,200,300,500,700,1000,1500,2000,3000,5000,7000,10000,15000,20000]:w<360?[20,100,500,2000,20000]:w>505?[20,30,50,100,200,300,500,1000,2000,3000,5000,10000,20000]:[20,50,100,200,500,1000,2000,5000,10000,20000];
  for(let i=0;i<scale.length;i++){
    let f=scale[i],u=x+logpos(f)*w;
    rule(c,u,y,u,y+h);
    // Unit rides on the first (20 Hz) tick so no extra axis row is introduced.
    txt(c,i===0?freqText(f)+' Hz':freqText(f),u,y+h+16,C.text,'center',w>615?12:11);
  }
}
function spectrum(c,W,H,p){
  const fft=engine.fft,x=W<480?36:48,y=9,w=W-x-23,h=H-y-(W<480?28:36);
  if(h<12)return;
  const floor=prefs.floor, pos=d=>y+clamp(-d/floor)*h;
  let step=floor/((h<115)?3:h<150?5:6);
  if(step%1)step=10;
  for(let d=0;d<=floor;d+=step){
    let t=pos(-d);rule(c,x,t,x+w,t);
    // dBFS rides on the 0 tick; only the wider left margin can hold it cleanly.
    if(d===0&&x>=48)txt(c,'0 dBFS',x-12,t,C.text,'right',10.5);
    else txt(c,d===0?'0':-d,x-12,t,C.text,'right',12);
  }
  freqScale(c,x,y,w,h);
  const grad=ramp(c,x,0,x+w,0,prefs.dark?['#ffffff','#e3e3e3','#bebebe','#989898']:['#121212','#313131','#5e5e5e','#8d8d8d']);
  let column=1,hoverVal,hoverF;
  if(prefs.plot===0){
    const count=Math.min(1350,Math.floor(w*1.35));
    for(let line=prefs.hold?1:0;line>=0;line--){
      let values=line?fft.peak:fft.mag;
      c.beginPath();
      for(let i=0;i<=count;i++){
        let f=hz(i/count),m=fft.sample(f,values,7*f*fft.n/engine.rate/count);
        let u=x+w*i/count,t=pos(m);
        if(i===0)c.moveTo(u,t);else c.lineTo(u,t);
      }
      if(line){
        c.setLineDash([3,3]);stroke(c,(prefs.dark?'#d8d8d8a0':'#6a6a6aa0'),1.1);c.setLineDash([]);
      }else{
        c.save();c.shadowColor=prefs.dark?'#ffffff30':'#00000024';c.shadowBlur=9;stroke(c,grad,1.85);c.restore();
        c.lineTo(x+w,y+h);c.lineTo(x,y+h);c.closePath();
        c.save();c.clip();
        c.fillStyle=ramp(c,x,y,x+w,y,prefs.dark?['#ffffff2b','#e1e1e124','#bfbfbf1e','#9c9c9c17']:['#1d1d1d26','#35353520','#5757571c','#79797918']);c.fillRect(x,y,w,h);
        c.fillStyle=ramp(c,0,y,0,y+h,prefs.dark?['#0f0f0f00','#13131330','#1d1d1d96']:['#ffffff00','#fafafa30','#ffffff9c']);c.fillRect(x,y,w,h);
        c.restore();
      }
    }
    if(fft.main>20&&!p){
      let u=x+logpos(fft.main)*w,t=pos(fft.sample(fft.main));
      circle(c,u,t,8,prefs.dark?'#ffffff26':'#1e1e1e22');circle(c,u,t,3.2,prefs.dark?'#f7f7f7':C.mint);
      if(t>y+23){let label=fft.main.toFixed(1)+' Hz',place=clamp(u,x+36,x+w-36);
        round(c,place-35,t-30,70,19,0,(prefs.dark?'#272727':'#f2f2f2'));txt(c,label,place,t-20,prefs.dark?C.mint:C.white,'center',11);}
    }
  }else{
    let octave=prefs.plot===1, bins=octave?30:120;
    column=w/bins;
    for(let i=0;i<bins;i++){
      let f=hz((i+.5)/bins),n=f*fft.n/engine.rate,step=n*6.91/bins;
      let t=pos(fft.sample(f,fft.mag,step)),u=x+i*column+1;
      c.globalAlpha=.72;round(c,u,t,Math.max(1,column-2),Math.max(.01,y+h-t),1.6,grad);c.globalAlpha=1;
      if(prefs.hold)c.fillStyle=grad,c.fillRect(u,pos(fft.sample(f,fft.peak,step)),Math.max(1,column-2),1.7);
    }
  }
  if(p){
    let u=clamp(p.x,x,x+w),f=hz((u-x)/w),d=fft.sample(f,fft.mag,f*fft.n/engine.rate*6.91/w*column),t=pos(d);
    dotted(c,u,y,u,y+h,(prefs.dark?'#f2f2f297':'#3f3f3f91'));dotted(c,x,t,x+w,t);
    circle(c,u,t,4,C.mint);circle(c,u,t,2,'#fff');
    cursorTip(c,p,f.toFixed(1)+' Hz     '+n1(d)+' dBFS\n峰值保持    '+n1(fft.sample(f,fft.peak))+' dBFS');
  }
}
function timeGrid(c,x,y,w,h,span,lines=true){
  const n=span===60?(w<440?4:6):w<650?4:8,step=span/n;
  for(let i=0;i<=n;i++){
    let a=x+i*w/n;
    if(lines)rule(c,a,y,a,y+h);
    txt(c,i===n?(span<1?'0 ms':'0 s'):'−'+Number(((span-i*step)*(span<1?1000:1)).toFixed(2)),a,y+h+16,C.text,i===0?'left':i===n?'right':'center',11);
  }
}
function waveform(c,W,H,p){
  const e=engine,x=35,y=6,w=W-x-20,h=H-y-29,channels=prefs.wave===0?2:1;
  const span=prefs.span,length=Math.round(span*e.rate/e.substep),detail=span<=.1,frames=Math.round(span*e.rate);
  timeGrid(c,x,y,w,h,span);
  for(let j=0;j<channels;j++){
    let center=y+(j+.5)*h/channels,size=h/channels*.47;
    let ch=channels===1?prefs.wave-1:j;
    let col=ch===0?C.mint:C.violet;
    rule(c,x,center,x+w,center,(prefs.dark?'#ffffff20':'#2b2b2b22'));dotted(c,x,center-size*.52,x+w,center-size*.52,(prefs.dark?'#ffffff10':'#25252514'));dotted(c,x,center+size*.52,x+w,center+size*.52,(prefs.dark?'#ffffff10':'#25252514'));
    txt(c,ch?'R':'L',x-16,center,col,'center',12);
    let ray=ch?e.R:e.L;
    if(detail){
      c.beginPath();
      for(let i=0;i<w;i++){
        let val=ray[(e.idx-frames+Math.floor(i/w*frames))&32767],cy=center-val*size;
        if(i===0)c.moveTo(x,cy);else c.lineTo(x+i,cy);
      }
      stroke(c,col,1.2);
    }else{
      let bars=Math.floor(w*1.25);
      c.beginPath();c.lineCap='butt';
      for(let i=0;i<bars;i++){
        let low=0,high=0,start=Math.floor(i*length/bars),end=Math.max(start+1,Math.floor((i+1)*length/bars));
        for(let v=start;v<end;v++){
          let k=((e.wi+10500-length+v)%10500)*4+ch*2;low=Math.min(e.wave[k],low);high=Math.max(e.wave[k+1],high);
        }
        let u=x+w*i/bars,amp=size*prefs.gain;
        c.moveTo(u,center-clamp(high*amp,0,size));c.lineTo(u,center-clamp(low*amp,-size,0)+.25);
      }
      stroke(c,col,Math.max(.9,w/bars+.05));c.lineCap='round';
    }
  }
  if(p){
    let u=clamp((p.x-x)/w,0,.999999),k=((e.wi+10500-length+Math.floor(length*u))%10500)*4;
    let peaks=[0,1].map(ch=>detail?db(Math.abs((ch?e.R:e.L)[(e.idx-frames+Math.floor(frames*u))&32767])):db(Math.max(-e.wave[k+ch*2],e.wave[k+ch*2+1])));
    dotted(c,x+u*w,y,x+u*w,y+h,(prefs.dark?'#eeeeee99':'#313131bb'));
    cursorTip(c,p,'−'+((1-u)*span).toFixed(3)+' s\nL   '+n1(peaks[0])+' dBFS\nR   '+n1(peaks[1])+' dBFS');
  }
}
const heatBuffer=document.createElement('canvas'),heatContext=heatBuffer.getContext('2d');
let heatCache={};
function spectrogram(c,W,H,p){
  const x=42,y=7,w=W-x-20,h=H-y-28,e=engine,n=prefs.span<1?320:Math.round(prefs.span*40),floor=prefs.floor;
  // Keep a circular 800-column image. One column of new data costs 280 colour lookups.
  if(heatCache.e!==e||heatCache.floor!==floor||heatCache.dark!==prefs.dark){
    heatBuffer.width=800;heatBuffer.height=280;
    heatCache={e,floor,dark:prefs.dark,t:e.total-800,line:heatContext.createImageData(1,280)};
  }
  const im=heatCache.line,lut=prefs.dark?nightHeat:heatLUT;
  for(let t=Math.max(heatCache.t,e.total-800);t<e.total;t++){
    let z=(t+800)%800;
    for(let j=0;j<280;j++){
      let q=clamp((1+e.spec[z*280+j]/floor)*255,0,255)|0,idx=(279-j)*4,color=lut[q];
      im.data[idx]=color[0];im.data[idx+1]=color[1];im.data[idx+2]=color[2];im.data[idx+3]=255;
    }
    heatContext.putImageData(im,z,0);
  }
  heatCache.t=e.total;
  let start=(e.si+800-n)%800,part=Math.min(n,800-start);
  c.save();c.beginPath();c.roundRect(x,y,w,h,5);c.clip();
  c.drawImage(heatBuffer,start,0,part,280,x,y,w*part/n,h);
  if(n>part)c.drawImage(heatBuffer,0,0,n-part,280,x+w*part/n,y,w*(n-part)/n,h);
  c.restore();
    for(let f of (h<165?[20,100,500,2000,10000]:[20,50,100,200,500,1000,2000,5000,10000,20000])){
    let v=y+(1-logpos(f))*h;
    // Bottom frequency tick carries the Hz unit; the header already owns the dB colour scale.
    txt(c,f===20?freqText(f)+' Hz':freqText(f),x-9,v,C.text,'right',11);rule(c,x,v,x+w,v,prefs.dark?'#ffffff0c':'#00000010');
  }
  timeGrid(c,x,y,w,h,n/40,false);
  if(p){
    let u=clamp((p.x-x)/w,0,.999999),v=clamp((p.y-y)/h),i=(e.si+800-n+Math.floor(n*u))%800;
    let val=e.spec[i*280+Math.round((1-v)*279)];
    dotted(c,x,p.y,x+w,p.y,prefs.dark?'#ffffffaa':'#2b2b2baa');dotted(c,p.x,y,p.x,y+h,prefs.dark?'#ffffffaa':'#2b2b2baa');
    cursorTip(c,p,'−'+((1-u)*n/40).toFixed(2)+' s    '+hz(1-v).toFixed(1)+' Hz\n'+n1(val)+' dBFS');
  }
}
function levels(c,W,H){
  const compact=H<42,fs=compact?10:W<230?9.5:12;
  let x=W<230?16:21,w=W-x-(W<230?37:44),h=compact?Math.min(8,H*.27):Math.min(18,Math.max(4,(H-14)*.28)),n=Math.floor(w/5);
  let grad=ramp(c,x,0,x+w,0,prefs.dark?['#515151','#717171','#959595','#bababa','#e1e1e1','#fafafa']:['#ababab','#8d8d8d','#707070','#545454','#393939','#1e1e1e']);
  const norm=d=>clamp((d+48)/48);
  for(let i=0;i<2;i++){
    let y=compact?(i+.5)*H/2-h/2:3+i*(H-18)*.48,v=i?engine.pkR:engine.pkL;
    txt(c,i?'R':'L',W<230?0:1,y+h/2,C.white,'left',fs);
    for(let j=0;j<n;j++)round(c,x+j*w/n,y,w/n-1.4,h,.65,j/n<norm(v)?grad:(prefs.dark?'#ffffff1b':'#1e1e1e1c'));
    txt(c,n1(v),W,y+h/2,C.white,'right',fs);
  }
  if(compact)return;
  for(let d of (w<210?[-48,-24,-12,0]:[-48,-36,-24,-12,-6,0]))txt(c,d,x+norm(d)*w,H-8,C.text,'center',W<230?9:11);
}
function bands(c,W,H,stereo=false){
  const names=['超低频','低频','中低频','中频','中高频','高频'],freqs=[20,60,250,500,2000,6000,20000],x=W<420?72:92,w=W-x-63,step=(H-15)/6;
  for(let i=0;i<6;i++){
    let center=step*(i+.5),f=freqs[i],end=freqs[i+1];
    let value=engine.fft.bands?.[i]||0;
    if(stereo){
      value=engine.fft.field[i]?.balance||0;
    }
    txt(c,freqText(f)+'–'+freqText(end),16,center,C.text,'left',11);
    round(c,x,center-3,w,6,3,(prefs.dark?'#ffffff1b':'#1e1e1e1c'));
    if(stereo){
      let u=x+w*.5;rule(c,u,center-7,u,center+7,'#878787');let col=value<0?C.mint:C.violet;
      round(c,Math.min(u,u+value*w/2),center-3,Math.abs(value)*w/2,6,3,col);circle(c,u+value*w/2,center,4,col);
    }else round(c,x,center-3,Math.max(.01,w*value),6,3,ramp(c,x,0,x+w,0,[C.mint,C.blue]));
    txt(c,stereo?(engine.fft.field[i]?.dB>-80?panText(value):'—'):(value*100).toFixed(1)+'%',W-17,center,C.white,'right',12);
  }
}
function trend(c,W,H,p){
  let x=48,y=13,w=W-x-24,h=H-y-43,history=engine.history;
  for(let i=0;i<=6;i++){let v=y+h*i/6;rule(c,x,v,x+w,v);txt(c,-i*10,x-10,v,C.text,'right',12);}
  timeGrid(c,x,y,w,h,60);
  for(let j=0;j<3;j++){
    let col=[C.mint,C.violet,C.amber][j];
    c.beginPath();
    for(let i=0;i<history.length;i++){
      let u=x+w*(600-history.length+i)/600,v=y+h*clamp(-history[i][j]/60);
      if(i)c.lineTo(u,v);else c.moveTo(u,v);
    }
    stroke(c,col,1.7);
  }
  if(p){
    let u=clamp((p.x-x)/w,0,.99999),a=history[history.length-600+Math.floor(u*600)];
    dotted(c,p.x,y,p.x,y+h);
    cursorTip(c,p,'−'+((1-u)*60).toFixed(1)+' s'+(a?'\n瞬时    '+n1(a[0])+' LUFS\n短时    '+n1(a[1])+' LUFS\n综合    '+n1(a[2])+' LUFS':'\n暂无测量数据'));
  }
}
function phase(c,W,H){
  const fs=W<150?10:12;
  let x=W/2,y=H*.49,r=Math.min(W*(W<150?.35:.36),H*.365);
  for(let i=1;i<5;i++){c.beginPath();c.arc(x,y,r*i/4,0,TAU);stroke(c,(prefs.dark?'#ffffff26':'#33333333'))}
  for(let j=0;j<4;j++){
    let a=Math.PI*j/4,u=Math.cos(a)*r,v=Math.sin(a)*r;
    dotted(c,x-u,y-v,x+u,y+v);
  }
  for(let [k,a] of [['M',0],['L',-.785],['R',.785],['S',1.57],['S',-1.57]]){
    txt(c,k,x+Math.sin(a)*(r+12),y-Math.cos(a)*(r+12),C.text,'center',fs);
  }
  let e=engine,amp=r*.707/Math.max(.2,10**(Math.max(e.pkL,e.pkR)/20));
  c.save();c.beginPath();c.arc(x,y,r,0,TAU);c.clip();c.globalCompositeOperation='source-over';
  c.beginPath();
  for(let i=0;i<Math.min(5500,e.rate*.09);i++){
    let k=(e.idx-1-i)&32767,l=e.L[k],a=e.R[k],u=x+(a-l)*amp,v=y-(l+a)*amp;
    if(i)c.lineTo(u,v);else c.moveTo(u,v);
  }
  stroke(c,ramp(c,x-r,0,x+r,0,prefs.dark?['#ffffff9c','#d1d1d180','#b2b2b2a0']:['#2d2d2d8f','#60606070','#8a8a8a95']),.85);
  c.fillStyle=(prefs.dark?'#d9d9d93d':'#3c3c3c30');
  for(let i=0;i<Math.min(5500,e.rate*.09);i++){
    const k=(e.idx-1-i)&32767,l=e.L[k],a=e.R[k];
    c.fillRect(x+(a-l)*amp,y-(l+a)*amp,1,1);
  }
  c.restore();
}
