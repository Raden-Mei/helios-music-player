// Helios 1.0 · release shell: playback extensions, persistent playlists,
// queue curation, subtitle presentation and release identity.
const HELIOS_VERSION='1.0.4';
const HELIOS_BUILD='2026.12.30';
const HELIOS_LICENSE=['MIT License','','Copyright (c) 2026 Helios Contributors','','Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:','','The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.','','THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'].join('\n');

/* ── metadata & references ───────────────────────────────────────────────── */
function metaForFile(file){
  if(!file)return {};
  if(file._aurMeta)return file._aurMeta;
  const ext=(file.name||'').split('.').pop()||'';
  return {title:(file.name||'未命名音频').replace(/\.[^.]+$/,''),artist:'',album:'',format:ext.toUpperCase(),size:file.size||0,durationMs:0};
}
function refFromFile(file){
  if(!file)return null;
  if(!file._libraryId){
    const it=window.HeliosLibrary?.matchFile(file);
    if(!it)return null;
    return refFromLibraryItem(it);
  }
  const m=metaForFile(file);
  return {libraryId:file._libraryId,title:m.title||file.name||'未命名',artist:m.artist||'',album:m.album||'',name:file.name||'',format:m.format||'',durationMs:m.durationMs||0};
}
function refFromLibraryItem(it){
  return {libraryId:it.id,title:it.title||it.name||'未命名',artist:it.artist||'',album:it.album||'',name:it.name||'',format:it.format||'',durationMs:it.durationMs||0};
}
function refDuration(ms){if(!ms||ms<0)return '';const s=Math.round(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60);return h?h+':'+String(m%60).padStart(2,'0')+':'+String(s%60).padStart(2,'0'):m+':'+String(s%60).padStart(2,'0')}
function aurSummary(items){let ms=0;for(const x of items)ms+=x.durationMs||0;return items.length+' 首'+(ms?' · '+refDuration(ms):'')}

