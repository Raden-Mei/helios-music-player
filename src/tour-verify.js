// Isolated onboarding regression. Injected only into QA-Tour.exe.
const qa=s=>window.chrome.webview.postMessage('log:'+s);
window.onerror=(message,url,line,col,err)=>qa('ERROR '+message+' '+line+':'+col+' '+(err&&err.stack));
window.onunhandledrejection=e=>qa('REJECT '+(e.reason&&e.reason.stack||e.reason));
let pass=0,fail=0;
function check(ok,label,extra=''){ok=!!ok;if(ok)pass++;else fail++;qa((ok?'PASS ':'FAIL ')+label+(extra?' :: '+extra:''))}
setTimeout(()=>window.chrome.webview.postMessage('close'),90000);
let capResolvers=new Map();
window.chrome.webview.addEventListener('message',e=>{const m=e.data;if(m&&m.type==='frameDone'){const r=capResolvers.get(m.name);if(r){capResolvers.delete(m.name);r(m)}}});
function cap(name,timeout=16000){return new Promise(res=>{capResolvers.set(name,res);window.chrome.webview.postMessage('cap:'+name);setTimeout(()=>{if(capResolvers.has(name)){capResolvers.delete(name);res({error:'timeout'})}},timeout)})}
setTimeout(async()=>{
  const wait=t=>new Promise(r=>setTimeout(r,t));
  const waitFor=async(fn,ms=9000)=>{const end=performance.now()+ms;while(performance.now()<end){try{if(fn())return true}catch{}await wait(100)}return false};
  const snap=async name=>{await wait(380);const r=await cap(name);qa('shot '+name+' '+(r&&r.error?'error='+r.error:''));await wait(160)};
  const primary=()=>document.getElementById('tourPrimary').click();
  const info=()=>({active:HeliosTour.active,step:HeliosTour.step,title:document.getElementById('tourTitle').textContent,action:document.getElementById('tourAction').textContent,card:document.getElementById('tourCard'),spot:document.getElementById('tourSpot'),hidden:document.getElementById('tourCard').hidden});
  try{
    qa('tour QA start');await wait(2200);
    window.chrome.webview.postMessage('dpr:1');window.chrome.webview.postMessage('size:1440x900');await wait(700);
    localStorage.removeItem('helios.onboarding.v1');localStorage.removeItem('helios.onboarding.scene.v1');localStorage.removeItem('helios.release.playlists.v2');
    // Clean default visual state; QA-only fixtures make the library/queue/playlist steps meaningful.
    Object.assign(prefs,JSON.parse(JSON.stringify(DEFAULT)));prefs.layout=[...DEFAULT.layout];prefs.deck=DEFAULT.deck;prefs.view='monitor';prefs.dark=false;prefs.overlay=false;save();applyAppearance();arrange();showView('monitor',{instant:true,force:true});
    if(typeof loadPlaylists==='function')loadPlaylists();
    const fixture=await HeliosLibrary.ensureReady();await wait(400);
    if(fixture.length>=2&&queue.length===0){
      const pl=createPlaylist('夜航手记');if(pl&&pl.playlist){addRefToPlaylist(pl.playlist,refFromLibraryItem(fixture[0]));addRefToPlaylist(pl.playlist,refFromLibraryItem(fixture[1]))}
      queue.push(lazyTrack(fixture[0]),lazyTrack(fixture[1]),...(fixture[2]?[lazyTrack(fixture[2])]:[]));updatePlayer();refreshSource();
    }
    qa('fixtures '+fixture.length+' queue '+queue.length);
    await wait(300);HeliosTour.start();await wait(950);
    let s=info();
    check(s.active&&s.step===0&&!s.hidden,'first-run guide opens on welcome',s.title);
    check(localStorage.getItem('helios.onboarding.v1')===null,'manual replay does not claim the first-run showing',String(localStorage.getItem('helios.onboarding.v1')));
    check(s.card.classList.contains('tour-welcome')&&document.getElementById('tourDots').children.length===10&&document.getElementById('tourHero').hidden===false,'welcome has brand block and 10-step progress');
    check(!document.getElementById('tourVeil').hidden&&s.spot.hidden,'welcome uses full translucent veil, no spotlight');
    check(document.activeElement===document.getElementById('tourPrimary'),'primary action receives focus');
    await snap('tour-00-welcome');
    primary();await wait(1450);s=info();
    check(s.active&&s.step===1&&s.title.includes('监测卡片'),'confirm opens guide step 1',s.title);
    check(!selectedPanel&&s.title.includes('点开细看'),'step 1 keeps the tilted card in normal context before expansion',s.title);
    check(!s.spot.hidden&&s.card.dataset.place!=='center','spotlight surrounds the chosen card',s.card.dataset.place);
    await snap('tour-01-card');
    primary();await wait(1300);s=info();
    check(s.active&&s.step===2&&s.title.includes('读数更清楚'),'guide advances to expanded readout step',s.title);
    check(selectedPanel&&selectedPanel.id===DEFAULT.deck&&document.getElementById('dialog').hidden,'step 2 shows the live expanded panel before the picker opens',selectedPanel&&selectedPanel.id);
    await snap('tour-02-expanded');
    primary();await wait(1150);s=info();
    const demoId=['stereo','trend','detail','heat','wave','loudness','phase','bands'].find(id=>!DEFAULT.layout.includes(id));
    check(s.active&&s.step===3&&!document.getElementById('dialog').hidden,'confirm opens real monitor selector menu',s.title);
    check(s.action.includes(panelNames[demoId]),'primary names an absent monitor project to try',s.action);
    await snap('tour-03-picker');
    primary();await wait(1500);s=info();
    check(s.active&&s.step===4&&selectedPanel&&selectedPanel.id===demoId,'guide really swaps a new monitor project into the expanded window',selectedPanel&&selectedPanel.id);
    check(prefs.layout.includes(demoId)&&prefs.layout[DEFAULT.layout.indexOf(DEFAULT.deck)]===demoId,'demo project occupies original window slot');
    check(s.title.includes(panelNames[demoId])&&!s.spot.hidden,'result step names and highlights the new project',s.title);
    await snap('tour-04-selected');
    primary();await wait(1500);s=info();
    check(s.active&&s.step===5&&s.title.includes('开始听歌')&&!selectedPanel,'confirm collapses demo and explains import entry',s.title);
    await snap('tour-05-import');
    primary();await waitFor(()=>HeliosTour.step===6&&HeliosLibrary.state.open&&!document.getElementById('libraryPanel').hidden,7000);await wait(700);s=info();
    check(s.active&&s.step===6&&HeliosLibrary.state.open&&s.title.includes('我的曲库'),'confirm opens real library with scanned fixtures',s.title);
    check(document.querySelectorAll('#libList .libItem').length>=2,'library rows are present during guide');
    await snap('tour-06-library');
    primary();await waitFor(()=>aurPlaylist.open&&!document.getElementById('collectionPanel').hidden,6000);await wait(650);s=info();
    check(s.active&&s.step===7&&aurPlaylist.open&&aurPlaylist.tab==='queue'&&s.title.includes('播放队列'),'confirm closes library and opens live queue drawer',s.title);
    check(document.querySelectorAll('#queueList .ctRow').length>=2,'queue rows visible during guide');
    await snap('tour-07-queue');
    primary();await wait(1100);s=info();
    check(s.active&&s.step===8&&aurPlaylist.tab==='playlists'&&s.title.includes('我的歌单'),'confirm switches to real playlists tab',s.title);
    await snap('tour-08-playlists');
    primary();await wait(1400);s=info();
    check(s.active&&s.step===9&&document.getElementById('tourSkip').hidden&&s.title.includes('三种视图'),'final step highlights views with finish action',s.title);
    check(!aurPlaylist.open,'final step returns to monitor home');
    await snap('tour-09-finish');
    primary();await wait(1200);s=info();
    check(!s.active&&document.getElementById('tourLayer').hidden&&localStorage.getItem('helios.onboarding.v1')==='done'&&!localStorage.getItem('helios.onboarding.scene.v1'),'finish hides guide, writes onboarding flag and removes recovery snapshot');
    check(JSON.stringify(prefs.layout)===JSON.stringify(DEFAULT.layout)&&prefs.deck===DEFAULT.deck&&prefs.view==='monitor'&&!selectedPanel,'finish restores original layout/deck/view');
    check(rootNotOpen(),'finish leaves no library or collection overlay behind');
    await wait(450);await snap('tour-10-done');
    // Replay entry + Escape cancel must also restore layout.
    document.getElementById('settings').click();await wait(500);
    check(Array.from(document.querySelectorAll('#dialog button')).some(b=>b.textContent.includes('首次使用引导')),'settings offers replay entry');
    closeMenu(true);await wait(250);
    HeliosTour.start();await wait(800);s=info();check(s.active&&s.step===0,'replay opens the guide again',s.title);
    primary();await wait(1250);primary();await wait(1300);check(selectedPanel&&selectedPanel.id===DEFAULT.deck,'replay can expand a card',selectedPanel&&selectedPanel.id);
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(1100);s=info();
    check(!s.active&&document.getElementById('tourLayer').hidden&&!selectedPanel&&JSON.stringify(prefs.layout)===JSON.stringify(DEFAULT.layout),'Esc during a demo card collapses and restores layout',JSON.stringify({active:s.active,layerHidden:document.getElementById('tourLayer').hidden,panel:selectedPanel&&selectedPanel.id,layout:prefs.layout,deck:prefs.deck,snap:localStorage.getItem('helios.onboarding.scene.v1')}));
    // Automatic first-run grant: claim "seen" while the welcome is visible,
    // before any Skip/Finish click, so closing the app mid-tour cannot replay.
    localStorage.removeItem('helios.onboarding.v1');localStorage.removeItem('helios.onboarding.scene.v1');
    const firstAuto=await HeliosTour.startAutomatic();await wait(500);s=info();
    check(firstAuto===true&&s.active&&s.step===0,'automatic start opens the fresh profile once',s.title);
    check(localStorage.getItem('helios.onboarding.v1')==='done','automatic showing persists the seen flag before dismissal',String(localStorage.getItem('helios.onboarding.v1')));
    window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(950);
    const secondAuto=await HeliosTour.startAutomatic();await wait(200);s=info();
    check(secondAuto===false&&!s.active&&document.getElementById('tourLayer').hidden,'automatic start stays closed after the first showing',JSON.stringify({secondAuto,active:s.active}));
    qa('SUMMARY PASS='+pass+' FAIL='+fail+' ERROR=0');
  }catch(err){qa('CATCH '+(err&&err.stack||err));qa('SUMMARY PASS='+pass+' FAIL='+fail+' ERROR=1')}
  await wait(500);window.chrome.webview.postMessage('close');
},1400);
function rootNotOpen(){return !document.getElementById('libraryPanel')||document.getElementById('libraryPanel').hidden&&(!aurPlaylist.open)}
