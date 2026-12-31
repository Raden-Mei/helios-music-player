// Test fixture only. This source is excluded from Helios.exe.
class TestSignal {
  constructor(){this.seed=71;this.i=0;this.z=[0,0,0,0,0,0];}
  noise(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/2147483648-1;}
  sample(count){
    let a=new Float32Array(count*2),z=this.z;
    for(let i=0;i<count;i++){
      let t=this.i++/48000,u=t%.57,v=t%.213,w=(t+.043)%1.14;
      let swell=.44+.56*(.5+.5*Math.sin(t*3.9+1.65*Math.sin(t*2.1)))**.73;
      let envelope=.58+.22*Math.sin(t*3)+.14*Math.sin(t*9.1)+.055*Math.cos(t*15);
      let hit=Math.exp(-u*11),air=Math.exp(-v*36),pulse=Math.exp(-w*17);
      let mid=.39*hit*Math.sin(TAU*(55*u+3*(1-Math.exp(-u*45))))+.102*Math.sin(TAU*87*t+.55*Math.cos(11*t));
      let tone=.061*Math.sin(TAU*176*t+2*Math.sin(7*t))+.045*Math.sin(TAU*247*t+2*Math.sin(9*t))+.029*Math.sin(TAU*(675*t+6*Math.sin(4*t)))+.022*Math.sin(TAU*1460*t+8*Math.sin(6*t));
      let n=this.noise(),o=this.noise(),b=this.noise();
      z[0]=.987*z[0]+.013*n;z[1]=.987*z[1]+.013*o;
      z[2]=.89*z[2]+.11*n;z[3]=.89*z[3]+.11*o;
      z[4]=.62*z[4]+.38*b;z[5]=.73*z[5]+.27*n;
      let s=.044*Math.sin(TAU*331*t+7*Math.sin(3*t))+.022*Math.cos(TAU*(995*t+12*Math.cos(2*t)));
      let resonances=.042*Math.sin(1320*t+18*Math.sin(t*5))+.023*Math.sin(2680*t+22*Math.cos(8*t))+.036*Math.sin(2011*t+23*Math.cos(7*t))+.019*Math.sin(3038*t+Math.sin(t*31));
      let sweep=.024*Math.sin(19000*t+2010*Math.sin(4.6*t));
      // The silent test input contains an explicitly panned pair, an inverted
      // component and a coherent harmonic group. The renderer only sees PCM.
      let moving=.32*Math.sin(t*1.35), x=.76+.13*Math.cos(t*.7);
      let center=.062*Math.sin(TAU*360*t)+.042*Math.sin(TAU*720*t)+.033*Math.sin(TAU*1080*t);
      let common=mid+center*envelope+(.015+pulse*.31)*z[4];
      let bright=.027*Math.sin(TAU*(4820*t+3*Math.sin(t*3)))+.021*Math.sin(TAU*9640*t);
      let probe=.024*Math.sin(TAU*(2430*t+6*Math.cos(t*4)));
      let gain=(.92+.32*envelope)*swell;
      let l=common+(.55*z[0]+.125*z[2]+.14*s+sweep*.38+tone*(1+x)+resonances*(.32+moving)+probe*.18+bright*(1.36+moving))*envelope+(.003+.105*air)*n;
      let r=common+(.45*z[1]+.1*z[3]-.14*s-sweep*.38+tone*(1-x)+resonances*(1.48-moving)+probe*1.43+bright*(.43-moving))*envelope+(.003+.099*air)*o+.013*z[5];
      a[i*2]=Math.tanh(l*gain*(1+.13*Math.sin(2*t)));
      a[i*2+1]=Math.tanh(r*gain*(1-.13*Math.sin(2*t)));
    }
    return a;
  }
}

function demo(){
  ++requestId;audio.pause();unfreeze();mode='system';observed=true;send('source:off');
  const feed=new TestSignal(),testLines=['01     /     Intro','02     /     Bridge','03     /     Interlude','04     /     Coda'];
  const script=loopText={lines:Array.from({length:50},(_,i)=>({text:testLines[i%4],start:3.6*i})),delay:0,base:72,running:true,at:performance.now()};
  reset(48000);refreshSource();let n=0;
  function tick(now){
    if(loopText!==script||mode!=='system')return;
    if(!frozen){
      const cnt=n<Math.max(320,prefs.span*40)?16:Math.min(8,Math.floor((now-lastStep)/25));
      for(let i=0;i<cnt;i++,n++)engine.feed(feed.sample(1200));
      if(cnt>0){lastStep=n<=320?now:Math.min(now,lastStep+25*cnt);dirty=true}
      lastData=now;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
