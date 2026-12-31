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
    resetState();demo(false);await wait(1180);
    const rect=id=>$(id).getBoundingClientRect();
    let bg=0,tracks=0,rAFs=0,watch=false;
    const bgFn=drawAtmoScene,oldMix=MixField.prototype.update;
    drawAtmoScene=(...a)=>{bg++;return bgFn(...a)};
    MixField.prototype.update=function(...args){tracks++;return oldMix.apply(this,args)};
    const bench=async label=>{
      const stamps=[];let stopped=false;
      const frame=t=>{if(!stopped){stamps.push(t);requestAnimationFrame(frame)}};
      await wait(380);bg=tracks=0;let initial=fieldView.draws,at=performance.now();
      requestAnimationFrame(frame);await wait(2000);stopped=true;
      const gaps=stamps.slice(1).map((t,i)=>t-stamps[i]).sort((a,b)=>a-b);
      const b={ms:Math.round(performance.now()-at),bg,tracks,field:fieldView.draws-initial,frames:stamps.length,p95gap:Math.round(gaps[Math.floor(.95*gaps.length)]||0)};
      qa('BENCH '+label+' '+JSON.stringify(b));return b;
    };
    await bench('home');
    showView('stage',{instant:true});await wait(670);await bench('split');
    freeze();await wait(300);const idle=await bench('frozen');
    check(idle.field<=1&&idle.bg<=1,'freeze suspends redundant scene work');freeze();
    showView('monitor',{instant:true});await wait(580);
    showView('lyrics');showView('monitor');await wait(950);
    check(view==='monitor','rapid lyrics then home honors latest request',view);
    showView('monitor',{instant:true});await wait(220);
    $('theme').click();$('theme').click();await wait(930);
    check(!prefs.dark&&!document.body.classList.contains('night'),'two immediate theme clicks restore original');
    resetState();await wait(200);$('settings').click();
    menu.querySelector('.group button:nth-child(2)').click();await wait(940);
    check(prefs.dark&&menu.querySelector('.group button:nth-child(2)').classList.contains('selected'),'settings selection matches committed theme');
    closeMenu(true);
    showView('stage',{instant:true});await wait(550);
    expandField(true,true);key('PageDown');await wait(280);
    check(prefs.deck==='spectrum','expanded field blocks background paging');
    expandField(false,true);
    setDeck('spectrum',true);showView('lyrics',{instant:true});await wait(280);
    key('Escape');await wait(760);check(view==='stage','Esc returns to previous split view');
    showView('monitor',{instant:true});showView('lyrics',{instant:true});await wait(380);
    key('Escape');await wait(760);check(view==='monitor','Esc returns to previous monitor view');
    showView('monitor',{instant:true});await wait(440);openCollection('queue');await wait(450);
    const ref={libraryId:'probe123',title:'QA',format:'WAV'};
    const fav=aurFavorites();fav.items=[ref];aurPickRef(ref,$('queueSave'),'QA');menu.querySelector('.opt').click();await wait(200);
    check(!playlistHas(fav,ref),'picker removes by id');fav.items=[];savePlaylists();
    aurPickRef(ref,$('queueSave'),'QA');key('Escape');await wait(265);
    check(aurPlaylist.open&&!anchor,'Escape only dismisses nested popup');
    openCollection('queue');key('Digit3');await wait(740);
    check(view==='monitor'&&aurPlaylist.open,'drawer blocks workspace keyboard shortcuts');
    closeCollection();await wait(335);resetState();await wait(470);
    change('n',4096);toggleOverlay(true);await wait(780);showView('stage',{instant:true});expandField(true,true);
    settings(true);[...menu.querySelectorAll('button')].find(x=>x.textContent.includes('恢复默认播放器设置')).click();await wait(650);
    check(view==='monitor'&&engine.fft.n===DEFAULT.n&&!document.body.classList.contains('field-expanded')&&!$('dashboard').inert&&prefs.view===view,'restore resets view, focus and FFT engine');
    resetState();await wait(350);
    for(const sz of ['928x600','1050x680','1180x725','1280x800']){
      send('size:'+sz);await wait(385);
      const left=document.querySelector('.toolbar').getBoundingClientRect().left;
      check(rect('views').right<=left+1,'masthead separation '+sz,Math.round(left-rect('views').right));
      check(rect('list').right<innerWidth&&rect('emptyPlayer').width>80,'footer separation '+sz);
      if(sz==='928x600')await capture('compact');
      if(sz==='1050x680')await capture('medium');
    }
    send('size:928x600');showView('stage',{instant:true});await wait(420);await capture('split-sm');
    for(const id of prefs.layout){
      setDeck(id,true);await wait(90);
      const h=$(id).querySelector('.heading');
      check(h.scrollWidth<=h.clientWidth+2&&rect(id).bottom<=rect('fieldLayer').top+4,'compact split header and gap '+id,h.scrollWidth+'/'+h.clientWidth);
    }
    send('size:1440x900');resetState();await wait(400);
    $('downloads').click();await wait(680);
    const lib=window.HeliosLibrary;
    check(getComputedStyle($('downloads').querySelector('svg')).stroke!=='none','library icon visible');
    const pick=document.querySelector('#libList .libAddBtn');
    if(pick){pick.click();key('Escape');await wait(220);check(lib.state.open&&!anchor,'Escape closes library picker before library')}
    closeMenu(true);lib.closeLibrary();await wait(500);
    showView('stage');showView('lyrics');$('theme').click();await wait(1250);
    check(view==='lyrics'&&prefs.dark&&!window.__themeVT&&!window.__aurVT&&!document.documentElement.classList.contains('theme-vt'),'overlapping theme and navigation settle');
    resetState();demo(false);await wait(450);
    qa('SUMMARY PASS='+pass+' FAIL='+fail);
  }catch(err){qa('CATCH '+err.stack)}
  send('close');
},1550);
