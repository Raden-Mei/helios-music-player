// PCM stereo imaging. Track salient spectral groups, not instruments or physical coordinates.
// Power sums have the same Hann normalisation as the six independent meter bands.
const MIX_LIMIT=12;
function spatialSum(){
  return {p:0,l:0,r:0,c:0,logSum:0,squareSum:0,peaks:0,low:Infinity,high:0};
}
function addSpectrum(g,fft,k,b){
  const p=fft.powers[k],lg=b[k];
  g.p+=p;g.l+=fft.leftPower[k];g.r+=fft.rightPower[k];g.c+=fft.crossPower[k];
  g.logSum+=p*lg;g.squareSum+=p*lg*lg;
}
function combineGroup(g,a){
  g.p+=a.p;g.l+=a.l;g.r+=a.r;g.c+=a.c;g.peaks+=a.peaks;
  g.logSum+=a.logSum;g.squareSum+=a.squareSum;
  g.low=Math.min(g.low,a.low);g.high=Math.max(g.high,a.high);
}
function describeGroup(g){
  const m=stereoStats(g.l,g.r,g.c);
  Object.assign(g,m);
  g.dB=powerDB(g.p/3);
  g.pitch=g.logSum/g.p;
  g.span=Math.sqrt(Math.max(0,g.squareSum/g.p-g.pitch*g.pitch));
  g.frequency=2**g.pitch;
  return g;
}
function spatiallyClose(a,b,tolerance){
  if(Math.abs(a.balance-b.balance)>tolerance)return false;
  // Correlation is unreliable in a nearly absent channel.
  if(Math.max(Math.abs(a.balance),Math.abs(b.balance))>.89)return true;
  return Math.abs((a.corr??0)-(b.corr??0))<.34;
}
class MixField {
  constructor(n){
    this.ticks=0;this.serial=0;this.objects=[];this.observations=[];
    this.logHz=new Float64Array(n/2);this.prefix=new Float64Array(n/2+1);
    this.mark=new Uint8Array(n/2);this.zones=new Uint8Array(n/2);
    this.rest=Array.from({length:40},spatialSum);
  }
  tune(fft){
    this.rate=fft.rate;
    const step=fft.rate/fft.n;
    for(let i=1;i<this.logHz.length;i++){
      this.logHz[i]=Math.log2(step*i);
      this.zones[i]=clamp(Math.floor(4*(this.logHz[i]-Math.log2(20))),0,39);
    }
  }
  update(fft){
    if(this.rate!==fft.rate)this.tune(fft);
    const p=fft.powers,bin=fft.rate/fft.n;
    const first=Math.max(1,Math.ceil(20/bin)),end=Math.min(p.length,Math.floor(20000/bin)+1);
    const prefix=this.prefix,mark=this.mark;
    let max=0;
    prefix[first]=0;
    for(let i=first;i<end;i++){max=Math.max(max,p[i]);prefix[i+1]=prefix[i]+p[i]}
    if(max<1e-15||prefix[end]<3e-8){this.follow([]);return}
    const candidates=[];
    // Compare the three-bin Hann main lobe with the local shoulders. Flat spectra
    // stay in the residual instead of generating a new point for every random bin.
    const floor=Math.max(4e-9,max*1e-4);
    for(let i=first;i<end;i++){
      if(p[i]<floor||p[i]<p[i-1]||p[i]<p[i+1])continue;
      const l=Math.max(first,i-8),r=Math.min(end,i+9);
      const core=prefix[Math.min(end,i+2)]-prefix[Math.max(first,i-1)];
      const noise=(prefix[r]-prefix[l]-core)/Math.max(1,r-l-3);
      if(core<noise*22&&p[i]<.048*max)continue;
      candidates.push(i);
    }
    candidates.sort((a,b)=>p[b]-p[a]);
    mark.fill(0,first,end);
    const lines=[];
    for(let m=0;m<Math.min(candidates.length,64);m++){
      const i=candidates[m];if(mark[i])continue;
      const a=spatialSum();
      for(let j=Math.max(first,i-2);j<Math.min(end,i+3);j++){
        if(mark[j])continue;
        mark[j]=1;addSpectrum(a,fft,j,this.logHz);
      }
      const u=fft.raw[i-1],v=fft.raw[i],w=fft.raw[i+1];
      const offset=i>1&&w!=null?clamp(.5*(u-w)/(u-2*v+w||1),-.5,.5):0;
      a.root=a.low=a.high=(i+offset)*bin;
      a.peaks=1;lines.push(describeGroup(a));
    }
    // Test integer relationships *after* the stereo test. A left tone must
    // never absorb a right tone, even at an exact multiple of its frequency.
    lines.sort((a,b)=>a.root-b.root);
    const groups=[];
    for(const a of lines){
      let best=null,score=Infinity;
      for(const g of groups){
        if(!spatiallyClose(g,a,.15))continue;
        const multiple=Math.round(a.root/g.root);
        if(multiple<2||multiple>192||g.p<a.p*.012)continue;
        const error=Math.abs(a.root-multiple*g.root);
        const tolerance=Math.min(g.root*.16,Math.max(.76*bin,Math.min(.012*a.root,bin*1.8)));
        // High multiples need support from previous partials.
        if(error>tolerance||multiple>14&&g.peaks<3)continue;
        const cost=error/tolerance+.11*Math.log2(multiple)+Math.abs(g.balance-a.balance);
        if(cost<score){score=cost;best=g}
      }
      if(best){combineGroup(best,a);describeGroup(best)}
      else groups.push(a);
    }
    // Consolidate unresolved neighbours that share a stereo signature. This
    // partitions spectral energy once, without non-physical left/right copies.
    groups.sort((a,b)=>b.p-a.p);
    const tones=[];
    for(const a of groups){
      const near=tones.find(b=>Math.abs(a.pitch-b.pitch)<.94&&spatiallyClose(a,b,.255));
      if(near){combineGroup(near,a);describeGroup(near)}else tones.push(a);
    }
    const zones=this.rest;
    for(let i=0;i<zones.length;i++){
      const g=zones[i];g.p=g.l=g.r=g.c=g.logSum=g.squareSum=g.peaks=0;
      g.low=Infinity;g.high=0;
    }
    for(let i=first;i<end;i++){
      if(mark[i]||p[i]<max*1e-9)continue;
      const g=zones[this.zones[i]];
      addSpectrum(g,fft,i,this.logHz);
      g.low=Math.min(g.low,i*bin);g.high=i*bin;
    }
    // Grow diffuse regions about energy maxima, with no fixed number or
    // position of layers. Narrow residuals under a strong peak are suppressed.
    let residual=zones.filter(g=>g.p>Math.max(9e-8,max*.0015)).map(describeGroup);
    residual.sort((a,b)=>b.p-a.p);
    const beds=[];
    for(const a of residual){
      const found=beds.find(b=>Math.abs(b.pitch-a.pitch)<1.72&&Math.abs(a.balance-b.balance)<.42);
      if(found){combineGroup(found,a);describeGroup(found)}
      else beds.push(describeGroup({...a,bed:true}));
    }
    // Preserve a quiet, stable component over a random isolated spike.
    for(const a of beds)a.bed=true;
    let obs=tones.concat(beds).filter(g=>g.dB>=-72&&g.p>max*.00045);
    for(const a of obs){
      a.bed=!!a.bed;
      a.anchor=a.bed?a.pitch:Math.log2(a.root);
      a.height=a.bed?a.pitch:.7*a.anchor+.3*a.pitch;
      const known=this.objects.some(t=>t.bed===a.bed&&Math.abs(t.anchor-a.anchor)<.28&&Math.abs(t.balance-a.balance)<.36&&t.age>2);
      a.rank=a.dB-(a.bed?2:0)+(known?5:0);
    }
    obs.sort((a,b)=>b.rank-a.rank);
    const chosen=[];
    for(const a of obs){
      if(a.bed&&chosen.filter(b=>b.bed).length>=3)continue;
      const prev=!a.bed&&chosen.find(b=>!b.bed&&Math.abs(b.balance-a.balance)<.28&&Math.abs(b.height-a.height)<.77&&Math.abs((b.corr??0)-(a.corr??0))<.86);
      if(prev){
        combineGroup(prev,a);describeGroup(prev);
        prev.height=.7*prev.anchor+.3*prev.pitch;
        continue;
      }
      if(a.rank<obs[0].rank-36)continue;
      chosen.push(a);if(chosen.length>=MIX_LIMIT-3)break;
    }
    this.follow(chosen);
  }
  follow(obs){
    this.ticks++;this.observations=obs;
    const old=this.objects;
    // Match by pitch, stereo location, correlation sign and texture, not
    // loudness rank. A crescendo must not exchange two objects' identities.
    const pairs=[];
    for(const t of old){
      t.hit=false;
      for(const a of obs){
        if(a.bed!==t.bed)continue;
        const df=Math.abs(t.anchor-a.anchor),dp=Math.abs(t.balance-a.balance);
        if(df>(a.bed?1.95:.64)||dp>.66)continue;
        const cost=df+dp*.86+.125*Math.abs((t.corr??0)-(a.corr??0))+.024*t.misses;
        pairs.push({t,a,cost});
      }
    }
    pairs.sort((a,b)=>a.cost-b.cost);
    for(const {t,a} of pairs)if(!t.hit&&!a.used)this.set(t,a,false);
    for(const t of old)if(!t.hit){
      t.misses++;t.attack*=.66;t.fade*=t.misses<3 ? .88 : .69;
    }
    this.objects=old.filter(t=>t.fade>.055&&t.misses<10);
    const peak=obs.reduce((p,a)=>Math.max(p,a.dB),-100);
    for(const a of obs){
      if(a.used)continue;
      if(this.objects.length>=MIX_LIMIT){
        let idx=-1,lowest=Infinity;
        this.objects.forEach((t,j)=>{if(!t.hit&&t.fade<lowest&&(t.fade<.34||a.dB>t.dB+6)){lowest=t.fade;idx=j}});
        if(idx<0)break;
        this.objects.splice(idx,1);
      }
      const t={id:++this.serial,age:0,fade:0,quiet:a.dB<peak-10};this.set(t,a,true);this.objects.push(t);
    }
    const reference=Math.max(-64,...obs.map(a=>a.dB));
    for(const t of this.objects){
      // Front/back is a perceptual drawing heuristic, never a distance reading.
      const focus=clamp(1-(reference-t.dB)/32);
      const diffuse=clamp(.53*t.width+(t.bed ? .42 : 0)+.16*t.side);
      const z=clamp(.12+1.22*(focus-.5)-.96*diffuse+.25*t.attack,-1.17,.95);
      t.depth=t.depth==null?z:t.depth+.16*(z-t.depth);
    }
  }
  set(t,a,initial){
    a.used=true;t.hit=true;t.age++;t.misses=0;
    t.fade+=(t.quiet&&t.age<3 ? .078:.45)*(1-t.fade);
    t.attack=initial ? .36:Math.max(t.attack*.69,clamp((a.dB-t.lastLevel-1.5)/12));
    t.lastLevel=a.dB;t.bed=a.bed;t.peaks=a.peaks;t.root=a.root;t.low=a.low;t.high=a.high;
    t.corr=a.corr;t.side=a.side;
    const state=phaseStyle(t,a);
    if(state===t.pending)t.phaseFrames++;else{t.pending=state;t.phaseFrames=1}
    if(initial||t.phaseFrames>=5)t.phaseState=state;
    for(const k of ['balance','width','height','anchor','span','dB']){
      const k0=k==='dB'?(a.dB>t.dB ? .55 : .21):a.bed ? .14 : .31;
      t[k]=initial?a[k]:t[k]+k0*(a[k]-t[k]);
    }
  }
}

// Hysteresis keeps brief cross-talk from switching the material every frame.
function phaseStyle(t,a){
  const c=a.corr;
  if(c===null||a.bed||Math.abs(a.balance)>.91)return 'normal';
  if(c<(t.phaseState==='opposed'?-.52:-.75))return 'opposed';
  if(a.peaks===1&&a.width>.64&&Math.abs(c)<(t.phaseState==='wide' ? .46:.25))return 'wide';
  return 'normal';
}
