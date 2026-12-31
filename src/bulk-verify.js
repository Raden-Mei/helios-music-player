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
    resetState();demo(false);await wait(610);
    const lib=window.HeliosLibrary,box=$('libList'),q=$('libSearch'),rows=()=>[...box.querySelectorAll('.libItem')];
    const fixture=[{libraryId:'f2',name:'Café 月光.wav',title:'Café 月光',format:'WAV'},{libraryId:'f1',name:'同名.wav',title:'同名',format:'WAV'}];
    localStorage.removeItem(AUR_LIB_KEY);localStorage.setItem(AUR_LEGACY_KEY,JSON.stringify({playlists:[{id:'favorites',system:true,items:fixture}]}));loadPlaylists();
    const search=s=>{q.value=s;q.dispatchEvent(new Event('input',{bubbles:true}))};
    const press=(code,key,ctrlKey=false)=>q.dispatchEvent(new KeyboardEvent('keydown',{code,key,ctrlKey,cancelable:true,bubbles:true}));
    const time=performance.now();
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyK',key:'k',ctrlKey:true,cancelable:true}));
    let heartbeats=0;
    const interval=setInterval(()=>heartbeats++,8);
    await Promise.all([lib.ensureReady(),lib.ensureReady()]);
    clearInterval(interval);
    const cold={...lib.state.stats,roundTrip:Math.round(performance.now()-time),heartbeats};
    qa('BENCH cold '+JSON.stringify(cold));
    await wait(310);
    check(lib.state.items.length===6000&&!lib.state.busy&&!lib.state.stats.truncated&&heartbeats>0,'6000 indexed, UI event loop active during scan');
    check(rows().length>0&&rows().length<30&&box.scrollHeight>300000,'bounded DOM, full virtual height',rows().length+' rows');
    check(document.activeElement===q,'Ctrl+K opens and focuses search');
    check(aurFavorites().items[0].libraryId.startsWith('t')&&aurFavorites().items[1].libraryId==='f1'&&localStorage.getItem(AUR_LEGACY_KEY).includes('f2'),'migrate unique legacy track only, preserve v1 data');
    const stamp=lib.state.items.map(x=>x.id).join('/');
    const warmStart=performance.now();$('libRescan').click();await lib.ensureReady();
    qa('BENCH rescan '+JSON.stringify({...lib.state.stats,roundTrip:Math.round(performance.now()-warmStart)}));
    check(lib.state.stats.reused===6000&&lib.state.stats.unchanged&&lib.state.items.map(x=>x.id).join('/')===stamp,'stable ID and all entries reused');
    search('月光 ＣＡＦＥ');check(lib.state.matches===1&&rows()[0].querySelector('.libLike.active'),'fullwidth + accents + independent terms');
    const hit=lib.state.items.find(it=>it.name.includes('月光'));
    check(lib.matchFile({name:hit.name,size:hit.size,lastModified:hit.modified})===hit&&!lib.matchFile({name:'同名.wav',size:hit.size,lastModified:hit.modified}),'unique drag match, ambiguous match rejected');
    q.dispatchEvent(new Event('compositionstart'));search('zzz');check(lib.state.matches===1,'IME preedit deferred');
    q.dispatchEvent(new Event('compositionend'));check(lib.state.matches===0&&!rows().length,'IME committed once');
    search('wave 4013 组别5');check(lib.state.matches===1,'multi-field narrowing');
    search('wave');check(lib.state.matches===5997,'backspace widens results');
    const timings=[];let maxRows=0;
    for(let j=0;j<10;j++){
      for(const term of ['','w','wave','wave 4','wave 40','wave 401','wave 4013','wave 40','月光','study 组别7']){
        const st=performance.now();search(term);void box.offsetHeight;
        timings.push(performance.now()-st);maxRows=Math.max(maxRows,rows().length);
      }
      await wait(12);
    }
    timings.sort((a,b)=>a-b);
    qa('BENCH search '+JSON.stringify({n:timings.length,medianMs:+timings[50].toFixed(2),p95Ms:+timings[94].toFixed(2),maxMs:+timings[99].toFixed(2),maxRows}));
    check(maxRows<=26,'search DOM bounded through 100 runs');
    search('');box.scrollTop=box.scrollHeight;await wait(200);
    check(rows().at(-1)?.getAttribute('aria-posinset')==='6000','last row reachable');
    const last=rows().at(-1),lastId=last.dataset.id,pos=box.scrollTop;
    last.querySelector('.libLike').click();
    check(last.querySelector('.libLike.active')&&box.scrollTop===pos&&aurFavorites().items.at(-1).libraryId===lastId,'like does not reset scroll');
    $('libLiked').click();check(lib.state.matches===2&&$('libLikedCount').textContent==='2','likes-only excludes unmatched reference');
    box.querySelector('.libLike').click();check(lib.state.matches===1&&!$('libUndo').hidden,'unlike from filter');
    $('libUndo').click();check(lib.state.matches===2&&$('libUndo').hidden,'undo restores item');
    $('libLiked').click();search('study 4013');press('ArrowDown','ArrowDown');press('KeyD','d',true);
    const id=rows()[0].dataset.id;
    check(rows()[0].classList.contains('cursor')&&rows()[0].querySelector('.libLike.active'),'keyboard selection and favorite');
    lib.closeLibrary(true);loadPlaylists();lib.openLibrary();await wait(450);
    check(playlistHas(aurFavorites(),{libraryId:id})&&box.querySelector('.libLike.active'),'favorites restored from storage');
    search('study 00');await wait(300);send('shot:bulk-light');await wait(350);
    prefs.dark=true;applyAppearance();send('size:928x600');await wait(520);
    const firstRow=rows()[0],bounds=$('libraryPanel').getBoundingClientRect();
    check(bounds.top>0&&bounds.bottom<innerHeight&&firstRow.offsetHeight===52&&box.clientHeight>120,'compact layout at 928x600');
    check(firstRow.getBoundingClientRect().bottom<=box.getBoundingClientRect().bottom&&box.scrollWidth===box.clientWidth,'no horizontal overflow');
    check($('libRoots').scrollHeight<=$('libRoots').clientHeight+1,'root chip not clipped');
    send('shot:bulk-compact');await wait(560);
    search('');$('libBatch').click();$('libAll').click();
    check(lib.place().marked.length===6000,'batch selection across all virtual rows');
    $('libAppend').click();lib.closeLibrary(true);openCollection('queue');await wait(200);
    const list=$('queueList');
    check(JSON.parse(localStorage.getItem(AUR_SESSION_KEY)).items.length===6000,'all 6000 entries saved for resume');
    check(list.querySelectorAll('.ctRow').length<=32&&queue.length===6000&&list.scrollHeight>350000,'bounded long play queue');
    $('removeStartqueue').click();$('removeAll').click();list.scrollTop=list.scrollHeight;await wait(200);
    const endRow=list.querySelector('.ctRow[data-index="5999"]');
    check(endRow?.getAttribute('aria-checked')==='true','all selection includes last queue page');
    endRow?.click();$('removeDone').click();$('removeDone').click();
    check(queue.length===1&&list.querySelectorAll('.ctRow').length===1,'remove 5999 tracks across windows');
    closeCollection(true);
  }catch(err){qa('CATCH '+err.stack)}
  qa('SUMMARY PASS='+pass+' FAIL='+fail);
  send('close');
},1220);