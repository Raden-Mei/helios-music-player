// Selection stores IDs, not audio buffers. Queue entries are resolved on demand.
function enqueueSongs(items,next){
  if(!items.length)return;
  if(queue.length+items.length>10000){toast('播放队列最多 10,000 首，本次未更改');return}
  const tracks=items.map(lazyTrack),start=next?Math.max(0,current+1):queue.length;
  queue.splice(start,0,...tracks);
  if(next){
    const move=n=>n>=start?n+tracks.length:n;
    if(aurShuffleBag)aurShuffleBag=aurShuffleBag.map(move);
    for(let i=0;i<aurShuffleHistory.length;i++)aurShuffleHistory[i]=move(aurShuffleHistory[i]);
    if(prefs.shuffle)manualNext.unshift(...tracks);
  }
  aurQueueAdded(start,tracks.length);if(mode==='preview')refreshSource();syncCollection();updatePlayer();snapshotPlayer();
  toast((next?'下一首播放':'已加入队列')+' · '+tracks.length+' 首');
}
function groupToList(items,pl,remove=false){
  if(!pl||!items.length)return;
  const prev=pl.items,ids=new Set(prev.map(t=>t.libraryId)),selected=new Set(items.map(t=>t.id));
  const result=remove?prev.filter(t=>!selected.has(t.libraryId)):prev.concat(items.filter(t=>!ids.has(t.id)).map(refFromLibraryItem));
  if(result.length===prev.length){toast('所选歌曲已在「'+pl.name+'」中');return}
  if(result.length>500){toast('歌单最多 500 首，还可添加 '+(500-prev.length)+' 首，本次未更改');return}
  pl.items=result;
  if(!savePlaylists()){pl.items=prev;return}
  syncFavoriteButton();HeliosLibrary.syncLikes();
  toast((remove?'已移除':'已加入')+' · '+Math.abs(prev.length-result.length)+' 首 · '+pl.name);
}
function chooseList(items){
  if(!items.length)return;
  openMenu('libChoose',245,()=>{
    node('small','加入歌单 · '+items.length+' 首');
    opt('＋ 新建歌单并加入',false,()=>{
      if(items.length>500){toast('单张歌单最多 500 首，本次未更改');return}
      let n=1;while(aurPlaylist.playlists.some(pl=>pl.name==='新歌单 '+n))n++;
      const result=createPlaylist('新歌单 '+n,items.map(refFromLibraryItem));
      if(result.error){toast(result.error);return}
      aurPlaylist.detail=result.playlist.id;aurPlaylist.renaming=true;openCollection('playlists');
    });
    sep();
    for(const pl of aurPlaylist.playlists)opt(pl.name,false,()=>groupToList(items,pl));
  });
}
let removing=null;
function cancelRemove(){
  if(!removing)return false;
  removing=null;renderCollection();return true;
}
function removeMany(pl,rows){
  const ids=removing.ids;
  if(!ids.size)return;
  if(!removing.armed){removing.armed=true;paintRemove(rows);return}
  const prev=pl?pl.items:queue,rest=prev.filter((t,i)=>!ids.has(i)),n=prev.length-rest.length;
  if(pl){
    pl.items=rest;
    if(!savePlaylists()){pl.items=prev;return}
    syncFavoriteButton();HeliosLibrary.syncLikes();
  }else{
    const was=queue[current],lost=ids.has(current),next=rest.indexOf(was);
    const pending=new Set(manualNext);
    queue.splice(0,queue.length,...rest);current=next;
    if(lost){
      ++requestId;audio.pause();audio.removeAttribute('src');audio.load();
      if(trackURL)URL.revokeObjectURL(trackURL);trackURL=null;
      if(mode==='file')standby();
    }
    aurResetQueueState();manualNext=rest.filter(t=>pending.has(t));if(!lost&&trackURL)aurSrcTicket=requestId;
    updatePlayer();
  }
  removing=null;renderCollection();snapshotPlayer();toast('已移除 '+n+' 首 · 原文件保留');
}
function paintRemove(rows){
  const {ids,armed}=removing;
  for(const r of rows.querySelectorAll('.ctRow')){
    const i=+r.dataset.index,on=ids.has(i);
    r.setAttribute('aria-checked',String(on));r.classList.toggle('picked',on);
    r.querySelector('.ctNum').textContent=on?'☑':'□';
  }
  $('removeAll').textContent=ids.size===(rows.id==='queueList'?queue.length:rows.childElementCount)?'取消全选':'全选';
  $('removeDone').textContent=(armed?'确认移除':'移除所选')+' · '+ids.size;
  $('removeDone').disabled=!ids.size;
}
function installRemove(pl,tools,rows){
  const key=pl?.id||'queue';
  const active=removing?.key===key;
  if(!rows.querySelector('.ctRow')){removing=null;return}
  const button=(id,label,fn)=>{
    const b=document.createElement('button');b.className='colBtn';b.textContent=label;b.id=id;b.onclick=fn;tools.appendChild(b);return b;
  };
  tools.classList.toggle('multi',active);
  if(!active){
    button('removeStart'+key,'多选',()=>{removing={key,ids:new Set(),armed:false};renderCollection()});
    return;
  }
  button('removeCancel','取消',cancelRemove);
  button('removeAll','全选',()=>{
    removing.armed=false;
    if(removing.ids.size===(rows.id==='queueList'?queue.length:rows.childElementCount))removing.ids.clear();
    else for(let i=0;i<(rows.id==='queueList'?queue.length:rows.childElementCount);i++)removing.ids.add(i);
    paintRemove(rows);
  });
  button('removeDone','移除所选',()=>removeMany(pl,rows)).classList.add('danger');
  for(const row of rows.querySelectorAll('.ctRow')){
    const i=Number(row.dataset.index);
    row.setAttribute('role','checkbox');row.querySelector('.ctActions').hidden=true;
    row.onclick=()=>{
      const ids=removing.ids;ids.has(i)?ids.delete(i):ids.add(i);removing.armed=false;
      row.classList.toggle('picked',ids.has(i));row.setAttribute('aria-checked',String(ids.has(i)));
      row.querySelector('.ctNum').textContent=ids.has(i)?'☑':'□';
      $('removeDone').disabled=!ids.size;$('removeDone').textContent='移除所选 · '+ids.size;
      $('removeAll').textContent=ids.size===(rows.id==='queueList'?queue.length:rows.childElementCount)?'取消全选':'全选';
    };
    row.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();row.click()}};
  }
  paintRemove(rows);
}

