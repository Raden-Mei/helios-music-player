// Player state is always restored paused. A missing file occupies its old position.
const AUR_SESSION_KEY='helios.playback.session.v1',placeKey='helios.player.place.v1';
let aurRestoringSession=false,aurSessionSavedAt=0,lastSavedPaths=null,restoreToken=0;
let savedUI=null,lastSnapshotTrack=null;
const progressKey='helios.player.progress.v1';
try{savedUI=JSON.parse(localStorage.getItem(placeKey)||'null')}catch{}
const nativeLinks=new Map();
let linkSerial=0;
host?.addEventListener('message',e=>{
  if(e.data?.type==='opened')nativeLinks.get(e.data.ticket)?.(e.data.items||[]);
});
function requestLinks(files){
  return new Promise(resolve=>{
    if(!host)return resolve([]);
    const ticket=String(++linkSerial);
    const done=items=>{clearTimeout(timer);nativeLinks.delete(ticket);resolve(items)};
    const timer=setTimeout(()=>done([]),files?30000:12000);
    nativeLinks.set(ticket,done);
    try{
      if(files)host.postMessageWithAdditionalObjects('files:open:'+ticket,files);
      else send('files:resume:'+ticket);
    }catch{done([])}
  });
}
async function registerPicked(files){
  const rows=await requestLinks(files);
  let changed=false;
  for(const [i,file] of files.entries()){
    const item=rows[i]||HeliosLibrary.matchFile(file);if(!item||item.protectedFile)continue;
    HeliosLibrary.cacheItem(item,true);
    const track=lazyTrack(item);
    file._libraryId=item.id;file._aurMeta=track._aurMeta;
    changed=true;
    file._origin=track;
    if(files.length>32&&queue[current]!==file&&file!==files[0]){
      const at=queue.indexOf(file);
      if(at>=0&&!subStore.has(file)){queue[at]=track;continue}
    }
    if(item.sidecar&&!subStore.has(file)){
      const extra=await HeliosLibrary.readSidecar(item);
      if(extra.length&&!subStore.has(file)){await attachCaptions(extra,[file],true);file._aurSidecar=true}
    }
    if(queue[current]===file&&mode==='file'){
      refreshSource();updatePlayer();displayCaptions(file);
    }
  }
  if(changed){syncCollection();aurSaveSession(true)}
}
function readPosition(){
  return {tab:aurPlaylist.tab,detail:aurPlaylist.detail,frozen,open:$('sleeve')?.open?'art':HeliosLibrary.state.open?'library':aurPlaylist.open?'collection':'',
    lib:HeliosLibrary.place(),queueTop:$('queueList')?.scrollTop||0,tracksTop:$('playlistTracks')?.scrollTop||0,
    panel:selectedPanel?.id||'',field:document.body.classList.contains('field-expanded'),origin:readerOrigin,
    view,muted,subsOn,repeat,source:mode,device:endpoint,overlay:prefs.overlay};
}
function rememberPlace(){
  if(prefs.resume===false||aurRestoringSession)return;
  try{localStorage.setItem(placeKey,JSON.stringify(readPosition()))}catch{}
}
function aurRemoveSession(){
  lastSnapshotTrack=null;
  try{localStorage.removeItem(AUR_SESSION_KEY);localStorage.removeItem(progressKey)}catch{}
  if(lastSavedPaths!==''){lastSavedPaths='';send('files:keep:')}
}
function aurSaveSession(force=false){
  if(prefs.resume===false||aurRestoringSession)return;
  if(!force&&Date.now()-aurSessionSavedAt<3000)return;
  aurSessionSavedAt=Date.now();rememberPlace();
  if(!queue.length){aurRemoveSession();return}
  const playing=queue[current];
  const position=playing?._resumeAt??audio.currentTime;
  if(!force&&playing&&lastSnapshotTrack===playing){
    try{localStorage.setItem(progressKey,JSON.stringify({slot:current,at:Date.now(),time:position}))}catch{}
    return;
  }
  const valid=queue.slice(0,10000);
  let index=Math.max(0,current);
  if(index>=valid.length){valid[valid.length-1]=queue[index];index=valid.length-1}
  const items=valid.map((file,i)=>{
    if(i>=2000&&i!==index&&file._libraryId)return {libraryId:file._libraryId,name:file.name};
    const m=metaForFile(file);
    return {libraryId:file._libraryId||HeliosLibrary.matchFile(file)?.id||'',title:m.title||file.name,artist:m.artist||'',album:m.album||'',
      name:file.name,format:m.format||'',durationMs:m.durationMs||0,size:file.size||0,modified:file.lastModified||0};
  });
  const state={version:1,savedAt:Date.now(),items,index,time:Math.max(0,Number(position)||0),active:mode==='file'&&current>=0,
    repeat,shuffle:!!prefs.shuffle,bag:aurShuffleBag,history:aurShuffleHistory,upNext:manualNext.map(f=>queue.indexOf(f)).filter(i=>i>=0)};
  try{
    localStorage.setItem(AUR_SESSION_KEY,JSON.stringify(state));lastSnapshotTrack=playing;
    localStorage.removeItem(progressKey);
    const paths=items.slice(0,2000).map(x=>x.libraryId).filter(Boolean).join(',');
    if(paths!==lastSavedPaths){lastSavedPaths=paths;send('files:keep:'+paths)}
  }catch{if(force)toast('本机空间不足，无法保存播放进度')}
}
function snapshotPlayer(){if(!aurRestoringSession){save();aurSaveSession(true)}}
function missingTrack(row,at){
  return {_lazy:true,_offline:true,_resumeAt:at||0,name:row.name||row.title||'未找到文件',size:row.size||0,lastModified:row.modified||0,
    _libraryId:row.libraryId||'',_aurMeta:{...row}};
}
async function loadPaused(index,seconds,ticket){
  const track=queue[index];if(!track)return;
  current=index;mode='file';loopText=null;send('source:off');
  if(track._offline){refreshSource();updatePlayer();return}
  try{
    const file=track._lazy?await resolveTrack(track,ticket):track;
    if(!file||ticket!==requestId||queue[index]!==track)return;
    await initContext();if(ticket!==requestId||queue[index]!==track)return;
    if(trackURL)URL.revokeObjectURL(trackURL);
    queue[index]=file;audio.pause();trackURL=URL.createObjectURL(file);aurSrcTicket=ticket;
    file._resumeAt=seconds;
    const loaded=()=>{
      if(queue[current]!==file||ticket!==requestId)return;
      audio.currentTime=Math.max(0,Math.min(seconds,Math.max(0,(audio.duration||seconds+.15)-.15)));
      delete file._resumeAt;progress();updatePlayer();
    };
    audio.addEventListener('loadedmetadata',loaded,{once:true});
    audio.src=trackURL;reset(ctx.sampleRate);await displayCaptions(file);
    refreshSource();updatePlayer();
  }catch{
    if(ticket!==requestId)return;
    track._offline=true;track._resumeAt=seconds;refreshSource();updatePlayer();
  }
}
async function reconnectQueue(){
  if(aurRestoringSession)return;
  let found=0,resume=null;
  queue.forEach((file,i)=>{
    if(!file?._offline)return;
    const item=HeliosLibrary.getItem(file._libraryId)||(!file._libraryId&&HeliosLibrary.matchFile(file));
    if(!item||item.protectedFile)return;
    queue[i]=lazyTrack(item);found++;
    if(i===current&&mode==='file')resume={i,at:file._resumeAt||0};
  });
  if(resume)await loadPaused(resume.i,resume.at,++requestId);
  if(found){syncCollection();snapshotPlayer();toast('已重新连接 '+found+' 首歌曲')}
}
async function aurRestoreSession(){
  if(!host||prefs.resume===false)return;
  let data=null;try{data=JSON.parse(localStorage.getItem(AUR_SESSION_KEY)||'null')}catch{}
  if(!data&&!savedUI)return;
  if(data&&(!Array.isArray(data.items)||!data.items.length||data.items.length>10000||!data.items.every(x=>x&&typeof x.name==='string')||
     !Number.isInteger(data.index)||!data.items[data.index])){
    aurRemoveSession();data=null;
  }
  const ui=savedUI||{};
  if(ui.source==='system'&&ui.device)system(ui.device);
  if(ui.origin==='stage'||ui.origin==='monitor')readerOrigin=ui.origin;
  muted=!!ui.muted;volume();subsOn=ui.subsOn!==false;
  repeat=Math.max(0,Math.min(2,Number(ui.repeat??data?.repeat)||0));
  aurPlaylist.tab=ui.tab==='playlists'?'playlists':'queue';
  if(aurPlaylistById(ui.detail))aurPlaylist.detail=ui.detail;
  if(ui.lib)HeliosLibrary.restorePlace(ui.lib);
  if(ui.open==='library'&&!restoreToken)HeliosLibrary.openLibrary();
  const ticket=++requestId;
  aurRestoringSession=true;
  try{
    if(data){
      const links=data.items.length<=256?await requestLinks(null):[];
      if(ticket!==requestId||queue.length)return;
      for(const it of links)if(it)HeliosLibrary.cacheItem(it,false);
      if(data.items.some(x=>!x.libraryId||!HeliosLibrary.getItem(x.libraryId)))await HeliosLibrary.ensureReady();
      if(ticket!==requestId||queue.length)return;
      let at=Math.max(0,Number(data.time)||0);
      try{
        const p=JSON.parse(localStorage.getItem(progressKey));
        if(p&&p.at>data.savedAt&&p.slot===data.index&&Number.isFinite(p.time))at=Math.max(0,p.time);
      }catch{}
      aurResetQueueState();
      data.items.forEach((ref,i)=>{
        const item=HeliosLibrary.getItem(ref.libraryId)||(!ref.libraryId&&HeliosLibrary.matchFile({name:ref.name,size:ref.size,lastModified:ref.modified}));
        queue.push(item&&!item.protectedFile?lazyTrack(item):missingTrack(ref,i===data.index?at:0));
      });
      const indices=xs=>Array.isArray(xs)?xs.filter(n=>Number.isInteger(n)&&n>=0&&n<queue.length):[];
      prefs.shuffle=!!data.shuffle;
      aurShuffleBag=Array.isArray(data.bag)?indices(data.bag):null;
      aurShuffleHistory.push(...indices(data.history));manualNext=indices(data.upNext).map(i=>queue[i]);
      if(data.active!==false)await loadPaused(data.index,at,ticket);
      else{current=-1;refreshSource();updatePlayer()}
      if(ticket!==requestId)return;
      const count=queue.filter(x=>x._offline).length;
      if(count)toast(count+' 首文件暂时离线，已保留位置 · 重新扫描可恢复');
      else if(mode==='file')toast('上次播放 · '+fmtTime(at)+' · 已暂停');
    }
    if(ticket!==requestId||restoreToken)return;
    if(ui.panel&&prefs.layout.includes(ui.panel)&&view!=='lyrics'&&!$(ui.panel).hidden)expand($(ui.panel),true);
    else if(ui.field&&view==='stage')expandField(true,true);
    if(ui.open==='library'&&!HeliosLibrary.state.open)HeliosLibrary.openLibrary();
    if(ui.open==='collection'){
      openCollection(aurPlaylist.tab);
      $('queueList').scrollTop=ui.queueTop||0;if($('playlistTracks'))$('playlistTracks').scrollTop=ui.tracksTop||0;
    }
    if(ui.open==='art'&&mode==='file')showSleeve();
    if(ui.frozen&&!frozen)freeze();
    if(ui.open==='library')HeliosLibrary.refreshPlaying();
  }finally{aurRestoringSession=false;aurSessionSavedAt=Date.now()}
}
function initContinuity(){
  for(const evt of ['pointerdown','keydown'])document.addEventListener(evt,()=>{if(aurRestoringSession)restoreToken++},true);
  audio.addEventListener('timeupdate',()=>aurSaveSession());
  for(const evt of ['pause','seeked'])audio.addEventListener(evt,()=>setTimeout(()=>aurSaveSession(true),140));
  window.addEventListener('pagehide',snapshotPlayer);
  window.addEventListener('beforeunload',snapshotPlayer);
  aurRestoreSession().catch(e=>{aurRestoringSession=false;console.warn('Restore',e)});
}
