/* Local download library UI. Talks to Helios.LocalLibrary in the desktop host. */
(function(){
  const veil=document.createElement('div');veil.id='libraryVeil';veil.hidden=true;
  const panel=document.createElement('section');panel.id='libraryPanel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','libTitle');
  const iconSearch='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg>';
  const iconDownload='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m0 0-4.2-4.2M12 14l4.2-4.2M4 17v3h16v-3"/></svg>';
  const iconFolder='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7V5.5A1.5 1.5 0 0 1 4.5 4H9l2.5 2.5H19A1.5 1.5 0 0 1 20.5 8v9.5A1.5 1.5 0 0 1 19 19H5a2 2 0 0 1-2-2z"/><path d="M12 10v5m0 0-2-2m2 2 2-2"/></svg>';
  const iconRefresh='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.2 6M20 5v6h-6"/></svg>';
  const iconFile='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 17V6a1 1 0 0 1 1-1h5l3 3h7a1 1 0 0 1 1 1v2M3 20l2.2-7h16l-2.2 7z"/></svg>';
  const iconPlay='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5 20 12 7 19.5z"/></svg>';
  panel.innerHTML=
    '<div class="libHead"><div><small>MUSIC  /  LIBRARY</small><h3 id="libTitle">我的曲库</h3><p>双击播放，或多选歌曲加入队列和歌单。</p></div><button class="libClose" id="libClose" title="关闭  Esc">'+
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19"/></svg></button></div>'+
    '<div class="libTools"><button class="libBtn" id="libRescan">'+iconRefresh+'重新扫描</button><button class="libBtn" id="libAddFolder">'+iconFolder+'添加文件夹</button><button class="libBtn" id="libPick">'+iconFile+'打开文件…</button><input class="libSearch" id="libSearch" type="search" aria-label="搜索曲名、歌手、专辑或文件夹" autocomplete="off" spellcheck="false" placeholder="搜索曲名、歌手、专辑…　Ctrl K"></div>'+
    '<div class="libRoots" id="libRoots"></div><div class="libStatus" id="libStatus">打开曲库后开始扫描下载目录…</div>'+
    '<div class="libFilter"><button id="libLiked" aria-pressed="false">'+svg('heart')+'只看喜欢 <b id="libLikedCount">0</b></button><span id="libCount" role="status"></span><button id="libUndo" hidden>撤销移除</button><button class="libBtn" id="libBatch">多选</button><button class="libBtn primary" id="libPlayAll" title="用搜索结果替换播放队列">'+iconPlay+'播放全部</button></div>'+
    '<div id="libBatchBar" hidden><button id="libAll">全选结果</button><button id="libNone" title="清除所有勾选">清空选择</button><span id="libTotal" role="status"></span><button id="libPlayMarked" title="用已选歌曲替换队列">播放</button><button id="libNext">下一首播放</button><button id="libAppend">加入队列</button><button id="libLikeMarked">喜欢</button><button id="libChoose">＋ 歌单</button></div>'+
    '<div class="libList" id="libList" role="list" aria-label="本机曲目"></div>'+
    '<div class="libFoot"><span class="selectHelp">Shift 连选　·　Ctrl A 全选结果　·　Esc 退出多选</span><span><kbd>↑</kbd> <kbd>↓</kbd> 选曲　·　<kbd>Enter</kbd> 播放　·　<kbd>Ctrl D</kbd> 喜欢</span><span><kbd>Esc</kbd> 关闭　·　双击行播放</span></div>';
  document.body.appendChild(veil);document.body.appendChild(panel);
  // Discoverable footer button, built after the original UI icon pass.
  const listBtn=document.getElementById('list');
  let trigger=document.getElementById('downloads');
  if(!trigger&&listBtn){
    trigger=document.createElement('button');trigger.id='downloads';trigger.className='icon';trigger.setAttribute('aria-label','搜索曲库');
    trigger.innerHTML=iconSearch+'<span>曲库</span>';trigger.title='搜索本机曲库  Ctrl K';trigger.firstElementChild.classList.add('ico');listBtn.parentNode.insertBefore(trigger,listBtn);
  }
  const el=id=>document.getElementById(id);
  const state={items:[],roots:[],open:false,busy:false,opening:'',query:'',currentId:null,scanned:false,likedOnly:false};
  const readyWaiters=[];
  const box=el('libList'),search=el('libSearch');
  let byId=new Map(),byName=new Map(),byFile=new Map(),liked=new Set(),filtered=[],prevQuery='',filterLiked=false;
  let startRow=-1,endRow=-1,cursor=-1,scrollFrame=0,composing=false,scanId=0,undoTimer;
  const normalized=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/[\s_.\/\\·—-]+/g,' ').trim();
  const fileKey=(name,size,modified)=>[name.toLowerCase(),size,modified].join('\0');
  const unique=(map,key,it)=>map.set(key,map.has(key)?null:it);
  const getItem=id=>byId.get(id);
  function matchFile(file){
    const found=byFile.get(fileKey(file.name,file.size,file.lastModified));
    return found&&!found.protectedFile?found:null;
  }
  const host=window.chrome&&window.chrome.webview?window.chrome.webview:null;
  const marked=new Set();
  let batch=false,lastMark=-1,restoreTop=null,lastTop=0;
  const visibleSongs=()=>filtered.filter(t=>!t.protectedFile);
  const chosen=()=>Array.from(marked,id=>byId.get(id)).filter(t=>t&&!t.protectedFile);
  function cacheItem(item,fresh){
    if(!item)return;
    const old=byId.get(item.id);
    if(!old||!state.scanned)byId.set(item.id,item);
    if(fresh)state.scanned=false;
  }
  function place(){return {query:search.value,likedOnly:state.likedOnly,top:restoreTop??(state.open?box.scrollTop:lastTop),batch,marked:[...marked]}}
  function restorePlace(p){
    search.value=state.query=typeof p.query==='string'?p.query:'';
    state.likedOnly=!!p.likedOnly;el('libLiked').setAttribute('aria-pressed',String(state.likedOnly));
    restoreTop=lastTop=Math.max(0,Number(p.top)||0);
    batch=!!p.batch;if(batch&&Array.isArray(p.marked))p.marked.forEach(id=>marked.add(id));
  }
  function adjustTop(){if(restoreTop!==null&&state.open&&state.scanned){box.scrollTop=restoreTop;restoreTop=null;drawWindow()}}
  const bar=el('libBatchBar');
  function updateBar(){
    panel.classList.toggle('selecting',batch);bar.hidden=!batch;
    el('libBatch').textContent=batch?'完成':'多选';
    el('libBatch').setAttribute('aria-pressed',String(batch));
    el('libPlayAll').disabled=!filtered.length||!filtered.some(t=>!t.protectedFile);
    if(!batch)return;
    const n=marked.size,vis=visibleSongs(),count=vis.reduce((s,it)=>s+Number(marked.has(it.id)),0);
    el('libTotal').textContent='已选 '+n+(count<n?' · 另有 '+(n-count)+' 首在其他结果':'');
    el('libAll').disabled=!vis.length;
    el('libAll').textContent=vis.length&&count===vis.length?'取消全选':'全选结果';
    for(const b of bar.querySelectorAll('button:not(#libAll)'))b.disabled=!n;
    el('libLikeMarked').textContent=n&&[...marked].every(id=>liked.has(id))?'取消喜欢':'喜欢';
  }
  function toggleBatch(){
    batch=!batch;marked.clear();lastMark=-1;renderList();
    if(batch&&!reduceMotion())bar.animate([{opacity:0,transform:'translateY(-5px)'},{opacity:1,transform:'none'}],{duration:200,easing});
  }
  function cancelSelection(){if(!state.open||!batch)return false;toggleBatch();return true}
  function selectAt(i,range){
    const it=filtered[i];if(!it||it.protectedFile)return;
    const from=range&&lastMark>=0?lastMark:i,canAdd=range||!marked.has(it.id);
    for(let n=Math.min(i,from);n<=Math.max(from,i);n++){
      const t=filtered[n];if(t&&!t.protectedFile)canAdd?marked.add(t.id):marked.delete(t.id);
    }
    lastMark=i;cursor=i;renderList();
  }
  function playGroup(tracks){
    if(!tracks.length)return;
    playPlaylist({name:batch?'所选歌曲':search.value||'本机曲库',items:tracks.map(refFromLibraryItem)});
  }
  el('libBatch').onclick=toggleBatch;
  el('libAll').onclick=()=>{
    const list=visibleSongs(),off=list.every(t=>marked.has(t.id));
    for(const t of list)off?marked.delete(t.id):marked.add(t.id);
    lastMark=-1;renderList();
  };
  el('libNone').onclick=()=>{marked.clear();lastMark=-1;renderList()};
  el('libPlayAll').onclick=()=>playGroup(visibleSongs());
  el('libPlayMarked').onclick=()=>playGroup(chosen());
  el('libAppend').onclick=()=>enqueueSongs(chosen(),false);
  el('libNext').onclick=()=>enqueueSongs(chosen(),true);
  el('libLikeMarked').onclick=()=>{groupToList(chosen(),aurFavorites(),[...marked].every(id=>liked.has(id)));updateBar()};
  el('libChoose').onclick=()=>chooseList(chosen());
  panel.addEventListener('keydown',e=>{
    if(batch&&e.ctrlKey&&e.code==='KeyA'&&!e.isComposing&&(e.target!==search||!search.value)){
      e.preventDefault();if(!e.repeat)el('libAll').click();
    }
  });
  function makeThumb(it){
    const thumb=document.createElement('div');thumb.className='libThumb';
    const letter=Array.from(it.album||it.title||it.name||'H')[0].toUpperCase();
    thumb.setAttribute('aria-hidden','true');if(!it.hasCover)thumb.textContent=letter;
    if(it.hasCover){
      const img=new Image();img.alt='';img.decoding='async';img.loading='lazy';
      img.onerror=()=>{thumb.textContent=letter};img.src=coverURL(it.id,it);thumb.append(img);
    }
    return thumb;
  }
  function fmtSize(n){if(!isFinite(n)||n<=0)return'';if(n>=1048576)return (n/1048576).toFixed(n>=10485760?0:1)+' MB';if(n>=1024)return Math.round(n/1024)+' KB';return n+' B'}
  function fmtDur(ms){if(!isFinite(ms)||ms<=0)return'';const s=Math.round(ms/1000),m=Math.floor(s/60);return m+':'+String(s%60).padStart(2,'0')}
  function fmtDate(ms){if(!ms)return'';const d=new Date(ms);return (d.getMonth()+1)+'月'+d.getDate()+'日 '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
  function setStatus(text,warn){const s=el('libStatus');s.textContent=text;s.classList.toggle('warn',!!warn)}
  function setBusy(on){state.busy=on;el('libAddFolder').disabled=on;panel.setAttribute('aria-busy',String(on));if(trigger)trigger.classList.toggle('libraryBusy',on);const b=el('libRescan');if(b)b.disabled=on}
  function requestScan(){
    if(state.busy)return;
    if(!host){setStatus('当前是浏览器预览：拖入或打开本地文件仍可用；自动扫描下载目录仅在 Helios 桌面版可用。',true);state.scanned=true;renderAll();readyWaiters.splice(0).forEach(fn=>fn());return}
    const refresh=state.scanned&&state.items.length;
    setBusy(true);setStatus('正在扫描本机曲库…');host.postMessage(refresh?'library:refresh':'library:scan');
  }
  function renderRoots(){
    const box=el('libRoots');box.textContent='';
    for(const r of state.roots){
      const chip=document.createElement('span');chip.className='libRoot'+(r.custom?' custom':'');chip.title=r.path;
      const b=document.createElement('b');b.textContent=r.label;const i=document.createElement('i');i.textContent=r.count+' 项';chip.append(b,i);box.appendChild(chip);
    }
  }
  function badge(text,cls){const b=document.createElement('span');b.className='libBadge'+(cls?' '+cls:'');b.textContent=text;return b}
  function filterResults(reset=false){
    const q=normalized(state.query);
    if(!reset&&q===prevQuery&&filterLiked===state.likedOnly)return;
    const narrow=!reset&&filterLiked===state.likedOnly&&prevQuery&&q.startsWith(prevQuery);
    const pool=narrow?filtered:state.items;
    const tokens=q?q.split(' '):[];
    filtered=(!q&&!state.likedOnly)?state.items:pool.filter(it=>(!state.likedOnly||liked.has(it.id))&&tokens.every(k=>it._search.includes(k)));
    lastMark=-1;prevQuery=q;filterLiked=state.likedOnly;cursor=-1;
    state.matches=filtered.length;
    el('libCount').textContent=q||filterLiked?filtered.length+' 项匹配':'';
    renderList();
  }
  function paintLike(button,it){
    const on=liked.has(it.id);
    button.classList.toggle('active',on);button.setAttribute('aria-pressed',String(on));
    button.title=on?'取消喜欢':'喜欢';button.setAttribute('aria-label',button.title+' · '+it.title);
  }
  function syncLikes(refresh=true){
    liked=new Set((aurFavorites()?.items||[]).map(ref=>ref.libraryId));
    let count=0;for(const id of liked)if(byId.has(id))count++;
    el('libLikedCount').textContent=count;
    if(!refresh||!state.open)return;
    if(state.likedOnly){filterResults(true);return}
    for(const btn of box.querySelectorAll('.libLike')){
      const it=byId.get(btn.closest('.libItem').dataset.id);if(it)paintLike(btn,it);
    }
  }
  function favoriteItem(it,button){
    if(!it||it.protectedFile)return;
    const ref=refFromLibraryItem(it),pl=aurFavorites(),idx=pl.items.findIndex(x=>x.libraryId===it.id);
    const undo=el('libUndo');clearTimeout(undoTimer);undo.hidden=true;
    if(idx>=0){
      if(!removeRefFromPlaylist(pl,it.id))return;
      undo.hidden=false;undo.title='恢复「'+it.title+'」';
      undo.onclick=()=>{undo.hidden=true;if(!playlistHas(pl,ref)&&addRefToPlaylist(pl,ref,idx))syncFavoriteButton()};
      undoTimer=setTimeout(()=>{undo.hidden=true},5000);
      if(state.likedOnly)search.focus({preventScroll:true});
    }else{
      if(!addRefToPlaylist(pl,ref)){toast('无法加入喜欢，请检查歌单容量或本地存储');return}
      if(button&&!reduceMotion())button.querySelector('svg').animate([{scale:.78},{scale:1.22},{scale:1}],{duration:258,easing});
    }
    syncFavoriteButton();
  }
  function renderList(){
    updateBar();
    state.currentId=mode==='file'?queue[current]?._libraryId||'':'';
    startRow=endRow=-1;drawWindow();
  }
  function drawWindow(){
    if(!state.open)return;
    const list = filtered;
    const h=parseFloat(getComputedStyle(box).getPropertyValue('--itemH'))||60;
    const height=box.clientHeight||400;
    const scroll=Math.min(box.scrollTop,Math.max(0,h*list.length-height));
    const first=Math.max(0,Math.floor(scroll/h)-4),last=Math.min(list.length,Math.ceil((scroll+height)/h)+4);
    if(first===startRow&&last===endRow)return;
    startRow=first;endRow=last;
    const focus=box.contains(document.activeElement)?document.activeElement:null;
    const focusId=focus?.closest('.libItem')?.dataset.id;
    if(anchor&&box.contains(anchor))closeMenu(true);
    if(!list.length){
      box.replaceChildren();
      const empty=document.createElement('div');empty.className='libEmpty';
      if(state.busy){empty.innerHTML='<b>正在建立曲库索引…</b>可继续播放和监测。'}
      else if(state.likedOnly&&!state.query){empty.innerHTML='<b>当前曲库还没有喜欢的歌曲</b>关闭「只看喜欢」，点击曲目旁的心形即可收藏。'}
      else if(state.items.length){empty.innerHTML='<b>没有匹配的音频</b>换个关键词，或清空筛选。';}
      else if(!host){empty.innerHTML='<b>浏览器预览模式</b>可在桌面版自动扫描，或直接用「打开文件…」。';}
      else{empty.innerHTML='<b>还没有发现下载的音频</b>把歌曲下载到「音乐」或「下载」文件夹，或点击「添加文件夹」选择音乐所在目录。<br>支持同名 <code>.lrc</code>、<code>.srt</code>、<code>.vtt</code> 与音频内置歌词。';}
      box.appendChild(empty);return;
    }
    const rows=document.createDocumentFragment();
    const spacer=n=>{const d=document.createElement('div');d.style.height=n*h+'px';d.setAttribute('aria-hidden','true');rows.appendChild(d)};
    spacer(first);
    for(let i=first;i<last;i++){
      const it=list[i];
      const row=document.createElement('div');row.className='libItem'+(it.protectedFile?' protected':'')+(state.currentId===it.id?' current':'');row.dataset.id=it.id;row.dataset.kind=it.protectedFile?'protected':(it.sidecar?'lyrics':'audio');
      row.setAttribute('role','listitem');row.setAttribute('aria-posinset',i+1);row.setAttribute('aria-setsize',list.length);
      row.classList.toggle('cursor',cursor===i);
      const num=document.createElement('div');num.className='libNum';num.textContent=String(i+1).padStart(2,'0');
      const body=document.createElement('div');body.className='libBody';
      const tr=document.createElement('div');tr.className='libTitleRow';
      const title=document.createElement('span');title.className='libTitle';title.textContent=(it.title||it.name||'未命名音频');title.title=it.name||'';tr.appendChild(title);
      if(it.protectedFile)tr.appendChild(badge('Apple Music 受保护','protected'));
      if(it.sidecar)tr.appendChild(badge((it.lyricSource||'外置歌词 · LRC'),'lyrics'));
      const sub=document.createElement('div');sub.className='libSub';
      const bits=[];
      if(it.artist)bits.push(it.artist);
      if(it.album)bits.push(it.album);
      if(it.track)bits.push('#'+it.track);if(it.year)bits.push(it.year);if(it.genre)bits.push(it.genre);
      bits.push((it.format||it.ext||'').toUpperCase());
      if(it.sampleRate)bits.push((it.sampleRate/1000).toFixed(it.sampleRate%1000?1:0)+' kHz');
      if(it.bits)bits.push(it.bits+'-bit');
      if(it.durationMs)bits.push(fmtDur(it.durationMs));
      else bits.push(fmtSize(it.size));
      if(it.folder)bits.push(it.folder);
      if(it.modified)bits.push(fmtDate(it.modified));
      bits.filter(Boolean).forEach((s,i)=>{if(i){const sep=document.createElement('i');sep.textContent='/';sub.appendChild(sep)}const sp=document.createElement('span');sp.textContent=s;sp.title=s;sub.appendChild(sp)});
      body.append(tr,sub);
      const act=document.createElement('div');act.className='libAct';
      if(!it.protectedFile){
        const heart=document.createElement('button');heart.type='button';heart.className='libLike';heart.innerHTML=svg('heart');paintLike(heart,it);
        heart.onclick=e=>{e.stopPropagation();favoriteItem(it,heart)};act.append(heart);
        const add=document.createElement('button');add.className='libAddBtn';add.type='button';add.title='加入歌单…';add.innerHTML='＋<span>歌单</span>';
        add.onclick=e=>{e.stopPropagation();if(window.HeliosPlaylist)window.HeliosPlaylist.pickLibrary(it,add)};
        act.appendChild(add);
        const more=document.createElement('button');more.type='button';more.className='libMore';more.id='moreSong'+i;more.title='播放选项';more.textContent='•••';
        more.onclick=e=>{e.stopPropagation();openMenu(more.id,208,()=>{
          node('small',esc(it.title||it.name));opt('下一首播放',false,()=>enqueueSongs([it],true));opt('加入队列',false,()=>enqueueSongs([it],false));
          if(it.album)opt('查看专辑',false,()=>{search.value=it.album;search.dispatchEvent(new Event('input'));search.focus()})
        })};act.append(more);
      }
      const btn=document.createElement('button');btn.className='libPlay';btn.type='button';
      if(it.protectedFile){btn.disabled=true;btn.textContent='受保护';btn.title='Apple Music 下载受 DRM 保护，无法由本地解码器直接播放';}
      else{btn.innerHTML=iconPlay+'<span>'+(state.opening===it.id?'读取中':'播放')+'</span>';btn.title='在 Helios 中播放此音频并自动读取歌词';btn.onclick=e=>{e.stopPropagation();openItem(it.id)}}
      act.appendChild(btn);row.append(num,makeThumb(it),body,act);
      if(batch&&!it.protectedFile){
        row.classList.toggle('picked',marked.has(it.id));num.textContent='';
        const check=document.createElement('input');check.type='checkbox';check.checked=marked.has(it.id);check.setAttribute('aria-label','选中 '+it.title);num.append(check);
        row.onclick=e=>{if(e.detail<2)selectAt(i,e.shiftKey)};
      }
      if(it.protectedFile)row.onclick=()=>{setStatus('已识别「'+(it.title||it.name)+'」'+(it.artist?' — '+it.artist:'')+'（'+fmtDur(it.durationMs)+'）。'+it.note+'。',true);};
      else if(!batch)row.ondblclick=e=>{if(!e.target.closest('button'))openItem(it.id)};
      rows.appendChild(row);
    }
    spacer(list.length-last);
    box.replaceChildren(rows);
    if(focusId){
      const row=[...box.querySelectorAll('.libItem')].find(r=>r.dataset.id===focusId);
      (row?.querySelector('.'+focus.classList[0])||search).focus({preventScroll:true});
    }
  }
  function renderAll(){panel.classList.toggle('short-list',state.scanned&&state.items.length<=4);renderRoots();syncLikes(false);filterResults(true)}
  async function applyResult(res){
    const id=++scanId;
    if(res.error){setBusy(false);state.scanned=false;setStatus('扫描遇到问题，保留原索引 · '+res.error,true);renderAll();readyWaiters.splice(0).forEach(fn=>fn());return}
    if(res.unchanged&&state.items.length===res.limited){
      completeScan(res);return;
    }
    const items=Array.isArray(res.items)?res.items:[],ids=new Map(),names=new Map(),files=new Map();
    let lyrics=0,protectedCount=0,last=performance.now();
    for(let i=0;i<items.length;i++){
      const it=items[i],old=byId.get(it.id);
      const fields=[it.title,it.name,it.artist,it.album,it.genre,it.year,it.track?'track:'+it.track+' 音轨:'+it.track:'',it.disc?'disc:'+it.disc+' 碟:'+it.disc:'',it.folder,it.rootLabel,it.ext,it.format,it.sidecarName];
      it._search=old?._search&&old.modified===it.modified&&old.size===it.size&&old.sidecarName===it.sidecarName&&old.folder===it.folder&&old.rootLabel===it.rootLabel&&old.genre===it.genre&&old.year===it.year?old._search:normalized(fields.join(' '));
      ids.set(it.id,it);
      unique(names,it.name.toLowerCase(),it);unique(files,fileKey(it.name,it.size,it.modified),it);
      if(it.protectedFile)protectedCount++;else if(it.sidecar)lyrics++;
      if(i%256===255&&performance.now()-last>6){
        await new Promise(resolve=>setTimeout(resolve,0));if(id!==scanId)return;last=performance.now();
      }
    }
    byId=ids;byName=names;byFile=files;state.items=items;
    state.lyrics=lyrics;state.protectedCount=protectedCount;completeScan(res);
  }
  function completeScan(res){
    const {items,lyrics,protectedCount}=state;state.roots=res.roots||[];state.scanned=true;
    for(const id of marked)if(!byId.has(id)||byId.get(id).protectedFile)marked.delete(id);
    state.stats={ms:res.elapsedMs,unchanged:res.unchanged,reused:res.reused,truncated:res.truncated,skipped:res.skipped};
    setBusy(false);
    if(!res.truncated&&!res.skipped)migrateLegacyRefs(byName);
    const msg=[items.length+' 项音频',lyrics?lyrics+' 项带外置歌词':'',protectedCount?protectedCount+' 项受保护':'',res.reused?'复用 '+res.reused+' 项索引':'',res.truncated?'已达扫描上限，请选择更小的文件夹':'',res.skipped?'跳过 '+res.skipped+' 项':''].filter(Boolean);
    setStatus(msg.join('　·　'),!!res.truncated||!!res.skipped);
    if(res.unchanged){renderRoots();syncLikes()}else renderAll();
    syncFavoriteButton();adjustTop();reconnectQueue();
    readyWaiters.splice(0).forEach(fn=>fn());
  }
  function openLibrary(){
    if(state.open)return;
    settleSurface();closeMenu(true);if(aurPlaylist.open)closeCollection(true);
    panel.getAnimations().forEach(a=>a.cancel());veil.getAnimations().forEach(a=>a.cancel());
    state.open=true;panel.inert=false;veil.inert=false;veil.hidden=false;panel.hidden=false;if(trigger)trigger.classList.add('active');
    restoreTop=restoreTop??lastTop;renderAll();adjustTop();
    if(!state.scanned||!state.items.length)requestScan();
    setTimeout(()=>{const s=el('libSearch');if(state.open&&s&&innerWidth>600)s.focus({preventScroll:true})},40);
  }
  function closeLibrary(instant=false){
    if(!state.open)return;
    lastTop=box.scrollTop;closeMenu(true);state.open=false;panel.inert=true;veil.inert=true;
    if(trigger)trigger.classList.remove('active');
    const end=()=>{
      if(state.open)return;
      veil.hidden=panel.hidden=true;
      if(!aurPlaylist.open&&instant!==true)trigger?.focus({preventScroll:true});
    };
    const entering=panel.getAnimations().some(a=>a.animationName==='libIn'&&a.playState!=='finished');
    if(instant===true||entering||reduceMotion()){end();return}
    veil.animate([{opacity:1},{opacity:0}],{duration:120,fill:'forwards'});
    const a=panel.animate([{opacity:1,scale:1},{opacity:0,scale:.975}],{duration:118,easing:'ease-in'});
    a.onfinish=end;
  }
  async function materializeItem(item){
    if(!item)throw new Error('曲库条目不存在');
    if(item.protectedFile)throw new Error('Apple Music 受保护下载无法由本地解码器读取');
    const id=item.id;
    const r=await fetch('https://helios.invalid/library/audio/'+encodeURIComponent(id),{cache:'no-store'});
    if(!r.ok)throw new Error('读取失败 HTTP '+r.status);
    const blob=await r.blob();if(!blob.size)throw new Error('音频为空');
    let name=item.name||((item.title||'audio')+'.'+(item.ext||'mp3'));
    const file=new File([blob],name,{type:blob.type||'application/octet-stream',lastModified:item.modified||Date.now()});
    file._libraryId=id;
    file._aurMeta={title:it_text(item.title)||name.replace(/\.[^.]+$/,''),artist:it_text(item.artist),album:it_text(item.album),genre:it_text(item.genre),year:item.year||0,track:item.track||0,disc:item.disc||0,durationMs:item.durationMs||0,format:it_text(item.format)||String(item.ext||'').toUpperCase(),sampleRate:item.sampleRate||0,bits:item.bits||0,channels:item.channels||0,artVersion:item.artVersion,hasCover:!!item.hasCover,size:item.size||blob.size,folder:it_text(item.folder)};
    return {file,extra:await readSidecar(item),item};
  }
  async function readSidecar(item){
    const id=item.id,name=item.name;
    const extra=[];
    if(item.sidecar){
      try{
        const lr=await fetch('https://helios.invalid/library/lyrics/'+encodeURIComponent(id),{cache:'no-store'});
        if(lr.ok){const bytes=new Uint8Array(await lr.arrayBuffer());const text=decodeCaption(bytes);const subName=item.sidecarName||(name.replace(/\.[^.]+$/,'')+'.lrc');extra.push(new File([text],subName,{type:'text/plain',lastModified:item.modified||Date.now()}));}
      }catch(e){}
    }
    return extra;
  }
  function it_text(v){return String(v==null?'':v)}
  async function openItem(id){
    if(state.opening)return;
    if(state.busy)await ensureReady();if(state.opening||!state.open)return;
    let item=getItem(id);
    if(!item&&host){await ensureReady();item=getItem(id)}
    if(!item)return;
    if(item.protectedFile){setStatus('已识别「'+(item.title||item.name)+'」'+(item.artist?' — '+item.artist+'':'')+'。'+item.note+'。',true);return}
    const existing=queue.findIndex(f=>f&&f._libraryId===id);
    if(existing>=0){state.currentId=id;closeLibrary();playFile(existing);return}
    if(queue.length>=10000){setStatus('播放队列已满，请先移除部分曲目。',true);return}
    const ticket=++requestId;state.opening=id;renderList();setStatus('正在读取「'+(item.title||item.name)+'」的音频与歌词…');
    try{
      const {file,extra}=await materializeItem(item);
      if(ticket!==requestId)return;
      state.currentId=id;
      file._aurSidecar=!!extra.length;
      if(extra.length)await attachCaptions(extra,[file]);
      if(ticket!==requestId)return;
      file._origin=lazyTrack(item);queue.push(file);aurQueueAdded(queue.length-1,1);await playFile(queue.length-1);
      if(queue[current]!==file||mode!=='file')return;
      closeLibrary();
      setTimeout(()=>toast('正在播放「'+(item.title||item.name)+'」 · '+(extra.length?'已匹配外置歌词':'自动检测内嵌歌词')),180);
      setTimeout(()=>{if(state.open)renderList()},500);
    }catch(err){setStatus('无法读取「'+(item.title||item.name)+'」：'+(err&&err.message?err.message:err)+'。请确认文件仍在磁盘上，且不是受 DRM 保护的下载。',true);}
    finally{state.opening='';if(state.open)renderList()}
  }
  async function ensureReady(){
    if(state.scanned&&!state.busy)return state.items;
    return new Promise(resolve=>{readyWaiters.push(()=>resolve(state.items));requestScan()});
  }
  async function loadItem(id){
    let item=getItem(id);
    if(!item){await ensureReady();item=getItem(id)}
    if(!item)throw new Error('曲库中未找到该音频，可能已移动或被移除');
    return materializeItem(item);
  }
  function bind(){
    if(trigger)trigger.onclick=()=>state.open?closeLibrary():openLibrary();
    el('libClose').onclick=closeLibrary;veil.onclick=closeLibrary;
    el('libRescan').onclick=requestScan;
    el('libAddFolder').onclick=()=>{if(!host){setStatus('浏览器预览无法打开系统文件夹选择器。',true);return}setBusy(true);setStatus('请选择已下载音乐所在的文件夹…');host.postMessage('library:addFolder')};
    el('libPick').onclick=()=>{closeLibrary();pick()};
    const commitSearch=()=>{state.query=search.value;box.scrollTop=0;filterResults()};
    search.addEventListener('compositionstart',()=>{composing=true});
    search.addEventListener('compositionend',()=>{composing=false;commitSearch()});
    search.addEventListener('input',e=>{if(!composing&&!e.isComposing)commitSearch()});
    el('libLiked').onclick=()=>{
      state.likedOnly=!state.likedOnly;el('libLiked').setAttribute('aria-pressed',String(state.likedOnly));
      box.scrollTop=0;filterResults(true);search.focus({preventScroll:true});
    };
    search.onkeydown=e=>{
      if(composing||e.isComposing||!filtered.length)return;
      const dir=e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0;
      if(dir){
        e.preventDefault();cursor=Math.min(filtered.length-1,Math.max(0,cursor+dir));
        const h=parseFloat(getComputedStyle(box).getPropertyValue('--itemH'));
        if(cursor*h<box.scrollTop)box.scrollTop=cursor*h;
        if((cursor+1)*h>box.scrollTop+box.clientHeight)box.scrollTop=(cursor+1)*h-box.clientHeight;
        drawWindow();box.querySelectorAll('.libItem').forEach((row,i)=>row.classList.toggle('cursor',i+startRow===cursor));
      }else if(e.key==='Enter'||e.ctrlKey&&e.code==='KeyD'){
        e.preventDefault();const it=filtered[Math.max(0,cursor)];if(!e.repeat){if(e.key==='Enter')batch?selectAt(Math.max(0,cursor),e.shiftKey):openItem(it.id);else favoriteItem(it)}
      }
    };
    window.addEventListener('keydown',e=>{
      if(e.isComposing||!e.ctrlKey||e.altKey||!['KeyK','KeyF'].includes(e.code)||e.repeat||$('sleeve')?.open)return;
      e.preventDefault();if(!state.open)openLibrary();else closeMenu(true);
      search.focus({preventScroll:true});search.select();
    },true);
    const repaint=()=>{if(!scrollFrame)scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;drawWindow()})};
    box.addEventListener('scroll',repaint,{passive:true});
    new ResizeObserver(repaint).observe(box);
    if(host)host.addEventListener('message',e=>{const m=e.data;if(m&&m.type==='library'){applyResult(m)}});
  }
  bind();
  window.HeliosLibrary={state,place,restorePlace,refreshPlaying:renderList,cacheItem,readSidecar,cancelSelection,ensureReady,loadItem,openItem,openLibrary,closeLibrary,getItem,syncLikes,matchFile};
})();
