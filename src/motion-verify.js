const qa=s=>window.chrome.webview.postMessage('log:'+s);
window.onerror=(message,url,line,col,err)=>qa('ERROR '+message+' '+line+':'+col+' '+(err&&err.stack));
window.onunhandledrejection=e=>qa('REJECT '+(e.reason&&e.reason.stack||e.reason));
window.addEventListener('unhandledrejection',e=>qa('REJECT_EVENT '+(e.reason&&e.reason.stack||e.reason)));
let pass=0,fail=0;
function check(ok,label,extra=''){ok=!!ok;if(ok)pass++;else fail++;qa((ok?'PASS ':'FAIL ')+label+(extra?' :: '+extra:''))}
setTimeout(()=>window.chrome.webview.postMessage('close'),130000);
function tone(name,hz){
  let rate=48000,len=rate*7,buf=new ArrayBuffer(44+len*4),d=new DataView(buf);
  const str=(i,s)=>{for(let j=0;j<s.length;j++)d.setUint8(i+j,s.charCodeAt(j))};
  str(0,'RIFF');d.setUint32(4,36+4*len,true);str(8,'WAVEfmt ');d.setUint32(16,16,true);
  d.setUint16(20,1,true);d.setUint16(22,2,true);d.setUint32(24,rate,true);d.setUint32(28,4*rate,true);d.setUint16(32,4,true);d.setUint16(34,16,true);str(36,'data');d.setUint32(40,len*4,true);
  for(let i=0;i<len;i++){let v=Math.round(16384*Math.sin(Math.PI*2*hz*i/rate));d.setInt16(44+i*4,v,true);d.setInt16(46+i*4,v,true)}
  return new File([buf],name+'.wav',{type:'audio/wav'});
}
setTimeout(async()=>{
  const wait=t=>new Promise(r=>setTimeout(r,t));
  const waitFor=async(fn,ms=8000)=>{const end=performance.now()+ms;while(performance.now()<end){try{if(fn())return true}catch{}await wait(100)}return false};
  const capture=async(name,opts={})=>{
    await wait(opts.delay||360);$('toast')?.classList.remove('show');if(!opts.keepMenu)closeMenu(true);await wait(220);
    qa('shot '+name+' view='+view+' '+innerWidth+'x'+innerHeight+' mode='+mode);window.chrome.webview.postMessage('shot:'+name);await wait(480);
  };
  const key=(code,key)=>document.dispatchEvent(new KeyboardEvent('keydown',{code,key:key||code,bubbles:true}));
  const resetState=(target='monitor')=>{
    if(window.__themeVT){try{window.__themeVT.skipTransition()}catch{}window.__themeVT=null;document.documentElement.classList.remove('theme-vt')}
    if(window.__aurVT){try{window.__aurVT.skipTransition()}catch{}window.__aurVT=null}
    const d=JSON.parse(JSON.stringify(DEFAULT));Object.assign(prefs,d);prefs.dark=false;prefs.view=target;save();
    applyAppearance();arrange();
    if(typeof aurPlaylist!=='undefined'&&aurPlaylist.open)closeCollection();
    showView(target,{instant:true,force:true});closeMenu(true);
  };

  try{
    send('size:1440x900');send('dpr:1');await wait(500);
    resetState();prefs.overlay=false;demo(false);showView('monitor',{instant:true,force:true});await wait(1200);
    const label=typeof beginPageMotion==='function'?'live':'prior';
    const rect=el=>{const t=getComputedStyle(el);return [el.id,t.display,t.visibility,t.opacity,t.filter,t.backdropFilter].join(' ')};
    for(const [from,to] of [['monitor','lyrics'],['stage','monitor']]){
      showView(from,{instant:true,force:true});await wait(580);
      const t=performance.now();
      document.querySelector('[data-go="'+to+'"]').click();
      for(const ms of [90,230,415,780]){
        await wait(Math.max(0,t+ms-performance.now()));
        const el=$(prefs.deck);
        const anim=document.getAnimations().filter(a=>a.effect.pseudoElement?.includes('view-transition'));
        check(!anim.length&&[...all('#dashboard article'),$('fieldLayer')].every(e=>getComputedStyle(e).filter==='none'),from+' to '+to+' '+ms+'ms no blur or snapshots');
        qa('frame '+from+'-'+to+' '+Math.round(performance.now()-t)+'ms snapshots '+anim.length+' '+[$('dashboard'),el,$('fieldLayer'),$('lyrics')].map(rect).join(' / '));
        send('shot:'+label+'-'+to+'-'+ms);
      }
      check(!pageMotion&&!document.body.classList.contains('page-motion')&&view===to&&$('fieldLayer').getClientRects().length===0,'field fully removed '+to);
      if(to==='lyrics')check(!$('dashboard').getClientRects().length,'dashboard removed from layout');
      await wait(240);
    }
    for(const dark of [false,true]){
      prefs.dark=dark;applyAppearance();
      for(const v of ['monitor','lyrics','stage']){
        for(let i=0;i<9;i++){showView(['lyrics','stage','monitor'][i%3]);await wait(46+(i%3)*56)}
        showView(v);await wait(620);
        check(view===v&&!pageMotion&&!document.querySelector('.page-motion')&&!document.getAnimations().some(a=>a.effect?.pseudoElement?.includes('view-transition'))&&document.querySelector('#views .active')?.dataset.go===v,'interruptions '+dark+' '+v);
      }
    }
    showView('lyrics');await wait(50);key('Escape');await wait(610);
    check(view==='stage'&&!pageMotion,'immediate Escape preserves reader origin');
    showView('monitor');await wait(62);window.dispatchEvent(new Event('resize'));await wait(480);
    check(view==='monitor'&&!pageMotion,'resize commits latest target');
    toggleOverlay(true);showView('stage');await wait(520);showView('monitor');await wait(580);
    check(getComputedStyle($('fieldLayer')).backdropFilter==='none'&&document.body.classList.contains('overlay-on')&&!pageMotion,'overlay restores transparent background');
    const orig=window.matchMedia;window.matchMedia=q=>q.includes('reduced-motion')?{matches:true}:orig.call(window,q);
    showView('lyrics');check(!pageMotion&&view==='lyrics'&&!$('dashboard').getClientRects().length,'reduced motion');window.matchMedia=orig;
  }catch(e){qa('CATCH '+e.stack)}
  qa('SUMMARY '+JSON.stringify({pass,fail}));
  send('close');
},1050);
