let manualNext=[];
let pipeline,serial=0,requestId=0;
/* ── playback core: shuffle bag, shuffle history, decode-failure guard ──── */
let aurShuffleBag=null;
const aurShuffleHistory=[];
let aurFailStreak=0,aurFailSet=new Set(),aurFailTicket=0,aurSrcTicket=-1,aurSkipTimer=0,aurQueueEpoch=0;
function aurResetFailures(){aurFailStreak=0;aurFailSet.clear()}
function aurCancelPendingSkip(){clearTimeout(aurSkipTimer);aurSkipTimer=0}
function aurIsAbortError(err){return !!err&&(err.name==='AbortError'||err.code===20)}
function aurIsDecodeFailure(err){
  if(!err)return false;
  if(err.name==='NotSupportedError'||err.code===9)return true;
  const me=audio.error;
  return !!(me&&(me.code===3||me.code===4));
}
function aurShuffleFull(n){
  const order=[];
  for(let i=0;i<n;i++)order.push(i);
  for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=order[i];order[i]=order[j];order[j]=t}
  return order;
}
function aurShuffleInit(n,omit){
  const order=aurShuffleFull(n);
  if(Number.isInteger(omit)&&omit>=0&&omit<n){const at=order.indexOf(omit);if(at>=0)order.splice(at,1)}
  return order;
}
function aurShuffleTake(avoid){
  const n=queue.length;
  aurShuffleBag=aurShuffleBag.filter(v=>Number.isInteger(v)&&v>=0&&v<n);
  if(!aurShuffleBag.length)return -1;
  if(n>1&&aurShuffleBag[0]===avoid){
    let alt=-1;
    for(let i=1;i<aurShuffleBag.length;i++)if(aurShuffleBag[i]!==avoid){alt=i;break}
    if(alt>0){const t=aurShuffleBag[0];aurShuffleBag[0]=aurShuffleBag[alt];aurShuffleBag[alt]=t}
  }
  return aurShuffleBag.shift();
}
function aurOnShuffleToggle(enabled){
  if(!enabled)manualNext=[];
  aurShuffleBag=null;aurShuffleHistory.length=0;
  if(enabled&&current>=0&&queue[current])aurShuffleHistory.push(current);
  aurResetFailures();
}
function aurOnTrackEntered(index){
  if(!prefs.shuffle||index<0||index>=queue.length)return;
  const n=queue.length;
  if(!Array.isArray(aurShuffleBag))aurShuffleBag=aurShuffleInit(n,index);
  else aurShuffleBag=aurShuffleBag.filter(v=>v!==index&&Number.isInteger(v)&&v>=0&&v<n);
  if(aurShuffleHistory[aurShuffleHistory.length-1]!==index){
    aurShuffleHistory.push(index);
    if(aurShuffleHistory.length>1000)aurShuffleHistory.shift();
  }
}
function aurDropFromBag(index){
  if(Array.isArray(aurShuffleBag))aurShuffleBag=aurShuffleBag.filter(v=>v!==index);
}
function aurQueueAdded(start,count){
  if(!prefs.shuffle||!Array.isArray(aurShuffleBag))return;
  for(let k=0;k<count;k++){
    const idx=start+k,at=Math.floor(Math.random()*(aurShuffleBag.length+1));
    aurShuffleBag.splice(at,0,idx);
  }
}
function aurQueueRemoved(at){
  aurQueueEpoch++;
  if(!queue.length){aurShuffleBag=null;aurShuffleHistory.length=0;aurResetFailures();return}
  const n=queue.length;
  if(Array.isArray(aurShuffleBag))aurShuffleBag=aurShuffleBag.filter(v=>v!==at).map(v=>v>at?v-1:v).filter(v=>v>=0&&v<n);
  for(let k=aurShuffleHistory.length-1;k>=0;k--){const v=aurShuffleHistory[k];if(v===at)aurShuffleHistory.splice(k,1);else if(v>at)aurShuffleHistory[k]=v-1}
  for(let k=aurShuffleHistory.length-1;k>=0;k--)if(aurShuffleHistory[k]<0||aurShuffleHistory[k]>=n)aurShuffleHistory.splice(k,1);
  const nextFail=new Set();
  for(const v of aurFailSet){if(v===at)continue;const w=v>at?v-1:v;if(w>=0&&w<n)nextFail.add(w)}
  aurFailSet=nextFail;aurFailStreak=0;
}
function aurQueueSwapped(i,j){
  aurQueueEpoch++;
  const sw=v=>v===i?j:v===j?i:v;
  if(Array.isArray(aurShuffleBag))aurShuffleBag=aurShuffleBag.map(sw);
  for(let k=0;k<aurShuffleHistory.length;k++)aurShuffleHistory[k]=sw(aurShuffleHistory[k]);
  const nextFail=new Set();for(const v of aurFailSet)nextFail.add(sw(v));
  aurFailSet=nextFail;aurFailStreak=0;
}
function aurResetQueueState(){
  manualNext=[];
  aurQueueEpoch++;aurShuffleBag=null;aurShuffleHistory.length=0;
  aurResetFailures();aurFailTicket=0;aurSrcTicket=-1;aurCancelPendingSkip();
}
function aurStopTransport(){
  try{audio.pause()}catch{}
  updatePlayer();
  if(typeof syncPlaybackChrome==='function')syncPlaybackChrome();
}
function aurPickFailureNext(failedIndex){
  const n=queue.length;if(!n)return -1;
  for(const v of [...aurFailSet])if(v<0||v>=n)aurFailSet.delete(v);
  if(prefs.shuffle){
    if(!Array.isArray(aurShuffleBag))aurShuffleBag=aurShuffleFull(n);
    aurShuffleBag=aurShuffleBag.filter(v=>Number.isInteger(v)&&v>=0&&v<n&&!aurFailSet.has(v));
    for(let round=0;round<2;round++){
      while(aurShuffleBag.length){const v=aurShuffleBag.shift();if(!aurFailSet.has(v))return v}
      if(round===0)aurShuffleBag=aurShuffleFull(n).filter(v=>!aurFailSet.has(v));
    }
    for(let i=0;i<n;i++)if(!aurFailSet.has(i))return i;
    return -1;
  }
  let from=Number.isInteger(failedIndex)&&failedIndex>=0&&failedIndex<n?failedIndex:-1;
  if(from<0&&current>=0&&current<n)from=current;
  for(let step=1;step<=n;step++){const cand=((from+step)%n+n)%n;if(!aurFailSet.has(cand))return cand}
  return -1;
}
function aurHandlePlaybackFailure(ticket,failedIndex,kind){
  if(ticket<=0||ticket!==requestId||ticket===aurFailTicket||!queue.length)return;
  aurFailTicket=ticket;
  const n=queue.length;
  if(Number.isInteger(failedIndex)&&failedIndex>=0&&failedIndex<n){
    aurFailSet.add(failedIndex);
    aurDropFromBag(failedIndex);
    if(prefs.shuffle&&aurShuffleHistory[aurShuffleHistory.length-1]===failedIndex)aurShuffleHistory.pop();
  }
  aurFailStreak++;
  try{audio.pause()}catch{}
  const stop=count=>{
    aurResetFailures();
    if(prefs.shuffle)aurShuffleBag=null;
    aurStopTransport();
    toast('连续 '+count+' 首无法播放，已停止');
  };
  if(aurFailStreak>=n){stop(aurFailStreak);return}
  const next=aurPickFailureNext(failedIndex);
  if(next<0){stop(aurFailStreak);return}
  aurCancelPendingSkip();
  const epoch=aurQueueEpoch,from=ticket;
  aurSkipTimer=setTimeout(()=>{
    aurSkipTimer=0;
    if(requestId!==from||aurQueueEpoch!==epoch||!queue.length)return;
    const at=((next%queue.length)+queue.length)%queue.length;
    if(!queue[at])return;
    playFile(at,true,true);
  },0);
  toast(kind==='resolve'?'曲目暂时无法读取，已跳过':'文件无法解码，已跳过');
}
function syncProcessor(){
  serial++;
  processor?.port?.postMessage({serial,active:!frozen&&mode==='file'&&!audio.paused&&!audio.seeking});
}
function consumeAudio(data){
  if(frozen||mode!=='file'||audio.paused||audio.seeking)return;
  engine.feed(data);dirty=true;
}
async function createTap(){
  const source=`
  class AudioTap extends AudioWorkletProcessor{
    constructor(){
      super();
      this.active=false;
      this.data=new Float32Array(4096);
      this.port.onmessage=e=>{
        this.active=e.data.active;
        this.serial=e.data.serial;
        this.i=0;
      };
    }
    process(inputs){
      let pair=inputs[0];
      if(!this.active||!pair||!pair.length)return true;
      const l=pair[0],r=pair[1]||l;
      for(let j=0;j<l.length;j++){
        this.data[this.i++]=l[j];this.data[this.i++]=r[j];
        if(this.i===this.data.length){
          this.port.postMessage({serial:this.serial,data:this.data},[this.data.buffer]);
          this.i=0;this.data=new Float32Array(4096);
        }
      }
      return true;
    }
  }
  registerProcessor("helios-meter",AudioTap);`;
  let url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
  try{
    await ctx.audioWorklet.addModule(url);
    processor=new AudioWorkletNode(ctx,'helios-meter',{numberOfOutputs:0,channelCount:2,channelCountMode:'explicit'});
    processor.port.onmessage=e=>{if(e.data.serial===serial)consumeAudio(e.data.data)};
    src.connect(processor);syncProcessor();
  }catch(err){
    processor=ctx.createScriptProcessor(2048,2,2);src.connect(processor);processor.connect(ctx.destination);
    processor.onaudioprocess=ev=>{
      if(frozen||mode!=='file'||audio.paused||audio.seeking)return;
      let input=ev.inputBuffer,l=input.getChannelData(0),r=input.getChannelData(1),data=new Float32Array(l.length*2);
      for(let i=0;i<l.length;i++){data[2*i]=l[i];data[2*i+1]=r[i];}
      consumeAudio(data);
    };
  }finally{URL.revokeObjectURL(url)}
}
function initContext(){
  if(!ctx){
    ctx=new AudioContext();
    src=ctx.createMediaElementSource(audio);gain=ctx.createGain();
    src.connect(gain);gain.connect(ctx.destination);
    pipeline=createTap();
    volume();
  }
  if(ctx.state==='suspended')ctx.resume();
  return pipeline;
}
function volume(){
  let v=muted?0:prefs.volume;
  $('volume').value=v;$('volume').style.setProperty('--fill',v+'%');$('volume').title='播放器音量 '+v+'%';
  $('volumeIcon').innerHTML=svg(v?'volume':'mute');
  if(gain)gain.gain.setTargetAtTime(v/100,ctx.currentTime,.015);
}
function pick(){closeMenu();$('pick').click()}
function addFiles(files){
  const subs=[...files].filter(f=>/\.(lrc|srt|vtt)$/i.test(f.name));
  let items=[...files].filter(f=>/^audio\//.test(f.type)||/\.(mp3|flac|wav|ogg|aac|m4a|opus|webm)$/i.test(f.name));
  if(subs.length)attachCaptions(subs,items);
  if(!items.length){if(!subs.length)toast('请选择音频文件');return}
  if(items.length+queue.length>10000){toast('播放队列最多 10,000 首，请减少选择');return}
  let first=queue.length;
  queue.push(...items);
  registerPicked(items).catch(()=>toast("已添加音频，部分文件信息不可用"));
  aurQueueAdded(first,items.length);
  if(mode!=='file'||audio.paused||current<0)playFile(first);
  else toast('已添加 '+items.length+' 首到播放列表');
  if(typeof syncCollection==='function')syncCollection();
}
async function playFile(index,rewind=true,keepFailure=false){
  if(queue.length===0)return pick();
  if(!keepFailure ){aurResetFailures();aurCancelPendingSkip()}
  const ticket=++requestId;
  index=((index%queue.length)+queue.length)%queue.length;
  let target=queue[index];
  if(target?._offline){if(keepFailure)aurHandlePlaybackFailure(ticket,index,'resolve');else toast("原文件暂时离线，请重新扫描曲库");return}
  manualNext=manualNext.filter(f=>f!==target);
  if(target?._lazy){
    let file;
    try{file=await resolveTrack(target,ticket)}
    catch{
      if(ticket===requestId)aurHandlePlaybackFailure(ticket,queue.indexOf(target),'resolve');
      return;
    }
    if(ticket!==requestId)return;
    index=queue.indexOf(target);
    if(!file||index<0)return;
    queue[index]=file;
    target=file;
  }
  await initContext();if(ticket!==requestId)return;
  if(!queue.length)return;
  if(queue[index]!==target){const at=queue.indexOf(target);if(at<0)return;index=at}
  unfreeze();
  if(mode!=='file'){send('source:off');loopText=null;mode='file';reset(ctx.sampleRate)}
  if(rewind||current!==index||!trackURL||audio.error){
    const prev=queue[current],prevIndex=current;
    audio.pause();current=index;
    if(prev?._origin&&prevIndex!==current){
      if(subStore.has(prev))subStore.set(prev._origin,subStore.get(prev));
      queue[prevIndex]=prev._origin;
    }
    if(trackURL)URL.revokeObjectURL(trackURL);
    trackURL=URL.createObjectURL(queue[current]);audio.src=trackURL;reset(ctx.sampleRate);
  }
  aurSrcTicket=ticket;
  aurOnTrackEntered(current);
  displayCaptions(queue[current]);refreshSource();updatePlayer();
  if(typeof syncCollection==='function')syncCollection();
  try{
    await audio.play();
    if(ticket===requestId){aurFailStreak=0;aurFailSet.clear()}
  }catch(err){
    if(ticket!==requestId||aurIsAbortError(err))return;
    if(aurIsDecodeFailure(err))aurHandlePlaybackFailure(ticket,current,'decode');
    else toast('此文件无法解码，请尝试其他音频文件');
  }
}
function togglePlayback(){
  if(current<0)return queue.length?advanceTrack():pick();
  if(!audio.paused)audio.pause();
  else playFile(current,false);
}
function removeFile(i){
  let was=current===i,playing=!audio.paused;
  manualNext=manualNext.filter(f=>f!==queue[i]);queue.splice(i,1);
  aurQueueRemoved(i);
  if(was){
    audio.pause();audio.removeAttribute('src');audio.load();
    if(trackURL)URL.revokeObjectURL(trackURL);trackURL=null;current=-1;aurSrcTicket=-1;
    if(queue.length){
      current=Math.min(i,queue.length-1);aurDropFromBag(current);
      if(playing)playFile(current);else if(mode==='file'){reset(ctx.sampleRate);displayCaptions(queue[current]);refreshSource()}
    }else if(mode==='file')standby();
  }else if(i<current)current--;
  updatePlayer();
  if(typeof syncCollection==='function')syncCollection();
}
function playlist(force=false){
  openMenu('list',354,()=>{
    let a=node('div','<strong>播放列表 · '+queue.length+'</strong>','row');
    node('button',svg('folder')+'添加文件','',a).onclick=pick;
    sep();
    if(!queue.length)node('p','拖入音乐文件，或点击「添加文件」。<br>支持 MP3、WAV、FLAC、M4A、OGG 等格式。');
    queue.forEach((file,i)=>{
      let r=node('div','','row queue');
      let b=node('button',(current===i&&mode==='file'?svg('freq'):(i+1))+'<span>'+esc(file.name)+'</span>','opt'+(i===current?' selected':''),r);
      b.onclick=()=>{closeMenu();playFile(i)};b.title=file.name;
      let del=node('button',svg('close'),'delete',r);del.title='从列表移除';del.onclick=()=>removeFile(i);
    });
  },force);
}
function updatePlayer(){
  let playing=!audio.paused;
  document.body.classList.toggle('playing',playing&&mode==='file');
  $('play').innerHTML=svg(playing?'pause':'play');
  $('play').title=playing?'暂停  空格':queue.length?'播放  空格':'打开音乐文件';
  $('prev').disabled=$('next').disabled=queue.length<1;
  $('repeat').innerHTML=svg(repeat===2?'one':'repeat');$('repeat').classList.toggle('active',!!repeat);
  $('repeat').title=['顺序播放','列表循环','单曲循环'][repeat];
  if($('shuffle')){$('shuffle').classList.toggle('active',!!prefs.shuffle);$('shuffle').title=prefs.shuffle?'随机播放：开启  S':'随机播放：关闭  S';$('shuffle').setAttribute('aria-pressed',String(!!prefs.shuffle))}
  $('seek').disabled=mode!=='file'||!audio.duration;
  $('seek').parentNode.hidden=mode!=='file';
  $('emptyPlayer').hidden=mode==='file';
  progress();
  if(typeof syncFavoriteButton==='function')syncFavoriteButton();
  if(typeof syncPlaybackChrome==='function')syncPlaybackChrome();
}
function progress(){
  if(mode!=='file')return;
  const f=queue[current];let t=f?._resumeAt??(audio.currentTime||0),d=f?._offline?(f._aurMeta.durationMs||0)/1000:Number.isFinite(audio.duration)?audio.duration:0;
  put('elapsed',fmtTime(t));put('duration',fmtTime(d));
  let p=d?t/d:0;
  $('seek').value=p*1000;$('seek').style.setProperty('--fill',p*100+'%');
}
function initPlayer(){
  let extra=document.createElement('button');
  extra.id='emptyPlayer';extra.innerHTML=svg('folder')+'<span>打开音频</span><small>拖入文件或字幕</small>';
  document.querySelector('.scrub').after(extra);extra.onclick=pick;
  $('pick').onchange=e=>{if(e.target.files.length)addFiles(e.target.files);e.target.value=''};
  $('open').onclick=pick;$('list').onclick=()=>playlist();
  if($('shuffle')&&typeof toggleShuffle==='function')$('shuffle').onclick=()=>toggleShuffle();
  if($('favorite')&&typeof toggleFavorite==='function')$('favorite').onclick=()=>toggleFavorite();
  $('prev').onclick=()=>previousTrack();
  $('next').onclick=()=>advanceTrack(false);
  $('play').onclick=togglePlayback;
  $('repeat').onclick=()=>{repeat=(repeat+1)%3;updatePlayer();toast($('repeat').title)};
  $('volume').oninput=e=>{muted=false;prefs.volume=+e.target.value;volume();save()};
  $('volumeIcon').onclick=()=>{if(!prefs.volume){prefs.volume=60;muted=false}else muted=!muted;volume()};
  $('seek').oninput=e=>{if(audio.duration)audio.currentTime=audio.duration*e.target.value/1000};
  $('seek').onpointermove=e=>{$('seek').title=fmtTime((audio.duration||0)*e.offsetX/e.target.clientWidth)};
  // Seeking is not a new measurement session: keep integrated loudness/history
  // and let the next PCM blocks settle naturally at the new position.
  audio.onseeking=()=>{if(mode==='file'){dirty=true;lastStep=performance.now()}};
  audio.onseeked=syncProcessor;
  audio.onplay=audio.onpause=()=>{fieldView.dirty=true;syncProcessor();updatePlayer()};
  audio.ondurationchange=audio.onloadedmetadata=updatePlayer;
  audio.onended=()=>{
    if(repeat===2){playFile(current);return}
    if(prefs.shuffle){advanceTrack(true);return}
    if(current+1<queue.length){advanceTrack(true);return}
    if(repeat===1){advanceTrack(true);return}
    updatePlayer();
  };
  audio.onerror=()=>{if(audio.hasAttribute('src')&&mode==='file'&&audio.error)aurHandlePlaybackFailure(aurSrcTicket,current,'decode')};
  document.ondragover=e=>{e.preventDefault();$('drop').classList.add('show')};
  document.ondragleave=e=>{if(!e.relatedTarget)$('drop').classList.remove('show')};
  document.ondrop=e=>{e.preventDefault();$('drop').classList.remove('show');closeMenu();addFiles(e.dataTransfer.files)};
  volume();
}
function advanceTrack(auto=false){
  if(!queue.length)return;
  while(manualNext.length){const i=queue.indexOf(manualNext.shift());if(i>=0&&!queue[i]._offline)return playFile(i)}
  if(queue.every(t=>t._offline)){toast('队列中的文件暂时离线，请重新扫描');return}
  if(prefs.shuffle){
    const n=queue.length;
    if(n===1){
      if(auto&&repeat===0){aurStopTransport();return}
      playFile(0);return;
    }
    if(!Array.isArray(aurShuffleBag))aurShuffleBag=aurShuffleInit(n,current);
    aurShuffleBag=aurShuffleBag.filter(v=>Number.isInteger(v)&&v>=0&&v<n&&!queue[v]._offline);
    if(!aurShuffleBag.length){
      if(auto&&repeat===0){aurStopTransport();return}
      aurShuffleBag=aurShuffleFull(n).filter(i=>!queue[i]._offline);
    }
    const next=aurShuffleTake(current);
    if(next<0){if(auto)aurStopTransport();return}
    playFile(next);
    return;
  }
  let next=current+1;while(queue[next]?._offline)next++;
  if(next<queue.length){playFile(next);return}
  if(auto&&repeat===0){updatePlayer();return}
  playFile(queue.findIndex(t=>!t._offline));
}
function previousTrack(){
  if(mode==='file'&&current>=0&&audio.currentTime>3){audio.currentTime=0;return}
  if(!queue.length)return;
  if(prefs.shuffle&&queue.length>1){
    if(aurShuffleHistory.length&&aurShuffleHistory[aurShuffleHistory.length-1]===current)aurShuffleHistory.pop();
    while(aurShuffleHistory.length){
      const idx=aurShuffleHistory[aurShuffleHistory.length-1];
      if(idx===current||idx<0||idx>=queue.length||queue[idx]._offline){aurShuffleHistory.pop();continue}
      playFile(idx);return;
    }
  }
  for(let offset=1;offset<=queue.length;offset++){
    const i=((current<0?0:current)-offset+queue.length)%queue.length;
    if(!queue[i]._offline)return playFile(i);
  }
  toast('文件暂时离线，请重新扫描曲库');
}
