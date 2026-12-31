const fs=require('fs');
const assert=require('node:assert/strict');
const {runInThisContext}=require('node:vm');
runInThisContext(fs.readFileSync(__dirname+'/engine.js','utf8')+'\n'+fs.readFileSync(__dirname+'/mix.js','utf8')+'\nlet engine,prefs={smoothing:.23}; globalThis.run=function(rate,hz0,side,sec){engine=new Engine(rate,8192);for(let j=0;j<sec*40;j++){let a=new Float32Array(2*engine.frame);for(let i=0;i<engine.frame;i++){let v=.5*Math.sin(TAU*hz0*(j*engine.frame+i)/rate);a[i*2]=v;a[i*2+1]=side*v}engine.feed(a)} return [engine.fft.main,Math.max(...engine.fft.raw),engine.rms,engine.maxTP,engine.corr,engine.width,engine.int,engine.short,engine.mom,engine.crest]}');
for(let rate of [44100,48000,96000]){
 console.time(String(rate));
 let a=run(rate,1000,1,4);console.log(rate,a);console.timeEnd(String(rate));
 assert(Math.abs(a[0]-1000)<.5);assert(Math.abs(a[2]+9.031)<.02);assert(Math.abs(a[3]+6.02)<.1);
 assert(Math.abs(a[6]+6.03)<.15);assert(Math.abs(a[8]-a[6])<.01);
 assert(Math.abs(a[4]-1)<1e-6);assert(a[5]===0);
}
let b=run(48000,1000,-1,1);console.log('opposite polarity',b);
assert(b[4]<-.99999);assert(b[5]<1e-5);
let m=run(48000,1000,0,1);console.log('left-only',m);
assert(Math.abs(m[6]+9.04)<.1);
assert.equal(m[4],null);assert.equal(m[5],0);
console.log('PASS 3 sample rates, polarity and single-channel');