function coverURL(id,m){
  return 'https://helios.invalid/library/cover/'+encodeURIComponent(id)+'?v='+encodeURIComponent(m.artVersion||'0');
}
function initSleeve(){
  const d=document.createElement('dialog');d.id='sleeve';d.setAttribute('aria-labelledby','sleeveTitle');
  d.innerHTML='<div id="sleeveArt"></div><div class="sleeveText"><strong id="sleeveTitle"></strong><p id="sleeveSub"></p></div><button aria-label="关闭封面" class="icon">'+svg('close')+'</button>';
  document.body.append(d);
  const cover=$('cover');cover.title='查看专辑封面';cover.tabIndex=0;cover.setAttribute('role','button');cover.setAttribute('aria-label',cover.title);
  cover.onclick=showSleeve;
  cover.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showSleeve()}};
  const hide=()=>{
    if(!d.open)return;
    if(reduceMotion())d.close();
    else d.animate([{opacity:1,scale:1},{opacity:0,scale:.97}],{duration:135,easing:'ease-in'}).onfinish=()=>d.close();
  };
  d.onclick=hide;d.oncancel=e=>{e.preventDefault();hide()};
  d.onclose=()=>$('sleeveArt').replaceChildren();
  window.addEventListener('keydown',e=>{
    if(d.open&&e.key!=='Tab'){e.stopImmediatePropagation();if(e.key==='Escape'){e.preventDefault();hide()}else if(e.code==='Space'){e.preventDefault();togglePlayback()}}
  },true);
}
function showSleeve(){
  const d=$('sleeve'),file=queue[current];if(mode!=='file'||!file){HeliosLibrary.openLibrary();return}
  const m=metaForFile(file),img=new Image();
  img.alt='';img.onerror=()=>{img.onerror=null;img.src=$('cover').toDataURL()};
  img.src=m.hasCover&&file._libraryId?coverURL(file._libraryId,m):$('cover').toDataURL();
  $('sleeveArt').replaceChildren(img);
  $('sleeveTitle').textContent=m.title||file.name;
  $('sleeveSub').textContent=[m.artist,m.album,m.year||'',m.genre].filter(Boolean).join('  ·  ')||m.format||'本地音乐';
  if(!d.open){d.showModal();if(!reduceMotion())d.animate([{opacity:0,scale:.93},{opacity:1,scale:1}],{duration:310,easing})}
}
