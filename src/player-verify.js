// Run the same isolated QA build four times. See test-player.ps1.
(()=>{
  const post=s=>window.chrome.webview.postMessage(s),log=s=>post('log:'+s);
  window.onerror=(m,u,l,c,e)=>log('ERROR '+m+' '+l+' '+e?.stack);
  window.onunhandledrejection=e=>log('REJECT '+(e.reason?.stack||e.reason));
  const delay=t=>new Promise(r=>setTimeout(r,t));
  async function until(fn,t=6500){for(let i=0;i<t;i+=80){if(fn())return true;await delay(80)}return false}
  const check=(ok,name)=>log((ok?'PASS ':'FAIL ')+name);
  const snap=async name=>{await delay(440);$('toast').classList.remove('show');post('shot:'+name);await delay(1150)};
  setTimeout(async()=>{
    const step=1+Number(localStorage.getItem('qaPhase')||0);
    log('PHASE '+step);
    try{
      post('dpr:1');post('size:1366x824');await delay(460);
      const lib=HeliosLibrary,q=$('libSearch');
      await until(()=>!aurRestoringSession&&!lib.state.busy);
      const search=s=>{q.value=s;q.dispatchEvent(new Event('input'));return lib.state.matches};
      const first=()=>document.querySelector('.libItem');
      const click=id=>$(id).click();
      const state=()=>JSON.stringify({mode,current,paused:audio.paused,pos:audio.currentTime,queue:queue.map(f=>[f.name,!!f._offline]),dark:prefs.dark,view,q:q.value,open:lib.state.open});
      log(state());prefs.volume=0;volume();
      if(step===1){
        standby();await snap('player-home');
        change('dark',true);await delay(950);await snap('player-night');change('dark',false);await delay(900);
        check(!document.querySelector('.brand svg,#standby svg')&&!$('standby').hidden&&engine.total===0&&document.title.includes('Helios'),'Helios idle view without synthetic data');
      }
      if(step===1){
        post('qa:pick');
        check(await until(()=>queue[0]?._libraryId&&queue[0]._aurMeta.hasCover),'native input file + sibling cover outside library');
        check(await until(()=>current===0&&mode==='file'&&audio.duration>4&&!audio.paused),'direct file playback');log(state());audio.pause();
        check(queue[0]?._aurMeta?.title==='Northern Gate','direct import tags');
        click('cover');await delay(600);
        check($('sleeve').open&&$('sleeveArt').firstChild.naturalWidth>120,'album art viewer decodes full-size PNG');
        await snap('player-cover');$('sleeve').close();
        click('downloads');await lib.ensureReady();
        check(search('Gate 73')===1&&search('Harbor Ambient')===1&&search('Glass 1997')===1&&search('track:73')===1,'multi-field search and track number');
        search('');await delay(700);
        const covers=Array.from($('libList').querySelectorAll('img'));
        log('covers '+JSON.stringify(lib.state.items.map(t=>[t.name,t.hasCover,t.artVersion])));
        check(covers.filter(i=>i.naturalWidth>0).length>=4,'embedded, sibling and folder thumbnail rendering');
        click('libBatch');search('晨光');first().click();search('夜航');first().click();
        log('selection '+JSON.stringify(lib.place()));check(lib.place().marked.length===2,'selection survives search');
        search('');click('libLikeMarked');click('libLikeMarked');click('libLikeMarked');
        check(aurFavorites().items.length===2,'batch favorites, remove and add');
        const pl=createPlaylist('Listening').playlist;
        click('libChoose');[...menu.querySelectorAll('button')].find(b=>b.title==='Listening')?.click();
        check(pl.items.length===2,'add multiple to custom playlist');
        await snap('player-library');
        post('size:920x600');await delay(720);change('dark',true);await delay(1150);
        check($('libList').clientHeight>=96&&$('libBatchBar').scrollWidth<=$('libBatchBar').clientWidth+1,'compact layout');
        await snap('player-compact');
        click('libNext');
        check(queue.length===3&&current===0&&queue[1].name.startsWith('晨光')&&queue[2].name.startsWith('夜航'),'play next order preserves current');
        click('libAppend');check(queue.length===5,'append selection');
        lib.closeLibrary(true);openCollection('queue');click('removeStartqueue');
        const rows=$('queueList').children;rows[3].click();rows[4].click();click('removeDone');
        check(queue.length===5,'remove requires confirmation');
        click('removeDone');check(queue.length===3&&current===0&&!!audio.src,'remove multiple without interrupting current');
        aurPlaylist.detail=pl.id;setCollectionTab('playlists');click('removeStart'+pl.id);click('removeAll');click('removeDone');click('removeDone');
        check(pl.items.length===0&&aurFavorites().items.length===2,'remove from playlist only');
        closeCollection(true);post('size:1366x824');showView('lyrics',{instant:true});
        audio.pause();audio.currentTime=3.72;await delay(450);lib.openLibrary();search('夜航');
        await delay(480);log(state());
      }else if(step===2){
        check(mode==='file'&&audio.paused&&Math.abs(audio.currentTime-3.72)<.08&&queue.length===3,'direct import resume at 3.72 paused');
        check(queue[1]?._offline&& !queue[2]?._offline,'one missing entry preserves other tracks');
        check(view==='lyrics'&&prefs.dark&&lib.state.open&&q.value==='夜航','theme, view, library and search restored');
        check(aurFavorites().items.length===2,'favorites persisted');
        check(lib.place().batch&&lib.place().marked.length>=1,'selection restored');
        lib.closeLibrary(true);openCollection('queue');await snap('player-offline');
        advanceTrack();check(await until(()=>current===2&&!audio.paused),'skip missing track');
        audio.pause();audio.currentTime=2.54;await delay(480);
      }else if(step===3){
        check(aurPlaylist.open&&aurPlaylist.tab==='queue'&&current===2&&audio.paused&&Math.abs(audio.currentTime-2.54)<.08,'queue drawer and second position restored');
        check(queue.length===3&&!queue[1]._offline,'reconnected file in original position');
        closeCollection(true);lib.openLibrary();await lib.ensureReady();
        if(lib.place().batch)click('libBatch');
        search('晨光');click('libBatch');click('libAll');click('libPlayMarked');
        check(await until(()=>queue.length===1&&current===0&&!audio.paused&&!lib.state.open),'play selected and close library');
        audio.pause();clearQueue();await delay(400);
        check(!localStorage.getItem(AUR_SESSION_KEY),'explicit clear removes saved queue');
      }else{
        check(!queue.length&&audio.paused,'restart after clear remains empty');
        change('resume',false);snapshotPlayer();
        check(!localStorage.getItem(placeKey)&&!localStorage.getItem(AUR_SESSION_KEY),'opt out clears last state');
      }
    }catch(e){log('CATCH '+e.stack)}
    finally{localStorage.setItem('qaPhase',step);await delay(350);post('close')}
  },1550);
})();
