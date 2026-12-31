'use strict';
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), TAU=Math.PI*2;
const db=a=>20*Math.log10(Math.max(1e-8,a)), powerDB=x=>10*Math.log10(Math.max(1e-16,x)), lu=x=>-.691+powerDB(x);
const hz=x=>20*1000**x, logpos=f=>Math.log10(f/20)/3;
const taps=[.25,.5,.75].map(t=>{
  let w=Array.from({length:12},(_,i)=>{let x=Math.PI*(i-5-t);return Math.sin(x)/x*(.42+.5*Math.cos(x/6)+.08*Math.cos(x/3))});
  let a=w.reduce((s,x)=>s+x);return Float64Array.from(w,x=>x/a);
});
class Weight {
  constructor(rate){
    const k=Math.tan(Math.PI*1681.974450955533/rate),q=.7071752369554196,v=10**(3.999843853973347/20),b=v**.4996667741545416,n=1+k/q+k*k;
    this.c=[(v+b*k/q+k*k)/n,2*(k*k-v)/n,(v-b*k/q+k*k)/n,2*(k*k-1)/n,(1-k/q+k*k)/n];
    const h=Math.tan(Math.PI*38.13547087602444/rate),r=.5003270373238773;
    this.a=2*(h*h-1)/(1+h/r+h*h);this.b=(1-h/r+h*h)/(1+h/r+h*h);
    this.u=this.v=this.w=this.z=0;
  }
  run(x){
    const c=this.c,y=c[0]*x+this.u;
    this.u=c[1]*x-c[3]*y+this.v;this.v=c[2]*x-c[4]*y;
    const v=y+this.w;this.w=-2*y-this.a*v+this.z;this.z=y-this.b*v;return v;
  }
}
// Eigenvalue ratio of the uncentred stereo second-moment matrix.
// A single coherent channel at any pan is a line. Polarity is reported separately.
function stereoStats(l,r,c){
  let sum=l+r,disc=Math.min(sum,Math.hypot(l-r,2*c));
  let corr=sum>0&&Math.min(l,r)>sum*1e-8?clamp(c/Math.sqrt(l*r),-1,1):null;
  return {corr,width:sum>0?Math.sqrt(Math.max(0,sum-disc)/(sum+disc)):0,
    balance:sum>0?(Math.sqrt(r)-Math.sqrt(l))/(Math.sqrt(r)+Math.sqrt(l)):0,
    side:sum>0?clamp(.5-c/sum):0};
}
// The optional image tracker consumes the most recent FFT. Keep the six
// stereo meters independent so hiding the visualization can't change readings.
let trackImage=true;
// n is the selected transform size (8192 by default, switchable in the UI).
// The window is periodic Hann, .5-.5*cos(2*pi*i/n); bin spacing is rate/n Hz,
// and the packed real transform below produces bins 1..n/2-1.
class FFT {
  constructor(n){
    this.n=n;
    this.phase=new Float64Array(n);this.cos=new Float64Array(n);this.win=new Float64Array(n);
    this.rev=new Uint32Array(n);this.re=new Float64Array(n);this.im=new Float64Array(n);
    this.mag=new Float32Array(n/2).fill(-160);this.peak=this.mag.slice();this.raw=this.mag.slice();
    this.powers=new Float64Array(n/2);
    // Per-bin stereo moments feed the sound-image tracker.  The mono combined
    // power above still drives every existing meter and chart unchanged.
    this.leftPower=new Float64Array(n/2);
    this.rightPower=new Float64Array(n/2);
    this.crossPower=new Float64Array(n/2);
    this.mix=new MixField(n);
    this.field=[];this.sums=new Float64Array(18);
    for(let i=0;i<n;i++){
      this.rev[i]=(this.rev[i>>1]>>1)|((i&1)*(n>>1));
      this.phase[i]=-Math.sin(TAU*i/n);this.cos[i]=Math.cos(TAU*i/n);
      this.win[i]=.5-.5*this.cos[i];
    }
  }
  updateImage(){
    if(!this.rate)return;
    if(this.mixStale){this.mix.objects.length=0;this.mixStale=false}
    this.mix.update(this);
  }
  transform(left,right,pos,rate,smooth){
    let {n,win,rev,re,im,phase,cos,mag,raw,powers,peak,sums}=this;
    this.rate=rate;sums.fill(0);
    let mask=left.length-1;
    for(let i=0;i<n;i++){
      let j=rev[i],k=(pos-n+i)&mask;
      re[j]=win[i]*left[k];im[j]=win[i]*right[k];
    }
    for(let s=1;s<n;s*=2){
      let step=n/(s+s);
      for(let b=0;b<n;b+=s+s)for(let i=b,p=0;i<b+s;i++,p+=step){
        let j=i+s,x=re[j]*cos[p]-im[j]*phase[p],y=re[j]*phase[p]+im[j]*cos[p];
        re[j]=re[i]-x;im[j]=im[i]-y;re[i]+=x;im[i]+=y;
      }
    }
    let sum=0,ct=0,pk=0,max=0,roll=0,bands=[0,0,0,0,0,0];
    for(let i=1;i<n/2;i++){
      // Unpack L+jR: 2*X = Z[i]+conj(Z[n-i]), 2j*Y = Z[i]-conj(Z[n-i]).
      // Hence l=4|X|^2, r=4|Y|^2 and crossPower=4*Re(X*conj(Y)).
      // With the Hann window, p=(l+r)*2/n^2 is bin power in mean-square units:
      // a bin-centred sine of amplitude A contributes A^2/2 per channel in its
      // peak bin. Hann ENBW is 1.5 bins, so integrating the main lobe or the
      // full broadband spectrum overstates mean-square by that same 1.5x.
      let l=(re[i]+re[n-i])**2+(im[i]-im[n-i])**2,r=(re[i]-re[n-i])**2+(im[i]+im[n-i])**2;
      let p=(l+r)*2/(n*n),f=i*rate/n,level=powerDB(p);
      raw[i]=level;mag[i]=mag[i]<-135?level:mag[i]+(level-mag[i])*(level>mag[i]?Math.max(.55,smooth):smooth);
      peak[i]=Math.max(peak[i]-.17,mag[i]);
      powers[i]=p;
      this.leftPower[i]=l;this.rightPower[i]=r;
      this.crossPower[i]=(re[i]+re[n-i])*(im[i]+im[n-i])+(im[i]-im[n-i])*(re[n-i]-re[i]);
      if(f>=20&&f<=20000){
        if(p>max){max=p;pk=i;}
        sum+=p;ct+=p*f;
        const b=f<60?0:f<250?1:f<500?2:f<2000?3:f<6000?4:5;
        // Each bin is counted exactly once in its band. bands[b] is therefore
        // the summed L+R bin power of that band (20 Hz-20 kHz, Hann-weighted);
        // bands[b]/sum below cancels the window's bandwidth factor.
        bands[b]+=p;
        sums[3*b]+=l;sums[3*b+1]+=r;
        sums[3*b+2]+=this.crossPower[i];
      }
    }
    if(trackImage)this.updateImage();else this.mixStale=true;
    this.field=bands.map((p,b)=>{
      const m=stereoStats(sums[b*3],sums[b*3+1],sums[b*3+2]);
      // Display calibration retained for the six band metres and image groups:
      // summing p gives 1.5*(MS_L+MS_R); dividing by 3 (2 channels x Hann ENBW)
      // returns the band's average L/R mean-square, i.e. RMS on the dBFS scale.
      const dB=powerDB(p/3);
      const prev=this.field[b];
      const warn=dB>-72&&m.corr!=null&&m.corr<-.25;
      return {...m,dB,negative:warn?(prev?.negative||0)+1:0};
    });
    if(sum>1e-13){
      let acc=0;
      for(let i=Math.ceil(20*n/rate);i<n/2;i++){acc+=powers[i];if(acc>=sum*.85){roll=i*rate/n;break;}}
      let a=raw[pk-1],b=raw[pk],c=raw[pk+1],delta=pk>1&&c!=null?clamp(.5*(a-c)/(a-2*b+c||1),-.5,.5):0;
      this.main=(pk+delta)*rate/n;this.centroid=ct/sum;this.roll=roll;
      this.bands=bands.map(b=>b/sum);
    }else{this.main=this.centroid=this.roll=0;this.bands=bands;}
  }
  sample(f,ray=this.mag,step=0){
    const i=f*this.n/(this.rate||48000), a=clamp(i|0,1,ray.length-2);
    if(i>=ray.length)return -160;
    if(step>1){
      let m=ray[a];
      for(let j=Math.max(1,Math.round(i-step*.5));j<=Math.min(ray.length-1,Math.ceil(i+step*.5));j++)m=Math.max(ray[j],m);
      return m;
    }
    return ray[a]+(ray[a+1]-ray[a])*clamp(i-a);
  }
}
class Engine {
  constructor(rate,n){
    this.rate=rate;
    this.L=new Float32Array(32768);this.R=this.L.slice();this.idx=0;this.nonzero=0;
    this.fft=new FFT(n);this.mix=this.fft.mix;this.wl=new Weight(rate);this.wr=new Weight(rate);
    this.frame=Math.round(rate/40);this.hop=0;
    this.substep=Math.round(rate/500);this.sub=0;
    this.wave=new Float32Array(4*10500);this.wi=0;
    this.spec=new Float32Array(800*280).fill(-160);this.si=0;
    this.total=0;this.zeroFrames=0;this.side=0;
    this.bins=new Float64Array(1001);this.counts=new Uint32Array(1001);
    this.loud=[];this.history=[];this.partial=[];
    this.pkL=this.pkR=this.maxTP=this.truePk=this.rms=this.mom=this.short=this.int=-160;
    this.corr=this.width=this.balance=this.crest=0;
    this.dcL=this.dcR=0;
    this.clip=0;this.clearBlock();this.clearSub();
  }
  clearSub(){this.minL=this.minR=1e3;this.maxL=this.maxR=-1e3;}
  clearBlock(){
    this.power=this.sumL=this.sumR=this.cross=this.absL=this.absR=this.tp=this.leftDC=this.rightDC=0;
  }
  feed(data){
    let L=this.L,R=this.R,j=this.idx;
    for(let i=0;i<data.length;i+=2){
      let x=data[i]||0,y=data[i+1]||0;
      L[j]=x;R[j]=y;
      this.sumL+=x*x;this.sumR+=y*y;this.cross+=x*y;this.leftDC+=x;this.rightDC+=y;
      this.power+=this.wl.run(x)**2+this.wr.run(y)**2;
      this.absL=Math.max(this.absL,Math.abs(x));this.absR=Math.max(this.absR,Math.abs(y));
      if(Math.abs(x)>=1||Math.abs(y)>=1)this.clip++;
      this.minL=Math.min(this.minL,x);this.maxL=Math.max(this.maxL,x);
      this.minR=Math.min(this.minR,y);this.maxR=Math.max(this.maxR,y);
      if(++this.sub>=this.substep){
        let k=this.wi*4,a=this.wave;
        a[k]=this.minL;a[k+1]=this.maxL;a[k+2]=this.minR;a[k+3]=this.maxR;
        this.wi=(this.wi+1)%10500;this.sub=0;this.clearSub();
      }
      if(x||y||this.nonzero>0)for(let p=0;p<3;p++){
        let h=taps[p],u=0,v=0;
        for(let q=0;q<12;q++){let k=(j-q)&32767;u+=h[q]*L[k];v+=h[q]*R[k];}
        this.tp=Math.max(this.tp,Math.abs(u),Math.abs(v));
      }
      this.nonzero=x||y?12:Math.max(0,this.nonzero-1);
      j=(j+1)&32767;
      if(++this.hop>=this.frame){
        this.hop=0;this.idx=j;this.process();this.clearBlock();
      }
    }
    this.idx=j;
  }
  process(){
    const {rate,frame,fft}=this;
    this.total++;
    this.zeroFrames=this.absL+this.absR===0?this.zeroFrames+1:0;
    if(this.zeroFrames<=Math.ceil(fft.n/frame)+48||fft.main===undefined)
      fft.transform(this.L,this.R,this.idx,rate,prefs.smoothing);
    else if(this.zeroFrames===Math.ceil(fft.n/frame)+49){fft.peak.fill(-160);fft.mag.fill(-160);}
    // pl/pr are per-channel absolute sample peaks for this 25 ms block; the
    // 16-block window below follows the same 400 ms span as the loudness meter.
    this.partial.push({l:this.sumL,r:this.sumR,c:this.cross,k:this.power,pl:this.absL,pr:this.absR,x:this.leftDC,y:this.rightDC});
    if(this.partial.length>120)this.partial.shift();
    let l=0,r=0,c=0,k=0,h=0,pL=0,pR=0,x=0,y=0,m=this.partial.length;
    for(let i=0;i<m;i++){
      let a=this.partial[m-1-i];
      h+=a.k;
      if(i<16){l+=a.l;r+=a.r;c+=a.c;k+=a.k;pL=Math.max(pL,a.pl);pR=Math.max(pR,a.pr);x+=a.x;y+=a.y;}
    }
    let size=frame*Math.min(16,m),power=k/size;
    this.mom=lu(power);this.short=m>=120?lu(h/(frame*m)):-160;
    const stat=stereoStats(l,r,c);
    this.corr=stat.corr;this.balance=stat.balance;this.width=stat.width;this.side=stat.side;
    this.rms=powerDB((l+r)/(2*size));
    // Crest is per channel over the same <=16 frames: max(peak dBFS - RMS dBFS)
    // for L and R, then the larger of the two. Both channels are compared on
    // their own RMS, so a one-sided signal gets no +3 dB combined-RMS bias.
    // Silence gives 0 dB on both terms (both floors are -160 dB); the combined
    // this.rms reading above is unchanged for display and loudness history.
    this.crest=Math.max(db(pL)-powerDB(l/size),db(pR)-powerDB(r/size));
    this.dcL=x/size;this.dcR=y/size;
    this.pkL=Math.max(this.pkL-.66,db(this.absL));this.pkR=Math.max(this.pkR-.66,db(this.absR));
    this.truePk=Math.max(this.truePk-.38,db(Math.max(this.tp,this.absL,this.absR)));
    this.maxTP=Math.max(this.maxTP,this.truePk);
    if(this.total%4===0){
      if(m>=16&&this.mom>=-70){
        let b=clamp(Math.floor((this.mom+70)*10),0,1000);
        this.bins[b]+=power;this.counts[b]++;
        let v=0,t=0;
        for(let i=0;i<=1000;i++){v+=this.bins[i];t+=this.counts[i];}
        let gate=Math.max(0,Math.round((lu(v/t)+60)*10));
        for(let i=0;i<gate;i++){v-=this.bins[i];t-=this.counts[i];}
        this.int=lu(v/t);
      }
      this.history.push([this.mom,this.short,this.int,this.truePk,this.rms]);if(this.history.length>600)this.history.shift();
    }
    for(let i=0;i<280;i++){
      let f=hz(i/279);
      this.spec[this.si*280+i]=fft.sample(f,fft.raw,f*fft.n/rate*.025);
    }
    this.si=(this.si+1)%800;
  }
}
// A repeatable, silent calibration scene: coloured noise, impulses and moving resonances.
