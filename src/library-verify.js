const lqa=s=>window.chrome.webview.postMessage('log:'+s);
window.onerror=(message,url,line,col,err)=>lqa('ERROR '+message+' '+line+':'+col+' '+(err&&err.stack));
window.onunhandledrejection=e=>lqa('REJECT '+(e.reason&&e.reason.stack||e.reason));
const closeNow=()=>{try{window.chrome.webview.postMessage('close');}catch(e){}};
const closeGuard=setTimeout(closeNow,36000);
setTimeout(async()=>{
  const wait=t=>new Promise(r=>setTimeout(r,t));
  const waitFor=async(fn,ms=8000)=>{const end=performance.now()+ms;while(performance.now()<end){try{if(fn())return true}catch(e){}await wait(100)}return false};
  const $id=id=>document.getElementById(id);
  const shot=async name=>{await wait(350);const t=$id('toast');if(t)t.classList.remove('show');lqa('shot '+name+' vp='+innerWidth+'x'+innerHeight+' mode='+mode);window.chrome.webview.postMessage('shot:'+name);await wait(520)};
  try{
    lqa('loaded library QA');
    await wait(2800);
    window.chrome.webview.addEventListener('message',e=>{if(e.data&&e.data.type==='closing')setTimeout(()=>{try{window.chrome.webview.postMessage('closed')}catch(_){}} ,450)});
    if(typeof change==='function')change('dark',false);
    window.chrome.webview.postMessage('dpr:1');window.chrome.webview.postMessage('size:1440x900');
    await wait(700);
    const trigger=$id('downloads');
    lqa((trigger?'PASS':'FAIL')+' library footer trigger '+(trigger?trigger.title:'missing'));
    if(!trigger){clearTimeout(closeGuard);closeNow();return}
    trigger.click();
    const ready=await waitFor(()=>!$id('libraryPanel').hidden&&(!$id('libStatus').textContent.includes('正在扫描'))&&($id('libList').querySelectorAll('.libItem').length>0||$id('libStatus').textContent.includes('未发现')),9000);
    const rows=()=>[...$id('libList').querySelectorAll('.libItem')];
    const info=()=>rows().map(r=>({id:r.dataset.id,kind:r.dataset.kind,title:r.querySelector('.libTitle').textContent,sub:r.querySelector('.libSub').textContent,badges:[...r.querySelectorAll('.libBadge')].map(b=>b.textContent)}));
    const items=info();
    lqa('library scanned '+ready+' count='+items.length+' status='+$id('libStatus').textContent);
    lqa('library items '+JSON.stringify(items));
    lqa((ready&&items.length>0?'PASS':'FAIL')+' library scan recognised '+items.length+' items');
    const protectedRows=rows().filter(r=>r.dataset.kind==='protected'),playableRows=rows().filter(r=>r.dataset.kind!=='protected');
    await shot('library');
    if(protectedRows.length){
      const r=protectedRows[0];const kind=r.dataset.kind;r.click();await wait(160);
      const status=$id('libStatus').textContent;
      const ok=kind==='protected'&&status.includes('已识别')&&status.includes('DRM')&&r.querySelector('.libPlay').disabled;
      lqa((ok?'PASS':'FAIL')+' protected Apple Music entry recognised '+r.querySelector('.libTitle').textContent+' :: '+status.slice(0,180));
    }
    if(playableRows.length){
      const side=playableRows.find(r=>r.dataset.kind==='lyrics');
      if(side){
        // quick filter check
        const q=$id('libSearch');const full=rows().length;q.value='夜航';q.dispatchEvent(new Event('input',{bubbles:true}));await wait(80);
        const filtered=rows();const filterOk=filtered.length===1&&filtered[0].querySelector('.libTitle').textContent.includes('夜航');
        q.value='';q.dispatchEvent(new Event('input',{bubbles:true}));await wait(80);
        lqa((filterOk?'PASS':'FAIL')+' library search filter '+filtered.length+' of '+full);
        // play the sidecar item
        side.querySelector('.libPlay').click();
        const loaded=await waitFor(()=>$id('libraryPanel').hidden===true&&mode==='file'&&queue.length>=1&&audio.readyState>=1,9000);
        await waitFor(()=>audio.currentTime>0.2,3500);
        await wait(350);
        const lines=subCurrent?lyricLines(subCurrent):[];
        const ok=loaded&&mode==='file'&&current>=0&&audio.duration>1&&audio.currentTime>0&&subCurrent&&/\.lrc$/i.test(subCurrent.name||'')&&lines.length>=3;
        lqa((ok?'PASS':'FAIL')+' playable download with sidecar lyrics '+JSON.stringify({loaded,queue:queue.length,current,duration:audio.duration,time:audio.currentTime,paused:audio.paused,lyricName:subCurrent&&subCurrent.name,lines:lines.length,first:lines[0]&&lines[0].text,track:$id('track').textContent}));
        if(ok){try{
          audio.currentTime=2.75;audio.pause();await wait(720);
          const base=parseFloat(getComputedStyle($id('lyrics')).fontSize);
          const biLines=[...document.querySelectorAll('.lyricLine')].filter(l=>l.lastChild&&l.lastChild.textContent.trim());
          const ratios=biLines.map(l=>({active:l.classList.contains('is-active'),main:+(parseFloat(getComputedStyle(l.firstChild).fontSize)/base).toFixed(3),trans:+(parseFloat(getComputedStyle(l.lastChild).fontSize)/base).toFixed(3),opacity:+getComputedStyle(l.lastChild).opacity,text:l.firstChild.textContent.slice(0,12)}));
          const boxes=[...document.querySelectorAll('.lyricLine')].filter(l=>parseFloat(getComputedStyle(l).opacity)>.04).map(l=>l.getBoundingClientRect()).sort((a,b)=>a.top-b.top);
          const collisions=boxes.filter((b,i)=>i>0&&b.top<boxes[i-1].bottom-1).length;
          const activeBi=ratios.find(r=>r.active);
          const biOk=biLines.length>=2&&ratios.every(r=>r.trans>=.46&&r.trans<=.50)&&collisions===0&&!!activeBi&&activeBi.opacity>=.88;
          lqa((biOk?'PASS':'FAIL')+' bilingual layout '+JSON.stringify({base:+base.toFixed(1),ratios,collisions}));
          await shot('library-bilingual');audio.play().catch(()=>{});await wait(100);
        }catch(e){lqa('ERROR bilingual layout '+e)}}
      }else lqa('SKIP no sidecar item in fixture');
      // open library again and play embedded item
      await wait(250);trigger.click();
      await waitFor(()=>!$id('libraryPanel').hidden&&(!$id('libStatus').textContent.includes('正在扫描'))&&rows().length>0,9000);
      const emb=rows().find(r=>r.dataset.kind==='audio'&&r.querySelector('.libTitle').textContent.includes('夜航'));
      if(emb){
        const before=queue.length;emb.querySelector('.libPlay').click();
        const loaded=await waitFor(()=>queue.length>before&&mode==='file'&&audio.readyState>=1,9000);
        await waitFor(()=>audio.currentTime>0.3,3500);
        let source='';for(let i=0;i<35;i++){await wait(100);source=subCurrent&&(subCurrent.source||'');if(source.includes('内嵌'))break}
        await wait(200);
        const lines=subCurrent?lyricLines(subCurrent):[];
        const ok=loaded&&queue.length>before&&audio.duration>1&&audio.currentTime>0&&subCurrent&&String(subCurrent.source||'').includes('内嵌')&&lines.length>=3;
        lqa((ok?'PASS':'FAIL')+' playable download with embedded lyrics '+JSON.stringify({loaded,queue:queue.length,current,duration:audio.duration,time:audio.currentTime,paused:audio.paused,source:subCurrent&&subCurrent.source,format:subCurrent&&subCurrent.format,lines:lines.length,first:lines[0]&&lines[0].text}));
        await shot('library-playing');
      }else lqa('SKIP no embedded-only fixture item found');
      // Escape closes library if reopened
      trigger.click();await waitFor(()=>!$id('libraryPanel').hidden,1500);
      window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await wait(150);
      lqa(($id('libraryPanel').hidden?'PASS':'FAIL')+' library closes with Escape');
    }
    lqa('library QA completed');
  }catch(err){lqa('ERROR library QA '+(err&&err.stack||err));}
  clearTimeout(closeGuard);closeNow();
},1200);
