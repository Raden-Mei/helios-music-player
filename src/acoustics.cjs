const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const meter=vm.runInThisContext(fs.readFileSync(__dirname+'/engine.js','utf8')+'\n'+fs.readFileSync(__dirname+'/mix.js','utf8')+`
((rate,n,f,lr)=>{
  const fft=new FFT(n),l=new Float32Array(n),r=l.slice();
  for(let i=0;i<n;i++){
    let p=2*Math.PI*f*i/rate;
    l[i]=.5*Math.sin(p)*lr[0];r[i]=.5*Math.sin(p+lr[2])*lr[1];
  }
  for(let i=0;i<9;i++)fft.transform(l,r,0,rate,.25);
  let b=f<60?0:f<250?1:f<500?2:f<2000?3:f<6000?4:5;
  return fft.field[b];
})`);
for(const [label,p,pan,corr,width] of [
  ['mono',[1,1,0],0,1,0],['anti',[1,1,Math.PI],0,-1,0],
  ['right',[0,1,0],1,null,0],['left',[1,0,0],-1,null,0],
  ['offset',[.5,1,0],1/3,1,0],['quadrature',[1,1,Math.PI/2],0,0,1]]){
  for(let f of [40,120,330,1000,3500,12000]){
    let s=meter(48000,16384,f,p);
    assert(Math.abs(s.balance-pan)<.001);
    assert(corr===null?s.corr===null:Math.abs(s.corr-corr)<.001);
    assert(Math.abs(s.width-width)<.002);
    assert(Math.abs(s.dB-10*Math.log10((p[0]**2+p[1]**2)/16))<.03);
    assert.equal(s.negative>8,label==='anti');
    if(f===1000)console.log(label,s);
  }
}
console.log('PASS 6 bands x 6 stereo cases');
