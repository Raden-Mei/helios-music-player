// build.ps1 injects this file only with the isolated QA profile.
localStorage.removeItem('helios.release.playlists.v1');localStorage.removeItem('helios.release.playlists.v2');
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
  const sampleCanvas=(id,grid=28)=>{
    const cv=$(id),g=cv.getContext('2d');if(!cv.width||!cv.height)return {maxDiff:999,mean:0,n:0};
    let max=0,sum=0,n=0;const dx=Math.max(1,Math.floor(cv.width/grid)),dy=Math.max(1,Math.floor(cv.height/grid));
    for(let y=Math.floor(dy/2);y<cv.height;y+=dy)for(let x=Math.floor(dx/2);x<cv.width;x+=dx){const d=g.getImageData(x,y,1,1).data;const r=d[0],gg=d[1],b=d[2];max=Math.max(max,Math.abs(r-gg),Math.abs(gg-b),Math.abs(r-b));sum+=(r+gg+b)/3;n++}
    return {maxDiff:max,mean:sum/Math.max(1,n),n};
  };
  try{
    qa('release QA start');await wait(2600);
    window.chrome.webview.postMessage('dpr:1');window.chrome.webview.postMessage('size:1440x900');await wait(700);
    // ── the untouched 5.0 monitor home is the default landing page ──────────
    resetState('monitor');demo(false);await wait(1800);
    check(DEFAULT.view==='monitor'&&view==='monitor'&&document.body.dataset.view==='monitor','5.0 监测首页 is the default view');
    check(all('#views button').length===3&&$('views').style.getPropertyValue('--i')==='0'&&document.querySelector('[data-go="monitor"]').classList.contains('active'),'监测 tab active in three-view navigation');
    const homeArts=[...document.querySelectorAll('#dashboard article:not([hidden])')];
    const homeSlots=homeArts.map(a=>a.dataset.slot);
    check(homeArts.length===6&&['A01','A02','A03','B01','B02','B03'].every(s=>homeSlots.includes(s)),'5.0 home shows all six tilted monitor cards '+homeSlots.join(' '));
    const homeLyrics=$('lyrics').getBoundingClientRect(),leftCard=homeArts.find(a=>a.dataset.slot==='A01').getBoundingClientRect(),rightCard=homeArts.find(a=>a.dataset.slot==='B01').getBoundingClientRect();
    check(getComputedStyle($('dashboard')).visibility==='visible'&&homeLyrics.width<=innerWidth*.5&&homeLyrics.width>=innerWidth*.42,'5.0 home keeps 46vw central lyric lane');
    check(leftCard.right<homeLyrics.right&&rightCard.left>homeLyrics.left&&leftCard.left<homeLyrics.left&&rightCard.right>homeLyrics.right,'5.0 home lays monitor cards on both sides of lyrics');
    check(all('.lyricLine').length>=9,'5.0 home lyric waterfall renders on landing page');
    check(getComputedStyle($('fieldLayer')).display==='none'&&getComputedStyle(document.querySelector('.deckPager')).display==='none','home remains free of new-view chrome');
    await capture('00-home-day');
    $('theme').click();
    const themeVT=!!window.__themeVT;
    check(themeVT,'theme button starts a page-level View Transition reveal');
    await wait(1050);
    check(prefs.dark&&document.body.classList.contains('night')&&!document.documentElement.classList.contains('theme-vt'),'theme transition settles cleanly into 石墨 '+JSON.stringify({themeVT,cls:document.documentElement.className}));
    check(!$('lyrics').style.viewTransitionName&&!document.documentElement.classList.contains('theme-vt'),'theme reveal releases layer ownership');
    await capture('00-home-night');
    const homeBg=sampleCanvas('stage',36);check(homeBg.maxDiff<=4,'5.0 home night tensor grid stays neutral '+JSON.stringify(homeBg));
    change('dark',false);await wait(850);
    check(getComputedStyle($('fieldLayer')).display==='none'&&!prefs.overlay,'overlay is off on the pristine 5.0 home');
    check(all('[data-go]').length===3&&!!$('overlayToggle')&&$('overlayToggle').offsetParent!==null,'overlay toggle lives inside the monitor page toolbar, not as a page tab');
    $('overlayToggle').click();await wait(900);
    check(prefs.overlay&&document.body.classList.contains('overlay-on')&&$('overlayToggle').classList.contains('active'),'overlay toggle turns sound image on in place');
    check(view==='monitor'&&all('#dashboard article:not([hidden])').length===6,'overlay keeps all six home cards and lyric waterfall in place');
    check(getComputedStyle($('fieldLayer')).display!=='none'&&parseFloat(getComputedStyle($('fieldLayer')).opacity)>.9,'overlay layer fades in behind the lyric lane');
    check(Number(getComputedStyle($('fieldLayer')).zIndex)<Number(getComputedStyle($('lyrics')).zIndex)&&Number(getComputedStyle($('lyrics')).zIndex)<Number(getComputedStyle($('dashboard')).zIndex),'overlay stacks behind lyrics and cards');
    let fs=fieldSnapshot();
    check(fs.objects>=6&&fs.nodes>=4&&fs.draws>0,'live sound-image tracker produces regions '+JSON.stringify({objects:fs.objects,nodes:fs.nodes,draws:fs.draws,w:fs.w,h:fs.h}));
    check(fs.w<=innerWidth*.8&&fs.h>600,'overlay sound-field canvas stays inside stage '+fs.w+'x'+fs.h);
    const d0=fs.draws;await wait(260);check(fieldSnapshot().draws>d0,'sound-image keeps animating while demo plays');
    const mock=(balance,dB,corr,width,bed)=>({dB,attack:0,width:width==null?.25:width,span:.45,height:10.2,low:0,high:0,balance,bed:!!bed,corr,phaseState:'normal',root:440});
    const sh0=fieldShape(mock(.035,-18,.8)),shNeg=fieldShape(mock(-.62,-18,.8)),shPos=fieldShape(mock(.62,-18,.8));
    check(Math.abs(sh0.x)<1e-9&&Math.abs(fieldShape(mock(.05,-18,.8)).x)<1e-9&&shNeg.x<-.3&&shPos.x>.3,'sound image centre dead-band fix '+[sh0.x,shNeg.x.toFixed(2),shPos.x.toFixed(2)].join(' / '));
    check(fieldShape(mock(.2,-12,.85)).opacity>fieldShape(mock(.2,-56,.85)).opacity,'region opacity follows level');
    check(fieldShape(mock(.2,-20,.95)).opacity>fieldShape(mock(.2,-20,.2,.55)).opacity,'region opacity follows coherence');
    await capture('01-overlay-day');
    // dark: strictly neutral background and monochrome live field
    change('dark',true);await wait(1000);await capture('02-overlay-night');
    let darkBg=sampleCanvas('stage',42),darkField=sampleCanvas('imagingC',30);
    check(darkBg.maxDiff<=4&&darkBg.mean<75,'night background is pure neutral black/gray '+JSON.stringify(darkBg));
    fs=fieldSnapshot();check(fs.nodes>0&&darkField.maxDiff<=2,'night sound image is monochrome gray/white '+JSON.stringify({maxDiff:darkField.maxDiff,nodes:fs.nodes}));
    key('KeyV');await wait(560);
    check(!prefs.overlay&&!document.body.classList.contains('overlay-on')&&getComputedStyle($('fieldLayer')).display==='none'&&all('#dashboard article:not([hidden])').length===6,'V retracts overlay without disturbing the 5.0 home');
    key('KeyV');await wait(760);check(prefs.overlay&&document.body.classList.contains('overlay-on'),'V brings the overlay back in place');
    // layout transitions and split workbench
    document.querySelector('[data-go="stage"]').click();
    check($('sceneSweep').getAnimations().length>0&&pageMotion?.tracks.length>0&&!document.getAnimations().some(a=>a.effect?.pseudoElement?.includes('view-transition')),'monitor → stage uses live motion without glass snapshots');
    await wait(950);
    let act=document.querySelector('#dashboard article:not([hidden])');
    check(view==='stage'&&act&&all('#dashboard article:not([hidden])').length===1,'split: one switchable monitor card');
    let mR=act.getBoundingClientRect(),fR=$('fieldLayer').getBoundingClientRect(),lR=$('lyrics').getBoundingClientRect(),footR=document.querySelector('footer').getBoundingClientRect(),headR=document.querySelector('header').getBoundingClientRect();
    check(mR.top>=headR.bottom&&fR.bottom<=footR.top-2&&lR.bottom<=footR.top-2,'split cards stay inside header/footer safe area');
    check(Math.abs(fR.left-mR.left)<1.5&&fR.top>=mR.bottom+8&&Math.abs(fR.width-mR.width)<1.5,'sound image is the same-width lower-left sibling card');
    check(lR.left>=fR.right+20&&Math.abs(lR.top-mR.top)<2&&lR.width>mR.width,'caption lane is right column, aligned to monitor card top');
    check(mR.height>=280&&fR.height>=180,'cards share vertical rhythm '+Math.round(mR.height)+' / '+Math.round(fR.height));
    check($('fieldLayer').classList.contains('over')===false,'field starts in rest state');
    $('fieldLayer').dispatchEvent(new PointerEvent('pointerenter',{bubbles:true}));await wait(100);
    check($('fieldLayer').classList.contains('over'),'field card hover-lifts like monitor card');
    $('fieldLayer').dispatchEvent(new PointerEvent('pointerleave',{bubbles:true}));await wait(80);
    // pager inside the monitor card
    const pagerInfo=document.querySelector('#dashboard article:not([hidden]) .pagerIdx');
    check(!!pagerInfo&&pagerInfo.textContent==='01 / 06','monitor card carries its own 01 / 06 pager');
    const oldDeck=prefs.deck;
    document.querySelector('#dashboard article:not([hidden]) .pagerPick').click();await wait(260);
    check(!$('dialog').hidden&&menu.querySelectorAll('.opt').length===6,'pager opens six-window chooser');await wait(10);
    menu.querySelectorAll('.opt')[3].click();
    const newAct=document.querySelector('#dashboard article:not([hidden])');
    check(newAct&&newAct.id===prefs.layout[3]&&newAct.getAnimations().length>0,'window switch morphs new card in '+prefs.deck);
    await wait(480);check(prefs.deck!==oldDeck&&all('#dashboard article:not([hidden])').length===1,'only selected monitoring window remains');
    document.querySelector('#dashboard article:not([hidden]) .pagerPick').click();await wait(220);menu.querySelectorAll('.opt')[0].click();await wait(420);
    check(prefs.deck==='spectrum','pager restores spectrum window');
    const beforeKey=prefs.deck;key('PageDown');await wait(480);check(prefs.deck!==beforeKey,'PageDown advances monitoring window');
    // monitor focus/zoom and return
    document.querySelector('#dashboard article:not([hidden]) .expand').click();await wait(520);
    check(!!selectedPanel&&document.body.classList.contains('expanded')&&selectedPanel.id===prefs.deck,'monitor card expands');
    check(selectedPanel.getBoundingClientRect().width>innerWidth*.6,'expanded monitor becomes wide reading surface');
    key('Escape');await wait(480);check(!selectedPanel&&!document.body.classList.contains('expanded'),'Escape returns monitor to split card');
    // field focus/zoom + Escape
    $('fieldExpand').click();await wait(560);
    check(document.body.classList.contains('field-expanded')&&$('fieldLayer').getBoundingClientRect().width>innerWidth*.6,'sound-image card expands with same zoom grammar');
    await capture('06-field-focus-night');key('Escape');await wait(520);
    check(!document.body.classList.contains('field-expanded')&&Math.abs($('fieldLayer').getBoundingClientRect().left-mR.left)<2,'Escape restores sound-image card');
    // field look modes
    change('look',1);await wait(450);check(prefs.look===1&&/等高线/.test($('fieldLook').textContent),'field card switches to contour look');
    change('look',2);await wait(450);check(prefs.look===2&&/粒子/.test($('fieldLook').textContent),'field card switches to particle look');
    change('look',0);await wait(450);
    // in-card hover + pin readout
    const snap=fieldSnapshot();const target=snap.list.find(x=>!x.bed)||snap.list[0];
    const cv=$('imagingC');$('fieldLayer').style.transform='none';await wait(80);const rC=cv.getBoundingClientRect();
    if(target){
      const cx=rC.left+target.x,cy=rC.top+target.y;
      cv.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:cx,clientY:cy,pointerId:1}));await wait(70);
      cv.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:cx,clientY:cy}));await wait(280);
      check(!$('fieldPin').hidden&&fieldView.pinned===target.id&&$('fieldPin').innerText.includes('显示区段')&&$('fieldPin').innerText.includes('去相关 w'),'region pin exposes analysis readout');
      const pinId=fieldView.pinned,pn=fieldSnapshot().list.find(x=>x.id===pinId),r2=cv.getBoundingClientRect();
      if(pn)cv.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r2.left+pn.x,clientY:r2.top+pn.y}));else cv.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r2.left+4,clientY:r2.top+4}));
      await wait(280);
      check(fieldView.pinned===-1&&!$('fieldLayer').classList.contains('locked'),'second click releases region');
    }else check(false,'region pin exposes analysis readout','no visible node');
    $('fieldLayer').style.transform='';await wait(100);
    cv.dispatchEvent(new PointerEvent('pointerleave',{bubbles:true}));fieldView.hover=-1;fieldView.pinned=-1;fieldPinText();await wait(420);
    darkBg=sampleCanvas('stage',42);darkField=sampleCanvas('imagingC',26);
    check(darkBg.maxDiff<=4&&darkField.maxDiff<=2,'night split workbench is entirely neutral B/W '+JSON.stringify({bg:darkBg.maxDiff,field:darkField.maxDiff}));
    // keyboard shortcuts cycle layouts, plus pure lyric view
    document.querySelector('[data-go="lyrics"]').click();await wait(760);
    check(view==='lyrics'&&folded&&getComputedStyle($('fieldLayer')).display==='none'&&$('lyrics').offsetWidth>innerWidth*.7,'pure lyric theatre hides all analysis chrome');
    check($('dashboard').inert&&document.querySelector('[data-go="lyrics"]').classList.contains('active'),'pure lyric view preserves nav active state');
    await capture('05-lyrics-night');
    key('Digit3');await wait(820);check(view==='stage'&&!folded,'key 3 selects split workbench');
    key('Digit1');await wait(820);check(view==='monitor'&&!folded,'key 1 returns to 5.0 monitor home');
    key('Digit2');await wait(820);check(view==='lyrics','key 2 selects pure lyric theatre');
    key('KeyH');await wait(820);check(view==='monitor','H toggles back to 5.0 monitor home');
    resetState('monitor');demo(false);await wait(900);
    change('dark',false);await wait(850);
    // theme and settings controls
    check(prefs.bg===2&&prefs.subMode===0&&prefs.rate===1,'release defaults loaded');
    // ── subtitle parsers & embedded lyric formats ─────────────────────────
    const sv=parseCaptions('WEBVTT\n\n00:01.000 --> 00:03.510\nSubtitle\n\n00:03.600 --> 00:05.600\nCaption'),ss=parseCaptions('1\n00:00:01,002 --> 00:00:03,112\nTest');
    check(sv.length===2&&sv[1].end===5.6&&ss[0].start===1.002,'VTT & SRT timestamps');
    const bi=prepareLyrics(parseCaptions('[00:01.00]主线一句\n[00:01.00]Translation line\n[00:04.00]下一句'));
    check(bi.length===2&&bi[0].text.includes('\n'),'bilingual LRC merge');
    const cat=(...parts)=>{let n=0;for(const p of parts)n+=p.length;const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out};
    const etxt=s=>new TextEncoder().encode(s),be32=n=>new Uint8Array([(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255]),le32=n=>new Uint8Array([n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255]),ssf=n=>new Uint8Array([(n>>>21)&127,(n>>>14)&127,(n>>>7)&127,n&127]);
    const id3Frame=(ver,id,payload)=>ver===4?cat(etxt(id),ssf(payload.length),new Uint8Array([0,0]),payload):cat(etxt(id),be32(payload.length),new Uint8Array([0,0]),payload);
    const id3Tag=(ver,frames)=>{const body=cat(...frames);return cat(etxt('ID3'),new Uint8Array([ver,0,0]),ver===4?ssf(body.length):be32(body.length),body)};
    const usltPayload=cat(new Uint8Array([3]),etxt('eng'),new Uint8Array([0]),etxt('[00:00.50]内嵌第一行\n[00:02.50]内嵌第二行'));
    const tagUslt=id3Tag(4,[id3Frame(4,'USLT',usltPayload)]),hitUslt=await embeddedLyrics(new Blob([tagUslt],{type:'audio/mpeg'}));
    check(hitUslt?.format==='ID3 USLT'&&hitUslt.entries.length===2&&Math.abs(hitUslt.entries[0].start-.5)<.01&&hitUslt.entries[0].text==='内嵌第一行','embedded ID3v2.4 USLT');
    const syltPayload=cat(new Uint8Array([3]),etxt('eng'),new Uint8Array([2,1,0]),etxt('Hello embedded\0'),be32(1200),etxt('Second synced line\0'),be32(4500));
    const hitSylt=await embeddedLyrics(new Blob([id3Tag(4,[id3Frame(4,'SYLT',syltPayload)])],{type:'audio/mpeg'}));
    check(hitSylt?.format==='ID3 SYLT'&&hitSylt.entries.length===2&&hitSylt.entries[1].start===4.5,'embedded ID3 SYLT');
    const blobTxxx=new Blob([id3Tag(4,[id3Frame(4,'TXXX',cat(new Uint8Array([3]),etxt('LYRICS\0'),etxt('没有时间的第一行\n没有时间的第二行')))])],{type:'audio/mpeg'}),hitTxxx=await embeddedLyrics(blobTxxx);
    check(hitTxxx?.format==='ID3 TXXX'&&hitTxxx.plain?.length===2,'embedded ID3 TXXX unsynced');
    const vorbisPayload=comments=>{const vendor=etxt('Helios QA'),parts=[le32(vendor.length),vendor,le32(comments.length)];for(const c of comments){const b=etxt(c);parts.push(le32(b.length),b)}return cat(...parts)};
    const vcData=vorbisPayload(['LYRICS=[00:00.25]FLAC 第一行\n[00:01.75]FLAC 第二行']);
    const hitFlac=await embeddedLyrics(new Blob([cat(etxt('fLaC'),new Uint8Array([0x84,(vcData.length>>16)&255,(vcData.length>>8)&255,vcData.length&255]),vcData)],{type:'audio/flac'}));
    check(hitFlac?.format==='FLAC VORBIS_COMMENT'&&hitFlac.entries.length===2,'embedded FLAC Vorbis lyrics');
    const oggPage=(packet,seq,flag=0)=>{const segs=[];let left=packet.length;while(left>=255){segs.push(255);left-=255}segs.push(left);const h=new Uint8Array(27+segs.length);h.set(etxt('OggS'),0);h[5]=flag;h[14]=1;h[18]=seq&255;h[26]=segs.length;h.set(segs,27);return cat(h,packet)};
    const opusHead=new Uint8Array(19);opusHead.set(etxt('OpusHead'),0);opusHead[8]=1;opusHead[9]=2;opusHead[18]=0;
    const hitOgg=await embeddedLyrics(new Blob([cat(oggPage(opusHead,0,2),oggPage(cat(etxt('OpusTags'),vorbisPayload(['LYRICS=[00:00.40]Ogg 第一行\n[00:02.10]Ogg 第二行'])),1,0))],{type:'audio/ogg'}));
    check(hitOgg?.format==='OGG OPUS'&&hitOgg.entries.length===2,'embedded Ogg Opus lyrics');
    const mbox=(type,payload)=>cat(be32(8+payload.length),typeof type==='string'?etxt(type):type,payload);
    const lyricAtom=mbox(new Uint8Array([0xA9,0x6C,0x79,0x72]),mbox('data',cat(be32(1),be32(0),etxt('[00:00.60]MP4 第一行\n[00:02.20]MP4 第二行'))));
    const hitMp4=await embeddedLyrics(new Blob([cat(mbox('ftyp',etxt('M4A ')),mbox('moov',mbox('udta',mbox('meta',cat(new Uint8Array(4),mbox('ilst',lyricAtom))))))],{type:'audio/mp4'}));
    check(hitMp4?.format==='MP4 ©lyr'&&hitMp4.entries.length===2,'embedded MP4 ©lyr lyrics');
    const wavChunk=cat(etxt('id3 '),le32(tagUslt.length),tagUslt,tagUslt.length%2?new Uint8Array(1):new Uint8Array(0));
    const hitWav=await embeddedLyrics(new Blob([cat(etxt('RIFF'),le32(4+wavChunk.length+8),etxt('WAVE'),wavChunk,cat(etxt('data'),le32(0)))],{type:'audio/wav'}));
    check(hitWav?.format==='WAV · ID3 USLT'&&hitWav.entries.length===2,'embedded WAV ID3 lyrics');
    // ── real local playback, synced captions, modes, motion ───────────────
    muted=true;
    const lyric=new File(['[00:00.00]一束光落在窗台\n[00:00.00]A sliver of daylight on the sill\n[00:02.50]我们把没有说完的话留给下一次日出\n[00:04.30]今夜的海面渐渐安静下来\n[00:06.00]我们沿着光走'],'Calibration.lrc');
    addFiles([tone('Calibration',1000),tone('Second',440),lyric]);await wait(980);
    check(!audio.paused&&Math.abs(engine.fft.main-1000)<2.5&&flow.index===0,'local file PCM, FFT main 1 kHz, synced captions');
    audio.pause();await wait(220);lyricPool.get(1)?.click();await wait(760);
    check(Math.abs(audio.currentTime-2.50)<.15&&flow.index===1,'click lyric seeks real audio to cue');
    audio.currentTime=.12;await wait(700);
    const lyricBoxes=[...lyricPool.values()].map(e=>e.getBoundingClientRect()).sort((a,b)=>a.y-b.y);
    check(lyricBoxes.every((b,i)=>i===0||b.top>=lyricBoxes[i-1].bottom-1),'multiline and bilingual lyrics never collide');
    const baseSize=parseFloat(getComputedStyle($('lyrics')).fontSize),biLines=[...document.querySelectorAll('.lyricLine')].filter(l=>l.lastChild&&l.lastChild.textContent.trim());
    const ratios=biLines.map(l=>({active:l.classList.contains('is-active'),main:+(parseFloat(getComputedStyle(l.firstChild).fontSize)/baseSize).toFixed(3),trans:+(parseFloat(getComputedStyle(l.lastChild).fontSize)/baseSize).toFixed(3)}));
    check(biLines.length>=1&&ratios.every(r=>r.trans>=.46&&r.trans<=.50)&&ratios.some(r=>r.trans===.48),'bilingual layout keeps translation at fixed 0.48× '+JSON.stringify({base:+baseSize.toFixed(1),ratios}));
    change('subMode',1);await wait(520);
    check(all('.lyricLine').every(l=>l.lastChild.textContent===''),'subtitle mode: original only');
    change('subMode',2);await wait(560);
    check(all('.lyricLine').every(l=>l.lastChild.textContent==='')&&[...document.querySelectorAll('.lyricLine')].some(l=>l.firstChild.textContent.includes('sliver')),'subtitle mode: translation only');
    change('subMode',0);await wait(560);
    check([...document.querySelectorAll('.lyricLine')].some(l=>l.lastChild.textContent.includes('sliver')),'subtitle mode: bilingual restored');
    showView('stage',{instant:true});await wait(500);
    $('shuffle').click();await wait(120);check(prefs.shuffle===true&&$('shuffle').classList.contains('active'),'shuffle toggles in transport');
    const curBeforeShuffle=current;advanceTrack(false);await wait(520);check(current!==curBeforeShuffle,'shuffle picks a different queued track');
    $('shuffle').click();prefs.shuffle=false;save();
    playFile(0);await wait(780);$('next').click();await wait(850);
    check(current===1&&Math.abs(engine.fft.main-440)<2.5,'next track starts local 440 Hz track');
    $('repeat').click();await wait(120);check(repeat===1&&$('repeat').getAttribute('title').includes('列表循环'),'repeat mode cycles');
    repeat=0;updatePlayer();
    change('rate',1.25);check(Math.abs(audio.playbackRate-1.25)<.001,'playback speed 1.25× applies');change('rate',1);
    $('freeze').click();const frozenH=engine.total;await wait(280);check(engine.total===frozenH&&frozen,'freeze pauses analysis only');$('freeze').click();
    // ── library fixture → add to playlist → curated playlists ─────────────
    const libItems=await HeliosLibrary.ensureReady();await wait(400);
    check(libItems.length>=3&&libItems.some(x=>x.title==='晨光练习曲')&&libItems.some(x=>x.title==='夜航练习曲'),'local library fixture discovered '+libItems.length+' items');
    const sideItem=libItems.find(x=>x.title==='晨光练习曲'),embItem=libItems.find(x=>x.title==='夜航练习曲');
    HeliosLibrary.openLibrary();await waitFor(()=>!$('libraryPanel').hidden&&$('libList').querySelectorAll('.libItem').length>=3,9000);await wait(500);
    await capture('09-library-day');
    const rowSide=[...$('libList').querySelectorAll('.libItem')].find(r=>r.querySelector('.libTitle')?.textContent.includes('晨光'));
    check(!!rowSide&&!!rowSide.querySelector('.libAddBtn'),'library rows expose ＋歌单 affordance');
    if(rowSide){rowSide.querySelector('.libAddBtn').click();await wait(320);const opts=[...$('dialog').querySelectorAll('.opt')];check(!$('dialog').hidden&&opts.some(o=>o.textContent.includes('我喜欢的音乐')),'add-to-playlist menu opens above library');const favOpt=opts.find(o=>o.textContent.includes('我喜欢的音乐'));if(favOpt)favOpt.click();await wait(300);check(playlistHas(aurFavorites(),{libraryId:sideItem.id}),'library item added to 我喜欢的音乐')}
    $('libClose').click();await wait(350);check($('libraryPanel').hidden,'library closes cleanly');
    const created=createPlaylist('晨间练习');check(!created.error&&created.playlist,'create playlist');const pl=created.playlist;
    addRefToPlaylist(pl,refFromLibraryItem(sideItem));addRefToPlaylist(pl,refFromLibraryItem(embItem));addRefToPlaylist(pl,refFromLibraryItem(sideItem));
    check(pl.items.length===2&&pl.items[0].libraryId===sideItem.id,'playlist stores ordered library references without duplicates');
    movePlaylistItem(pl,1,-1);check(pl.items[0].libraryId===embItem.id,'playlist reorder works');movePlaylistItem(pl,1,-1);
    const rn=renamePlaylist(pl.id,'晨光与夜航');check(!rn.error&&pl.name==='晨光与夜航','playlist rename');check(!!renamePlaylist(pl.id,'').error,'empty playlist rename rejected');
    openCollection('playlists');await wait(500);aurPlaylist.detail=pl.id;aurPlaylist.renaming=false;renderPlaylists();await wait(380);
    check(aurPlaylist.open&&!$('collectionPanel').hidden&&$('playlistTracks')?.querySelectorAll('.ctRow').length===2,'curator drawer shows playlist detail with 2 tracks');
    await capture('07-playlist-day');
    $('newPlaylistName').value='夜间收藏';$('newPlaylistForm').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));await wait(350);
    const uiPl=aurPlaylist.playlists.find(p=>p.name==='夜间收藏');check(!!uiPl,'create playlist from drawer form');if(uiPl)check(deletePlaylist(uiPl.id)&&!aurPlaylist.playlists.some(p=>p.id===uiPl.id),'delete non-system playlist');check(!deletePlaylist('favorites')&&aurPlaylist.playlists.some(p=>p.id==='favorites'),'favorite system playlist is protected');
    aurPlaylist.detail=pl.id;renderPlaylists();
    await playPlaylist(pl,0);await waitFor(()=>mode==='file'&&queue.length===2&&subCurrent&&audio.currentTime>0.2,14000);await wait(1900);
    check(mode==='file'&&queue.length===2&&queue[0]._libraryId===sideItem.id&&queue[1]._libraryId===embItem.id,'play playlist materializes ordered local tracks');
    check(subCurrent&&/\.lrc$/i.test(subCurrent.name||'')&&lyricLines(subCurrent).length>=3,'playlist track loads sidecar lyrics');
    check(!aurPlaylist.open&&$('collectionPanel').hidden,'curator drawer closes after starting playback');
    prefs.deck='spectrum';prefs.look=0;save();arrange();
    change('dark',false);await wait(850);showView('stage',{instant:true});await wait(320);
    audio.currentTime=2.35;audio.play().catch(()=>{});await wait(980);await capture('03-stage-day');
    change('dark',true);await wait(550);audio.currentTime=2.25;audio.play().catch(()=>{});await wait(820);await capture('04-stage-night');
    const fullNight=sampleCanvas('imagingC',22);check(sampleCanvas('stage',36).maxDiff<=4&&fullNight.maxDiff<=2,'real track in night stage stays strictly grayscale');
    showView('lyrics',{instant:true});await wait(850);await capture('05-lyrics-night');
    audio.pause();await wait(200);change('dark',false);await wait(850);showView('stage',{instant:true});await wait(500);
    check(queue[1]._lazy&&queue[0] instanceof File,'playlist materializes only requested track');
    await playFile(1);await waitFor(()=>audio.currentTime>.09&&subCurrent?.source?.includes('内嵌'),4500);
    check(queue[1] instanceof File&&queue[0]._lazy&&current===1&&subCurrent?.source?.includes('内嵌'),'lazy next reads audio and embedded captions');
    await playFile(0);await waitFor(()=>audio.currentTime>.09&&subCurrent?.name?.endsWith('.lrc'),4500);
    check(queue[0] instanceof File&&queue[1]._lazy&&current===0&&subCurrent?.name?.endsWith('.lrc'),'lazy previous restores audio and sidecar');
    // favorite toggle on a library-backed current track
    openCollection('queue');await wait(520);
    check($('queueList').querySelectorAll('.ctRow').length===2&&$('queueList').querySelector('.ctRow.current'),'queue drawer mirrors transport queue');
    await capture('08-queue-day');
    const favBefore=favoriteCurrent();$('favorite').click();await wait(320);const favAfter=favoriteCurrent();check(favAfter!==favBefore,'heart toggles current track in favorites');$('favorite').click();await wait(260);check(favoriteCurrent()===favBefore,'second heart click restores favorite state');
    moveQueueItem(1,-1);await wait(220);check(queue[0]._libraryId===embItem.id&&current===1,'queue reorder keeps current track selected');moveQueueItem(0,1);await wait(180);check(queue[0]._libraryId===sideItem.id,'queue reorder restores order');
    const beforePl=aurPlaylist.playlists.length;saveQueueAsPlaylist();await wait(250);check(aurPlaylist.playlists.length===beforePl+1&&aurPlaylist.playlists.some(p=>p.name.startsWith('播放队列')&&p.items.length===2),'save current queue as persistent playlist');
    const saved=aurPlaylist.playlists.find(p=>p.name.startsWith('播放队列'));if(saved)deletePlaylist(saved.id);
    const savedRaw=localStorage.getItem(AUR_LIB_KEY)||'';check(savedRaw.includes('晨光与夜航')&&savedRaw.includes(sideItem.id),'playlists persist to local storage');
    clearQueue();await wait(450);check(queue.length===0&&current===-1&&!document.body.classList.contains('playing'),'clear queue stops transport and resets state');
    closeCollection();await wait(450);check($('collectionPanel').hidden,'collection closes cleanly');
    // settings & about reflect 1.0 identity
    resetState();demo(false);await wait(1000);$('settings').click();await wait(380);await capture('10-settings-day',{keepMenu:true,delay:100});closeMenu(true);
    qa('SUMMARY PASS='+pass+' FAIL='+fail+' ERROR=0');
  }catch(err){qa('CATCH '+(err&&err.stack||err));qa('SUMMARY PASS='+pass+' FAIL='+fail+' ERROR=1')}
  await wait(350);window.chrome.webview.postMessage('close');
},1400);