/* ── persistent playlists ────────────────────────────────────────────────── */
const AUR_LIB_KEY='helios.release.playlists.v2',AUR_LEGACY_KEY='helios.release.playlists.v1';
const aurPlaylist={playlists:[],activeId:'favorites',open:false,tab:'queue',detail:null,renaming:false,ready:false,deleteArm:null,deleteTimer:0,playBusy:false};
function aurFavorites(){return aurPlaylist.playlists.find(p=>p.system)||aurPlaylist.playlists[0]}
function aurPlaylistById(id){return aurPlaylist.playlists.find(p=>p.id===id)||null}
function loadPlaylists(){
  const raw=localStorage.getItem(AUR_LIB_KEY)||localStorage.getItem(AUR_LEGACY_KEY)||'';
  let data=null;
  if(raw){
    try{const parsed=JSON.parse(raw);if(parsed&&typeof parsed==='object'&&Array.isArray(parsed.playlists))data=parsed}catch{}
    if(!data){
      // Never silently overwrite an unreadable playlist archive with an empty
      // one. Keep a byte-for-byte recovery copy first; if storage is full,
      // keep the original key untouched and block writes for this session.
      let backed=false;try{localStorage.setItem('helios.release.playlists.recovery',raw);backed=localStorage.getItem('helios.release.playlists.recovery')===raw}catch{}
      if(backed){try{toast('歌单存档异常，原数据已备份')}catch{}}
      else{aurPlaylist.writeBlocked=true;try{toast('歌单存档无法读取，本次不会覆盖') }catch{}}
    }
  }
  const cleanItems=arr=>{
    const ids=new Set();
    return Array.isArray(arr)?arr.filter(x=>x&&x.libraryId&&!ids.has(String(x.libraryId))&&ids.add(String(x.libraryId))).map(x=>({libraryId:String(x.libraryId),title:String(x.title||''),artist:String(x.artist||''),album:String(x.album||''),name:String(x.name||''),format:String(x.format||''),durationMs:Math.max(0,+x.durationMs||0)})).slice(0,500):[]};
  let list=Array.isArray(data&&data.playlists)?data.playlists:[];let fav=null;const out=[];const seen=new Set();
  for(const p of list){
    if(!p||!p.id||seen.has(p.id))continue;seen.add(p.id);
    const item={id:String(p.id),name:String(p.name||'未命名歌单').slice(0,60),system:!!p.system,created:+p.created||Date.now(),items:cleanItems(p.items)};
    if(item.system&&!fav){item.id='favorites';item.name='我喜欢的音乐';fav=item;out.unshift(item)}else if(!item.system)out.push(item);
  }
  if(!fav)out.unshift({id:'favorites',name:'我喜欢的音乐',system:true,created:Date.now(),items:[]});
  aurPlaylist.playlists=out;aurPlaylist.ready=true;savePlaylists();
}
function savePlaylists(){
  if(aurPlaylist.writeBlocked){try{toast('歌单存档受保护，本次不会覆盖原数据')}catch{}return false}
  try{localStorage.setItem(AUR_LIB_KEY,JSON.stringify({version:2,updated:Date.now(),playlists:aurPlaylist.playlists}));return true}
  catch{toast('本地存储空间不足，未能保存歌单');return false}
}
function migrateLegacyRefs(names){
  let changed=false;
  for(const pl of aurPlaylist.playlists){
    const used=new Set(),items=[];
    for(const ref of pl.items){
      if(/^f\d+$/.test(ref.libraryId)&&ref.name){
        const it=names.get(ref.name.toLowerCase());
        if(it&&!it.protectedFile&&(!ref.format||ref.format===it.format)&&(!ref.title||ref.title===it.title)&&(!ref.artist||ref.artist===it.artist)){
          ref.libraryId=it.id;changed=true;
        }
      }
      if(!used.has(ref.libraryId)){used.add(ref.libraryId);items.push(ref)}
    }
    pl.items=items;
  }
  if(changed){savePlaylists();if(aurPlaylist.open)syncCollection()}
}
function createPlaylist(name,items=[]){
  name=String(name||'').trim().slice(0,60);if(!name)return {error:'请输入歌单名称'};
  if(aurPlaylist.playlists.some(p=>p.name.toLowerCase()===name.toLowerCase()))return {error:'已有同名歌单'};
  if(aurPlaylist.playlists.length>=40)return {error:'歌单数量已达上限'};
  const pl={id:'pl-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),name,system:false,created:Date.now(),items:items.filter(Boolean).slice(0,500)};
  aurPlaylist.playlists.push(pl);if(!savePlaylists()){aurPlaylist.playlists.pop();return {error:'未能保存歌单'}}return {playlist:pl};
}
function deletePlaylist(id){
  const pl=aurPlaylistById(id);if(!pl||pl.system)return false;
  aurPlaylist.playlists=aurPlaylist.playlists.filter(p=>p.id!==id);if(aurPlaylist.detail===id)aurPlaylist.detail=null;aurPlaylist.deleteArm=null;savePlaylists();return true;
}
function renamePlaylist(id,name){
  const pl=aurPlaylistById(id);if(!pl||pl.system)return {error:'系统歌单不可重命名'};
  name=String(name||'').trim().slice(0,60);if(!name)return {error:'请输入歌单名称'};
  if(aurPlaylist.playlists.some(p=>p.id!==id&&p.name.toLowerCase()===name.toLowerCase()))return {error:'已有同名歌单'};
  pl.name=name;savePlaylists();return {ok:true};
}
function playlistHas(pl,ref){return !!pl&&!!ref&&pl.items.some(x=>x.libraryId===ref.libraryId)}
function addRefToPlaylist(pl,ref,index=pl?.items.length){
  if(!pl||!ref||playlistHas(pl,ref)||pl.items.length>=500)return false;
  const at=Math.min(pl.items.length,Math.max(index,0));pl.items.splice(at,0,ref);
  if(!savePlaylists()){pl.items.splice(at,1);return false}
  if(pl.system)HeliosLibrary.syncLikes();return true;
}
function removeRefFromPlaylist(pl,libraryId){
  if(!pl)return false;const at=pl.items.findIndex(x=>x.libraryId===libraryId);if(at<0)return false;
  const [removed]=pl.items.splice(at,1);
  if(!savePlaylists()){pl.items.splice(at,0,removed);return false}
  if(pl.system)HeliosLibrary.syncLikes();return true;
}
function movePlaylistItem(pl,index,dir){
  const j=index+dir;if(!pl||j<0||j>=pl.items.length)return false;
  const t=pl.items[index];pl.items[index]=pl.items[j];pl.items[j]=t;savePlaylists();return true;
}
function currentRef(){
  if(current<0||mode!=='file'||!queue[current])return null;
  return refFromFile(queue[current]);
}
function favoriteCurrent(){const ref=currentRef();return ref?playlistHas(aurFavorites(),ref):false}
function syncFavoriteButton(){
  const b=$('favorite');if(!b)return;const fav=favoriteCurrent();
  b.classList.toggle('active',fav);b.setAttribute('aria-pressed',String(fav));b.title=fav?'已喜欢 · 点击取消':'喜欢 · 加入「我喜欢的音乐」';b.setAttribute('aria-label',b.title);
}
let favoritePending=false;
async function toggleFavorite(ev){
  if(current<0||mode!=='file'||!queue[current]){toast('请先播放一首本地曲目');return}
  const file=queue[current],api=window.HeliosLibrary;
  if(favoritePending)return;
  if(!file._libraryId&&(!api.state.scanned||api.state.busy)){
    favoritePending=true;$('favorite').setAttribute('aria-busy','true');
    try{await api.ensureReady()}finally{favoritePending=false;$('favorite').removeAttribute('aria-busy')}
    if(queue[current]!==file||mode!=='file')return;
  }
  const ref=refFromFile(file);if(!ref){
    api.openLibrary();if(api.state.likedOnly)$('libLiked').click();
    $('libSearch').value=file.name.replace(/\.[^.]+$/,'');$('libSearch').dispatchEvent(new Event('input'));
    toast('无法唯一匹配，添加所在文件夹后点击对应曲目的心形');return
  }
  const fav=aurFavorites();let added=false;
  if(playlistHas(fav,ref)){if(!removeRefFromPlaylist(fav,ref.libraryId))return;toast('已从「我喜欢的音乐」移除')}
  else{added=addRefToPlaylist(fav,ref);toast(added?'已加入「我喜欢的音乐」':'未能加入，请检查歌单容量和本地存储')}
  syncFavoriteButton();if(added&&!reduceMotion()){const b=$('favorite');b.classList.remove('pop');void b.offsetWidth;b.classList.add('pop');setTimeout(()=>b.classList.remove('pop'),520)}
  if(aurPlaylist.open)syncCollection();
}
function toggleShuffle(){
  prefs.shuffle=!prefs.shuffle;
  if(typeof aurOnShuffleToggle==='function')aurOnShuffleToggle(prefs.shuffle);
  save();updatePlayer();toast(prefs.shuffle?'随机播放已开启 · 再按 S 关闭':'随机播放已关闭 · 顺序播放');
}
function applyPlaybackRate(){
  const rate=+prefs.rate||1;audio.defaultPlaybackRate=rate;audio.playbackRate=rate;try{audio.preservesPitch=true;audio.webkitPreservesPitch=true}catch{}
}

/* ── app chrome: cover, media session, playback controls ─────────────────── */
let coverPaintToken=0;
function renderTrackCover(file){
  const token=++coverPaintToken;
  if(!file||mode!=='file'){if($('sleeve')?.open)$('sleeve').close();artwork();return}
  const cv=$('cover'),c=cv.getContext('2d'),s=cv.width,m=metaForFile(file);
  artwork(m.album||m.title||file.name);
  if($('sleeve')?.open)showSleeve();
  const id=file._libraryId||file._origin?._libraryId;
  if(!id||!m.hasCover||!host)return;
  fetch(coverURL(id,m),{cache:'force-cache'}).then(r=>r.ok?r.blob():null).then(blob=>{
    if(!blob||token!==coverPaintToken)return;
    const url=URL.createObjectURL(blob),img=new Image();
    img.onload=()=>{
      URL.revokeObjectURL(url);
      if(token!==coverPaintToken||mode!=='file')return;
      const from=document.createElement('canvas');from.width=s;from.height=s;from.getContext('2d').drawImage(cv,0,0);
      const paint=p=>{
        c.save();c.clearRect(0,0,s,s);c.globalAlpha=1;c.drawImage(from,0,0);
        const iw=img.naturalWidth||img.width,ih=img.naturalHeight||img.height;
        if(iw>0&&ih>0){const side=Math.min(iw,ih),sx=(iw-side)/2,sy=(ih-side)/2;c.globalAlpha=p;c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(img,sx,sy,side,side,0,0,s,s)}
        c.restore();
      };
      const start=performance.now();
      const tick=now=>{if(token!==coverPaintToken||mode!=='file')return;const p=Math.max(0,Math.min(1,(now-start)/280)),e=1-Math.pow(1-p,3);paint(e);if(p<1)requestAnimationFrame(tick)};
      if(reduceMotion())paint(1);else requestAnimationFrame(tick);
    };
    img.onerror=()=>URL.revokeObjectURL(url);
    img.src=url;
  }).catch(()=>{});
}
function syncMediaSession(title,meta,file){
  try{
    if(!('mediaSession' in navigator))return;
    if(!title||!file){navigator.mediaSession.metadata=null;return}
    if(typeof MediaMetadata!=='function')return;
    navigator.mediaSession.metadata=new MediaMetadata({title:meta.title||title,artist:meta.artist||'本地曲目',album:meta.album||'Helios · 音乐播放器'});
    navigator.mediaSession.playbackState=audio.paused?'paused':'playing';
  }catch{}
}
function aurMediaSeekTo(time){
  if(mode!=='file'||current<0||!Number.isFinite(time))return;
  const d=audio.duration,max=Number.isFinite(d)&&d>0?d:Infinity;
  try{audio.currentTime=Math.max(0,Math.min(max,time))}catch{}
}
function aurMediaSeekBy(delta){
  if(mode!=='file'||current<0||!Number.isFinite(delta))return;
  const now=Number.isFinite(audio.currentTime)?audio.currentTime:0;
  aurMediaSeekTo(now+delta);
}
function initMediaSessionActions(){
  try{
    if(!('mediaSession' in navigator)||!navigator.mediaSession)return;
    const ms=navigator.mediaSession;
    if(typeof ms.setActionHandler!=='function')return;
    const on=(action,fn)=>{try{ms.setActionHandler(action,fn)}catch{}};
    on('play',()=>{if(mode==='file'&&audio.paused&&current>=0)togglePlayback()});
    on('pause',()=>{if(mode==='file'&&!audio.paused)togglePlayback()});
    on('stop',()=>{
      if(mode!=='file')return;
      if(typeof aurCancelPendingSkip==='function')aurCancelPendingSkip();
      if(typeof aurResetFailures==='function')aurResetFailures();
      try{audio.pause()}catch{}
      aurMediaSeekTo(0);
      updatePlayer();syncPlaybackChrome();
    });
    on('previoustrack',()=>{if(typeof previousTrack==='function')previousTrack()});
    on('nexttrack',()=>{advanceTrack(false)});
    on('seekbackward',details=>{
      const off=details&&Number.isFinite(details.seekOffset)&&details.seekOffset!==0?Math.abs(details.seekOffset):10;
      aurMediaSeekBy(-off);
    });
    on('seekforward',details=>{
      const off=details&&Number.isFinite(details.seekOffset)&&details.seekOffset!==0?Math.abs(details.seekOffset):10;
      aurMediaSeekBy(off);
    });
    on('seekto',details=>{if(details&&Number.isFinite(details.seekTime))aurMediaSeekTo(details.seekTime)});
  }catch{}
}
function syncPlaybackChrome(){
  try{if('mediaSession' in navigator)navigator.mediaSession.playbackState=mode==='file'&&!audio.paused?'playing':'paused'}catch{}
  if(!aurPlaylist.open||aurPlaylist.tab!=='queue')return;
  const rows=[...document.querySelectorAll('#queueList .ctRow')];
  rows.forEach((row,i)=>{const on=mode==='file'&&i===current;row.classList.toggle('current',on);row.setAttribute('aria-current',on?'true':'false');const num=row.querySelector('.ctNum');if(num)num.textContent=on?'NOW':String(i+1).padStart(2,'0');
    const badge=row.querySelector('[data-playing]');if(badge)badge.textContent=audio.paused?'已暂停':'正在播放'});
}
function clearQueue(){
  if(!queue.length){toast('播放队列已经为空');return}
  requestId++;audio.pause();if(trackURL){URL.revokeObjectURL(trackURL);trackURL=null}audio.removeAttribute('src');audio.load();queue.length=0;current=-1;
  if(typeof aurResetQueueState==='function')aurResetQueueState();
  if(mode==='file'){standby()}
  updatePlayer();if(aurPlaylist.open)syncCollection();aurRemoveSession();toast('播放队列已清空');
}
function saveQueueAsPlaylist(){
  const items=[...new Map(queue.map(refFromFile).filter(Boolean).map(r=>[r.libraryId,r])).values()];if(!queue.length){toast('播放队列为空');return}
  if(items.length>500){toast('单张歌单最多 500 首，请在曲库中分批选择');return}
  if(!items.length){toast('队列中的临时文件无法持久保存，请先从「曲库」打开');return}
  const now=new Date();const name='播放队列 · '+(now.getMonth()+1)+'月'+now.getDate()+'日 '+String(now.getHours()).padStart(2,'0');
  let nm=name;let n=2;while(aurPlaylist.playlists.some(p=>p.name===nm))nm=name+' '+(n++);
  const r=createPlaylist(nm,items);if(r.error){toast(r.error);return}
  aurPlaylist.detail=r.playlist.id;aurPlaylist.tab='playlists';aurPlaylist.renaming=false;renderCollection();toast('已保存为歌单「'+nm+'」'+(items.length<queue.length?'（跳过 '+(queue.length-items.length)+' 首重复或临时歌曲）':''));
}

/* ── collection drawer: DOM & rendering ─────────────────────────────────── */
function buildCollectionUI(){
  if($('collectionPanel'))return;
  const veil=document.createElement('div');veil.id='collectionVeil';veil.hidden=true;
  const panel=document.createElement('aside');panel.id='collectionPanel';panel.hidden=true;panel.tabIndex=-1;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','colTitle');
  panel.innerHTML=
    '<div class="colHead"><div><small>CURATION DESK · LOCAL PLAYLISTS</small><h3 id="colTitle">播放与歌单</h3><p>管理播放队列、收藏与歌单。歌单引用本机曲库中的音频，不复制文件，不上传任何数据。</p></div><button class="colClose" id="colClose" title="关闭  Esc" aria-label="关闭播放与歌单"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>'+
    '<div class="colTabs" role="tablist"><button data-coltab="queue" class="active" role="tab" aria-selected="true">播放队列 <b id="queueCount">0</b></button><button data-coltab="playlists" role="tab" aria-selected="false">我的歌单 <b id="playlistCount">1</b></button></div>'+
    '<section id="queueView" class="colView"><div class="colTools"><button id="queueSave" class="colBtn">'+svg('plus')+'保存为歌单</button><button id="queueClear" class="colBtn">清空队列</button><span class="stretch"></span><span class="colHint">单击曲目立即播放 · 以 ↑ ↓ 调整顺序</span></div><div id="queueList" class="colList"></div></section>'+
    '<section id="playlistsView" class="colView" hidden><div id="playlistHome"><div class="colTools"><form id="newPlaylistForm" class="newPlaylistForm"><input id="newPlaylistName" maxlength="60" autocomplete="off" spellcheck="false" placeholder="新歌单名称…"><button type="submit">＋ 新建歌单</button></form></div><div id="playlistList" class="playlistGrid"></div></div><div id="playlistDetail" hidden></div></section>'+
    '<div class="colFoot"><span><kbd>U</kbd> 打开 / 关闭　·　<kbd>Esc</kbd> 关闭　·　数据仅保存在本机</span><span>Helios  /  LIBRARY</span></div>';
  document.body.append(veil,panel);
  $('colClose').onclick=closeCollection;veil.onclick=closeCollection;
  all('[data-coltab]').forEach(b=>b.onclick=()=>setCollectionTab(b.dataset.coltab));
  $('queueSave').onclick=saveQueueAsPlaylist;$('queueClear').onclick=clearQueue;
  $('newPlaylistForm').addEventListener('submit',e=>{
    e.preventDefault();const inp=$('newPlaylistName'),name=inp.value.trim();if(!name){toast('请输入歌单名称');inp.focus();return}
    const r=createPlaylist(name);if(r.error){toast(r.error);inp.focus();return}
    inp.value='';aurPlaylist.detail=r.playlist.id;aurPlaylist.renaming=false;renderPlaylists();toast('已新建歌单「'+r.playlist.name+'」');
  });
  window.addEventListener('keydown',e=>{
    const active=aurPlaylist.open?panel:window.HeliosLibrary?.state.open?$('libraryPanel'):null;
    if(!active||e.isComposing)return;
    if(e.key==='Escape'){
      e.preventDefault();e.stopImmediatePropagation();
      if(anchor){const a=anchor;closeMenu();a.focus({preventScroll:true});return}
      if(HeliosLibrary.cancelSelection()||cancelRemove())return;
      if(aurPlaylist.open)closeCollection();else HeliosLibrary.closeLibrary();
      return;
    }
    if(e.key!=='Tab')return;
    const scope=anchor?menu:active;
    const f=[...scope.querySelectorAll('button:not(:disabled),input:not(:disabled),[tabindex="0"]')].filter(x=>x.getClientRects().length);
    if(!f.length)return;
    const i=f.indexOf(document.activeElement),next=i<0?(e.shiftKey?f.length-1:0):(i+(e.shiftKey?-1:1)+f.length)%f.length;
    e.preventDefault();f[next].focus();
  },true);
}
function setCollectionTab(tab){
  removing=null;
  tab=tab==='playlists'?'playlists':'queue';aurPlaylist.tab=tab;aurPlaylist.deleteArm=null;
  all('[data-coltab]').forEach(b=>{const on=b.dataset.coltab===tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
  $('queueView').hidden=tab!=='queue';$('playlistsView').hidden=tab!=='playlists';
  if(tab==='playlists')renderPlaylists();else renderQueue();
  if(!reduceMotion()){const el=tab==='queue'?$('queueView'):$('playlistsView');el.animate([{opacity:0,transform:'translateX(10px)'},{opacity:1,transform:'none'}],{duration:310,easing:'cubic-bezier(.19,.81,.21,1)'})}
}
function openCollection(tab){
  if(aurPlaylist.open){if(tab)setCollectionTab(tab);return}
  if(typeof HeliosLibrary!=='undefined'&&HeliosLibrary.state.open)HeliosLibrary.closeLibrary(true);
  settleSurface();closeMenu(true);aurPlaylist.open=true;$('list').classList.add('active');document.body.classList.add('col-open');
  const veil=$('collectionVeil'),panel=$('collectionPanel');veil.hidden=false;panel.hidden=false;veil.inert=panel.inert=false;
  veil.getAnimations().forEach(a=>a.cancel());panel.getAnimations().forEach(a=>a.cancel());
  if(!reduceMotion()){
    veil.animate([{opacity:0},{opacity:1}],{duration:260,easing});
    panel.animate([{opacity:.25,transform:'translateX(42px)'},{opacity:1,transform:'translateX(0)'}],{duration:470,easing:'cubic-bezier(.19,.81,.21,1)'});
  }
  $('queueCount').textContent=queue.length;$('playlistCount').textContent=aurPlaylist.playlists.length;
  setCollectionTab(tab||aurPlaylist.tab||'queue');
  setTimeout(()=>{if(aurPlaylist.open)panel.focus({preventScroll:true})},60);
}
function closeCollection(instant=false){
  if(!aurPlaylist.open)return;removing=null;aurPlaylist.open=false;document.body.classList.remove('col-open');closeMenu(true);$('list').classList.remove('active');
  const veil=$('collectionVeil'),panel=$('collectionPanel');if(!panel)return;
  veil.inert=panel.inert=true;
  const finish=()=>{if(!aurPlaylist.open){veil.hidden=true;panel.hidden=true;if(instant!==true&&!HeliosLibrary.state.open)$('list').focus({preventScroll:true})}};
  if(instant===true||reduceMotion()){finish();return}
  veil.getAnimations().forEach(a=>a.cancel());panel.getAnimations().forEach(a=>a.cancel());
  const pa=panel.animate([{opacity:1,transform:'translateX(0)'},{opacity:0,transform:'translateX(26px)'}],{duration:220,easing:'cubic-bezier(.4,0,.6,1)'});
  veil.animate([{opacity:1},{opacity:0}],{duration:220,easing});veil.hidden=false;
  pa.onfinish=finish;
}
function toggleCollection(){aurPlaylist.open?closeCollection():openCollection()}
function activateDrawerButton(btn){
  $('list').classList.toggle('active',!!aurPlaylist.open);
}
function syncCollection(){
  if(!$('collectionPanel'))return;
  $('list')&&$('list').classList.toggle('active',aurPlaylist.open);
  if(!aurPlaylist.open)return;
  $('queueCount').textContent=String(queue.length);$('playlistCount').textContent=String(aurPlaylist.playlists.length);
  if(aurPlaylist.tab==='playlists')renderPlaylists();else renderQueue();
}
function renderCollection(){
  if(!$('collectionPanel'))return;
  $('queueCount').textContent=String(queue.length);$('playlistCount').textContent=String(aurPlaylist.playlists.length);
  all('[data-coltab]').forEach(b=>{const on=b.dataset.coltab===aurPlaylist.tab;b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))});
  $('queueView').hidden=aurPlaylist.tab!=='queue';$('playlistsView').hidden=aurPlaylist.tab!=='playlists';
  if(aurPlaylist.tab==='playlists')renderPlaylists();else renderQueue();
}
function renderQueue(scrollOnly=false){
  const box=$('queueList');if(!box)return;
  const windowed=queue.length>120,h=62;
  const keep=box.scrollTop;
  const begin=windowed?Math.max(0,Math.floor(Math.min(keep,Math.max(0,queue.length*h-box.clientHeight))/h)-5):0;
  const end=windowed?Math.min(queue.length,begin+Math.ceil(box.clientHeight/h)+11):queue.length;
  const range=begin+'-'+end;
  if(scrollOnly&&box.dataset.range===range)return;
  box.dataset.range=range;
  box.onscroll=windowed?()=>{if(aurPlaylist.open&&aurPlaylist.tab==='queue')renderQueue(true)}:null;
  if(!box._observer){
    box._observer=new ResizeObserver(()=>{if(queue.length>120&&aurPlaylist.open&&aurPlaylist.tab==='queue')renderQueue(true)});
    box._observer.observe(box);
  }
  box.classList.toggle('windowed',windowed);
  const tools=$('queueView').querySelector('.colTools');
  tools.querySelectorAll('[id^=remove]').forEach(b=>b.remove());tools.classList.remove('multi');
  box.innerHTML='';
  $('queueCount').textContent=String(queue.length);
  if(!queue.length){
    box.innerHTML='<div class="colEmpty"><b>播放队列是空的</b>从底栏「曲库」或「打开文件」添加曲目。<br>播放后，这里可以调整顺序、快速跳转、保存为歌单。</div>';return;
  }
  const frag=document.createDocumentFragment();
  const spacer=n=>{if(n>0){const s=document.createElement('div');s.style.flex='0 0 '+(n*h)+'px';s.setAttribute('aria-hidden','true');frag.append(s)}};
  spacer(begin);
  for(let i=begin;i<end;i++){
    const file=queue[i];
    const m=metaForFile(file),on=mode==='file'&&i===current;
    const row=document.createElement('div');row.className='ctRow'+(on?' current':'');row.dataset.index=String(i);row.setAttribute('role','button');row.tabIndex=0;
    const num=document.createElement('div');num.className='ctNum';num.textContent=on?'NOW':String(i+1).padStart(2,'0');
    const body=document.createElement('div');body.className='ctBody';
    const titleRow=document.createElement('div');titleRow.className='ctTitle';
    const title=document.createElement('b');title.textContent=m.title||file.name||'未命名音频';title.title=file.name||'';titleRow.appendChild(title);
    if(on){const b=document.createElement('span');b.className='ctBadge';b.dataset.playing='';b.textContent=audio.paused?'已暂停':'正在播放';titleRow.appendChild(b)}
    if(file._offline){const b=document.createElement('span');b.className='ctBadge';b.textContent='离线';titleRow.append(b)}else if(file._aurSidecar){const b=document.createElement('span');b.className='ctBadge lyr';b.textContent='外置歌词';titleRow.appendChild(b)}
    else if(file._libraryId){const b=document.createElement('span');b.className='ctBadge';b.textContent='曲库';titleRow.appendChild(b)}
    const sub=document.createElement('div');sub.className='ctSub';const bits=[];
    if(m.artist)bits.push(m.artist);if(m.album)bits.push(m.album);
    bits.push((m.format||(file.name.split('.').pop()||'audio').toUpperCase()));if(!m.durationMs&&file.size)bits.push((file.size/1048576).toFixed(1)+' MB');
    sub.innerHTML=bits.map(esc).join('<i>/</i>');
    body.append(titleRow,sub);
    const act=document.createElement('div');act.className='ctActions';
    const mk=(label,cls,title,fn,disabled)=>{const b=document.createElement('button');b.type='button';b.className=cls||'';b.title=title;b.setAttribute('aria-label',title);b.innerHTML=label;if(disabled)b.disabled=true;b.onclick=e=>{e.stopPropagation();fn()};act.appendChild(b)};
    mk('↑','up','上移一位',()=>moveQueueItem(i,-1),i===0);
    mk('↓','down','下移一位',()=>moveQueueItem(i,1),i===queue.length-1);
    mk(svg('plus'),'add','加入歌单…',()=>{const ref=refFromFile(file);if(!ref){toast('请先从「曲库」打开，才可加入歌单');return}aurPickRef(ref,act.querySelector('.add'),'将「'+(m.title||file.name)+'」加入歌单')});
    mk(svg('close'),'del','从队列移除',()=>removeFile(i));
    row.append(num,body,act);row.onclick=()=>playFile(i);row.onkeydown=e=>{if(e.target===row&&e.key==='Enter')playFile(i)};
    frag.appendChild(row);
  }
  spacer(queue.length-end);
  box.appendChild(frag);installRemove(null,tools,box);box.scrollTop=keep;
}
function moveQueueItem(i,dir){
  const j=i+dir;if(j<0||j>=queue.length)return;
  const t=queue[i];queue[i]=queue[j];queue[j]=t;
  if(current===i)current=j;else if(current===j)current=i;
  if(typeof aurQueueSwapped==='function')aurQueueSwapped(i,j);
  updatePlayer();syncCollection();
  const row=document.querySelector('#queueList .ctRow[data-index="'+j+'"]');if(row&&!reduceMotion())row.animate([{background:'var(--activeSoft)'},{background:'transparent'}],{duration:420,easing});
}
function renderPlaylists(){
  const home=$('playlistHome'),detail=$('playlistDetail');if(!home||!detail)return;const box=$('playlistList');$('playlistCount').textContent=String(aurPlaylist.playlists.length);
  if(!aurPlaylist.detail){
    home.hidden=false;detail.hidden=true;box.innerHTML='';
    for(const pl of aurPlaylist.playlists){
      const card=document.createElement('div');card.className='plCard';card.dataset.id=pl.id;card.tabIndex=0;card.setAttribute('role','button');
      const mark=document.createElement('div');mark.className='plMark'+(pl.system?' fav':'');mark.innerHTML=pl.system?svg('heart'):('<span>PL</span>');
      const body=document.createElement('div');body.className='plBody';const h=document.createElement('h4');h.textContent=pl.name;const p=document.createElement('p');p.textContent=aurSummary(pl.items)+(pl.items.length?' · '+pl.items.slice(0,2).map(x=>x.title||'未命名').join(' / '):' · 还没有曲目');body.append(h,p);
      const act=document.createElement('div');act.className='plActions';
      const mk=(html,cls,title,fn)=>{const b=document.createElement('button');b.type='button';b.className=cls||'';b.title=title;b.setAttribute('aria-label',title);b.innerHTML=html;b.onclick=e=>{e.stopPropagation();fn()};act.appendChild(b)};
      mk(svg('play'),'play','播放歌单',()=>playPlaylist(pl,0));
      mk(svg('arrow'),'open','打开歌单',()=>{aurPlaylist.detail=pl.id;aurPlaylist.renaming=false;aurPlaylist.deleteArm=null;renderPlaylists();if(!reduceMotion())detail.animate([{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'none'}],{duration:320,easing})});
      if(!pl.system)mk(svg('close'),'del','删除歌单',()=>{if(aurPlaylist.deleteArm===pl.id){deletePlaylist(pl.id);renderPlaylists();toast('已删除歌单「'+pl.name+'」')}else{aurPlaylist.deleteArm=pl.id;renderPlaylists();toast('再点一次删除「'+pl.name+'」')}});
      card.append(mark,body,act);
      const open=()=>{aurPlaylist.detail=pl.id;aurPlaylist.renaming=false;aurPlaylist.deleteArm=null;renderPlaylists();if(!reduceMotion())detail.animate([{opacity:0,transform:'translateX(12px)'},{opacity:1,transform:'none'}],{duration:320,easing})};
      card.onclick=open;card.onkeydown=e=>{if(e.target===card&&e.key==='Enter')open()};
      box.appendChild(card);
    }
    return;
  }
  const pl=aurPlaylistById(aurPlaylist.detail);if(!pl){aurPlaylist.detail=null;renderPlaylists();return}
  home.hidden=true;detail.hidden=false;detail.innerHTML='';
  const tools=document.createElement('div');tools.className='colTools';
  const back=document.createElement('button');back.className='colBtn';back.innerHTML='← 全部歌单';back.onclick=()=>{aurPlaylist.detail=null;aurPlaylist.renaming=false;aurPlaylist.deleteArm=null;renderPlaylists();if(!reduceMotion())home.animate([{opacity:0,transform:'translateX(-10px)'},{opacity:1,transform:'none'}],{duration:300,easing})};
  tools.appendChild(back);const sp=document.createElement('span');sp.className='stretch';tools.appendChild(sp);
  if(!pl.system){const ren=document.createElement('button');ren.className='colBtn';ren.innerHTML=svg('edit')+'重命名';ren.onclick=()=>{aurPlaylist.renaming=!aurPlaylist.renaming;renderPlaylists()};tools.appendChild(ren);
    const del=document.createElement('button');del.className='colBtn danger';del.innerHTML=svg('trash')+(aurPlaylist.deleteArm===pl.id?'再点一次删除':'删除歌单');del.onclick=()=>{if(aurPlaylist.deleteArm===pl.id){const nm=pl.name;deletePlaylist(pl.id);renderPlaylists();toast('已删除歌单「'+nm+'」')}else{aurPlaylist.deleteArm=pl.id;renderPlaylists();toast('再点一次确认删除「'+pl.name+'」')}};tools.appendChild(del);
  }
  const play=document.createElement('button');play.className='colBtn primary';play.innerHTML=svg('play')+'播放全部';play.onclick=()=>playPlaylist(pl,0);tools.appendChild(play);detail.appendChild(tools);
  const head=document.createElement('div');head.className='plDetailHead';
  if(aurPlaylist.renaming&&!pl.system){
    const form=document.createElement('form');form.className='plRenameForm';const inp=document.createElement('input');inp.value=pl.name;inp.maxLength=60;const ok=document.createElement('button');ok.type='submit';ok.className='colBtn primary';ok.textContent='保存';const cancel=document.createElement('button');cancel.type='button';cancel.className='colBtn';cancel.textContent='取消';cancel.onclick=()=>{aurPlaylist.renaming=false;renderPlaylists()};form.append(inp,ok,cancel);
    form.onsubmit=e=>{e.preventDefault();const r=renamePlaylist(pl.id,inp.value);if(r.error){toast(r.error);inp.focus();return}aurPlaylist.renaming=false;renderPlaylists();toast('歌单已重命名为「'+pl.name+'」')};head.appendChild(form);setTimeout(()=>{inp.focus();inp.select()},30);
  }else{const sm=document.createElement('small');sm.textContent=pl.system?'SYSTEM COLLECTION · FAVORITES':'PLAYLIST · '+(pl.system?'':'LOCAL REFS');const h=document.createElement('h4');h.textContent=pl.name;const p=document.createElement('p');p.textContent=aurSummary(pl.items)+(pl.system?'　·　可在曲库中筛选喜欢':'　·　按 ↑ ↓ 整理顺序');head.append(sm,h,p)}
  detail.appendChild(head);
  const list=document.createElement('div');list.className='colList';list.id='playlistTracks';
  if(!pl.items.length){const em=document.createElement('div');em.className='colEmpty';em.innerHTML='<b>这张歌单还没有曲目</b>在曲库或播放队列中点击 <code>＋</code>，即可把曲目加入这张歌单。';list.appendChild(em)}
  pl.items.forEach((ref,i)=>{
    const row=document.createElement('div');row.className='ctRow';row.dataset.index=String(i);row.tabIndex=0;row.setAttribute('role','button');
    const num=document.createElement('div');num.className='ctNum';num.textContent=String(i+1).padStart(2,'0');
    const body=document.createElement('div');body.className='ctBody';const tr=document.createElement('div');tr.className='ctTitle';const b=document.createElement('b');b.textContent=ref.title||ref.name||'未命名';tr.appendChild(b);if(pl.system){const tag=document.createElement('span');tag.className='ctBadge';tag.textContent=HeliosLibrary.state.scanned&&!HeliosLibrary.getItem(ref.libraryId)?'待匹配':'喜欢';tr.appendChild(tag)}
    const sub=document.createElement('div');sub.className='ctSub';const bits=[];if(ref.artist)bits.push(ref.artist);if(ref.album)bits.push(ref.album);bits.push(ref.format||'音频');bits.push(refDuration(ref.durationMs)||'时长未知');sub.innerHTML=bits.map(esc).join('<i>/</i>');body.append(tr,sub);
    const act=document.createElement('div');act.className='ctActions';
    const mk=(label,cls,title,fn,disabled)=>{const bt=document.createElement('button');bt.type='button';bt.className=cls||'';bt.title=title;bt.setAttribute('aria-label',title);bt.innerHTML=label;if(disabled)bt.disabled=true;bt.onclick=e=>{e.stopPropagation();fn()};act.appendChild(bt)};
    if(!pl.system){mk('↑','up','上移一位',()=>{if(movePlaylistItem(pl,i,-1)){renderPlaylists();toast('已调整歌单顺序')}},i===0);mk('↓','down','下移一位',()=>{if(movePlaylistItem(pl,i,1)){renderPlaylists();toast('已调整歌单顺序')}},i===pl.items.length-1)}
    mk(svg('close'),'del',pl.system?'从喜欢中移除':'从歌单移除',()=>{if(!removeRefFromPlaylist(pl,ref.libraryId))return;renderPlaylists();if(aurPlaylist.open)syncFavoriteButton();toast('已从「'+pl.name+'」移除')});
    const open=()=>playPlaylist(pl,i,true);row.onclick=open;row.onkeydown=e=>{if(e.target===row&&e.key==='Enter')open()};row.append(num,body,act);list.appendChild(row);
  });
  detail.appendChild(list);installRemove(pl,tools,list);
}

/* ── add-to-playlist picker & loading playlist into the transport ─────────── */
let aurPickSeq=0;
function aurPickRef(ref,anchorBtn,title){
  if(!ref||!ref.libraryId){toast('请先从「曲库」打开曲目');return}
  if(!anchorBtn.id)anchorBtn.id='ctxPickAnchor'+(++aurPickSeq);
  openMenu(anchorBtn.id,252,()=>{
    node('small',esc(title||'加入歌单'));
    const favColor='var(--accent)';
    for(const pl of aurPlaylist.playlists){
      const has=playlistHas(pl,ref);
      const b=node('button','<i class="pickMark">'+(pl.system?'♥':'≡')+'</i><span>'+esc(pl.name)+'</span>'+(has?svg('check'):''),'opt'+(has?' selected':''));
      b.title=has?'已在歌单中 · 点击移除':'加入此歌单';b.onclick=()=>{
        closeMenu();if(has){if(removeRefFromPlaylist(pl,ref.libraryId))toast('已从「'+pl.name+'」移除')}else{const ok=addRefToPlaylist(pl,ref);toast(ok?'已加入「'+pl.name+'」':'未能加入，请检查歌单容量和本地存储')}
        syncFavoriteButton();if(aurPlaylist.open)syncCollection();
      };
    }
    sep();opt('新建歌单并加入…',false,()=>{
      let i=1,name='新歌单 '+String(i).padStart(2,'0');while(aurPlaylist.playlists.some(p=>p.name===name))name='新歌单 '+String(++i).padStart(2,'0');
      const r=createPlaylist(name,[ref]);if(r.error){toast(r.error);return}
      toast('已新建「'+name+'」并加入 · 可在歌单中重命名');if(aurPlaylist.open)syncCollection();
    },'plus');
  });
}
window.HeliosPlaylist={
  pickLibrary(it,btn){aurPickRef(refFromLibraryItem(it),btn,'将「'+(it.title||it.name)+'」加入歌单')}
};
function lazyTrack(item){
  const meta={title:item.title||item.name,artist:item.artist||'',album:item.album||'',genre:item.genre||'',year:item.year||0,track:item.track||0,disc:item.disc||0,format:item.format||String(item.ext||'').toUpperCase(),durationMs:item.durationMs||0,sampleRate:item.sampleRate||0,bits:item.bits||0,channels:item.channels||0,artVersion:item.artVersion,hasCover:!!item.hasCover,size:item.size||0,folder:item.folder||''};
  return {name:item.name,size:item.size,lastModified:item.modified,_libraryId:item.id,_lazy:true,_aurMeta:meta,_aurSidecar:item.sidecar};
}
async function resolveTrack(track,ticket){
  const {file,extra}=await HeliosLibrary.loadItem(track._libraryId);
  if(ticket!==requestId)return null;
  file._aurSidecar=!!extra.length;
  if(subStore.has(track))subStore.set(file,subStore.get(track));
  else if(extra.length)await attachCaptions(extra,[file],true);
  file._origin=track;
  return file;
}
async function playPlaylist(pl,startIndex=0,exact=false){
  if(aurPlaylist.playBusy){toast('正在载入上一张歌单…');return}
  if(!pl||!pl.items.length){toast('歌单为空，先在曲库中「＋歌单」加入曲目');return}
  if(typeof HeliosLibrary==='undefined'){toast('未连接到本机曲库');return}
  const ticket=++requestId,refs=pl.items.slice();
  aurPlaylist.playBusy=true;if(aurPlaylist.open)toast('正在载入「'+pl.name+'」…');
  try{
    const api=window.HeliosLibrary;
    await api.ensureReady();
    if(ticket!==requestId)return;
    const pairs=[];
    for(const [original,ref] of refs.entries()){
      const item=api.getItem(ref.libraryId);
      if(item&&!item.protectedFile)pairs.push({original,item});
    }
    if(!pairs.length)throw new Error('曲库中没有可用的文件，请重新扫描或添加文件夹');
    const missed=refs.length-pairs.length;
    let start=pairs.findIndex(p=>p.original>=Math.min(startIndex,refs.length-1));if(start<0)start=0;
    if(exact&&pairs[start].original!==startIndex)throw new Error('所选曲目待匹配，请在曲库中检查原文件');
    // Keep the previous transport intact until the requested track can be read.
    const audioFiles=pairs.map(({item})=>lazyTrack(item));
    const first=await resolveTrack(audioFiles[start],ticket);
    if(ticket!==requestId||!first)return;
    audioFiles[start]=first;
    if(mode==='file')audio.pause();
    queue.splice(0,queue.length,...audioFiles);current=-1;
    if(typeof aurResetQueueState==='function')aurResetQueueState();
    if(trackURL){URL.revokeObjectURL(trackURL);trackURL=null}
    await playFile(start);
    if(ticket+1!==requestId||queue[current]!==audioFiles[start]||mode!=='file'||audio.paused)return;
    if(aurPlaylist.open){aurPlaylist.tab='queue';renderCollection()}
    toast('正在播放歌单「'+pl.name+'」 · '+audioFiles.length+' 首'+(missed?' · 跳过 '+missed+' 首缺失曲目':''));
    if(aurPlaylist.open)closeCollection();
    if(HeliosLibrary.state.open)HeliosLibrary.closeLibrary();snapshotPlayer();
  }catch(e){toast('无法播放歌单：'+(e&&e.message?e.message:e))}
  finally{aurPlaylist.playBusy=false}
}

/* ── boot ────────────────────────────────────────────────────────────────── */
function setTheme(val,origin){
  settleSurface('theme');
  val=!!val;if(val===!!prefs.dark){syncAppearanceOptions();return}
  const applyNow=()=>{prefs.dark=val;save();controls();applyAppearance();syncAppearanceOptions();fieldView.dirty=true;fieldHud()};
  const root=document.documentElement;
  if(reduceMotion()||typeof document.startViewTransition!=='function'){applyNow();return}
  try{
    const r=$('theme').getBoundingClientRect(),x=(origin&&origin.x)||(r.left+r.width/2),y=(origin&&origin.y)||(r.top+r.height/2);
    const radius=Math.ceil(Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y)));
    root.style.setProperty('--theme-x',x+'px');root.style.setProperty('--theme-y',y+'px');root.style.setProperty('--theme-r',radius+'px');
    root.classList.add('theme-vt');
    transitionSurface('theme',val,applyNow);
  }catch(e){root.classList.remove('theme-vt');applyNow()}
}
function syncAppearanceOptions(){
  if(anchor!==$('settings'))return;
  menu.querySelectorAll('[data-key="dark"] button').forEach((b,i)=>{
    b.classList.toggle('selected',!!i===prefs.dark);b.setAttribute('aria-pressed',!!i===prefs.dark)
  });
}
function syncOverlayChrome(){
  const active=view==='monitor'&&!!prefs.overlay;
  const enabled=active||view==='stage';
  if(enabled&&!trackImage&&engine.fft.mixStale)engine.fft.updateImage();
  trackImage=enabled;
  $('fieldLayer').setAttribute('aria-hidden',String(!enabled));
  const b=$('overlayToggle');
  if(b){
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(!!prefs.overlay));
    b.title=prefs.overlay?'声像叠影：开启（点击收起）  V':'声像叠影：关闭（在监测首页歌词后方叠加实时声像）  V';
  }
}
function toggleOverlay(force){
  settleSurface();
  // A keyboard press from another layout simply lands on the monitor home with
  // the overlay switched on; no separate veil page exists any more.
  if(view!=='monitor'){
    if(force===false)return;
    prefs.overlay=true;save();showView('monitor');return;
  }
  const next=typeof force==='boolean'?force:!prefs.overlay;
  if(next===!!prefs.overlay&&next===document.body.classList.contains('overlay-on')){syncOverlayChrome();return}
  const layer=$('fieldLayer');if(!layer)return;
  const wasOn=document.body.classList.contains('overlay-on');
  prefs.overlay=next;save();syncOverlayChrome();
  if(next){
    document.body.classList.add('overlay-on');
    if(typeof fieldView!=='undefined'){fieldView.engine=null;fieldView.nodes.clear();fieldView.hover=fieldView.pinned=-1;fieldView.w=0}
    if(typeof fieldPinText==='function')fieldPinText();
    if(!reduceMotion()){
      layer.getAnimations().forEach(a=>a.cancel());
      layer.animate([
        {opacity:0,scale:.94},
        {opacity:1,scale:1}
      ],{duration:410,easing:'cubic-bezier(.22,.85,.2,1)'});
      $('overlayToggle').animate([{filter:'brightness(1.28)'},{filter:'none'}],{duration:460,easing});
      // A light travelling across the lyric stage ties the layer-in to the
      // same visual language as the top-level view sweep.
      $('sceneSweep').getAnimations().forEach(a=>a.cancel());
      $('sceneSweep').animate([
        {opacity:0,transform:'translateX('+(innerWidth*.21)+'px)',offset:0},
        {opacity:.55,transform:'translateX('+(innerWidth*.5)+'px)',offset:.5},
        {opacity:0,transform:'translateX('+(innerWidth*.79)+'px)',offset:1}
      ],{duration:410,easing:'cubic-bezier(.33,1,.68,1)'});
    }
    if(!wasOn)toast('声像叠影已开启 · 声像出现在监测首页歌词后方');
  }else{
    if(reduceMotion()){document.body.classList.remove('overlay-on');if(typeof fieldPinText==='function')fieldPinText();}
    else{
      layer.getAnimations().forEach(a=>a.cancel());
      const a=layer.animate([
        {opacity:1,scale:1},
        {opacity:0,scale:.965}
      ],{duration:215,easing:'cubic-bezier(.4,0,.6,1)'});
      a.onfinish=()=>{if(!prefs.overlay)document.body.classList.remove('overlay-on')};
    }
    toast('声像叠影已收起 · 监测首页保持原样');
  }
  dirty=true;
}
/* ── resumable local playback ───────────────────────────────────────────── */
function initRelease(){
  loadPlaylists();buildCollectionUI();initImaging();applyPlaybackRate();initMediaSessionActions();
  if($('overlayToggle'))$('overlayToggle').onclick=()=>toggleOverlay();
  syncOverlayChrome();
  if($('shuffle'))$('shuffle').classList.add('has-ripple');
  window.addEventListener('resize',()=>{if(typeof fieldView!=='undefined'){fieldView.w=0;fieldPinText()}});
  // Keep the active tab's badge counts fresh when existing controls update.
  const listBtn=$('list');if(listBtn){listBtn.onclick=()=>toggleCollection();listBtn.title='播放队列与歌单  U';listBtn.setAttribute('aria-label',listBtn.title)}
  $('favorite')?.setAttribute('aria-pressed','false');
  syncFavoriteButton();syncCollection();if(typeof updatePlayer==='function')updatePlayer();
  initContinuity();initSleeve();
}
startUI();
initRelease();
