const subStore=new WeakMap(),pendingSubs=new Map();
let subCurrent=null,subsOn=true,captionJob=0;
// Per-track subtitle offsets live with the library item, not with a transient
// File object. Unknown/corrupt storage is ignored and never overwrites data.
const CAPTION_OFFSET_KEY='helios.lyricOffsets.v1';
let captionOffsets={};try{const v=JSON.parse(localStorage.getItem(CAPTION_OFFSET_KEY)||'{}');if(v&&typeof v==='object'&&!Array.isArray(v))captionOffsets=v}catch{}
function captionTrackKey(file){
  const id=file?._libraryId||file?._origin?._libraryId;if(id)return 'id:'+id;
  return 'name:'+subKey(file||{});
}
function recallCaptionOffset(file,item){
  if(!file||!item)return;
  const v=Number(captionOffsets[captionTrackKey(file)]);if(Number.isFinite(v)&&Math.abs(v)<=30)item.delay=v;
}
function rememberCaptionOffset(file,item){
  if(!file||!item)return;
  const k=captionTrackKey(file),v=Number(item.delay);
  if(!Number.isFinite(v)||Math.abs(v)<.0001)delete captionOffsets[k];else captionOffsets[k]=Math.round(v*100)/100;
  try{localStorage.setItem(CAPTION_OFFSET_KEY,JSON.stringify(captionOffsets))}catch{}
}
const lyricPool=new Map();

const subKey=file=>String(file?.name||'').replace(/\.[^.]+$/,'').normalize().toLowerCase();
function parseCaptions(input){
  let raw=input.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n'),items=[];
  if(raw.includes('-->')){
    const stamp=s=>s.replace(',','.').split(':').reduce((a,b)=>a*60+Number(b),0);
    for(let chunk of raw.split(/\n\s*\n/)){
      let lines=chunk.split('\n'),index=lines.findIndex(s=>s.includes('-->'));
      if(index<0)continue;
      let match=lines[index].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/);
      if(!match)continue;
      let text=lines.slice(index+1).join('\n').replace(/<[^>]*>/g,'').replace(/\{\\[^}]*\}/g,'').trim();
      if(text)items.push({start:stamp(match[1]),end:stamp(match[2]),text});
    }
  }else{
    let offset=+(raw.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)*.001;
    for(let row of raw.split('\n')){
      let reg=/\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
      let text=row.replace(reg,'').replace(/<\d+:\d+(?:\.\d+)?>/g,'').trim();
      for(let m of row.matchAll(reg))items.push({start:+m[1]*60+Number(m[2].replace(':','.'))-offset,text});
    }
  }
  return items.filter(c=>isFinite(c.start)).sort((a,b)=>a.start-b.start);
}
// Merge bilingual lines that share an LRC timestamp; the second line becomes the translation.
function prepareLyrics(entries){
  const out=[];
  for(const e of entries){
    const last=out[out.length-1];
    if(last&&Math.abs(last.start-e.start)<.035&&e.text&&!last.text.includes(e.text)&&e.text!==last.text){
      last.text+='\n'+e.text;
      if(e.end!=null)last.end=last.end==null?e.end:Math.max(last.end,e.end);
    }else if(e.text)out.push({...e});
  }
  return out;
}
function decodeCaption(bytes){
  if(bytes[0]===255&&bytes[1]===254)return new TextDecoder('utf-16le').decode(bytes);
  if(bytes[0]===254&&bytes[1]===255)return new TextDecoder('utf-16be').decode(bytes);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch{return new TextDecoder('gb18030').decode(bytes)}
}
// ── Embedded lyrics: ID3v2 (USLT/SYLT/TXXX), FLAC & Ogg Vorbis comments, MP4 ©lyr, WAV ID3 ──
const LRC_META=/^\[(ar|ti|al|by|offset|re|ve|length|tool|encoding|language|kana|roma):[^\]]*\]$/i;
function embedDecode(bytes,enc){
  let label=enc===0?'windows-1252':enc===1?'utf-16le':enc===2?'utf-16be':'utf-8';
  if(enc===1&&bytes.length>=2){
    if(bytes[0]===0xFE&&bytes[1]===0xFF)label='utf-16be';
    else if(bytes[0]===0xFF&&bytes[1]===0xFE)label='utf-16le';
  }
  return new TextDecoder(label).decode(bytes).replace(/^\ufeff/,'').replace(/\0+$/,'');
}
function smartDecode(bytes){
  if(bytes.length>=2&&bytes[0]===0xFF&&bytes[1]===0xFE)return new TextDecoder('utf-16le').decode(bytes).replace(/^\ufeff/,'').replace(/\0+$/,'');
  if(bytes.length>=2&&bytes[0]===0xFE&&bytes[1]===0xFF)return new TextDecoder('utf-16be').decode(bytes).replace(/^\ufeff/,'').replace(/\0+$/,'');
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\ufeff/,'').replace(/\0+$/,'')}
  catch{return new TextDecoder('gb18030').decode(bytes).replace(/\0+$/,'')}
}
const asciiAt=(b,p,n)=>String.fromCharCode(...b.subarray(p,p+n));
const u32be=(b,p)=>((b[p]<<24)|(b[p+1]<<16)|(b[p+2]<<8)|b[p+3])>>>0;
const u32le=(b,p)=>((b[p])|(b[p+1]<<8)|(b[p+2]<<16)|(b[p+3]<<24))>>>0;
const synchsafe=(b,p)=>((b[p]&127)<<21)|((b[p+1]&127)<<14)|((b[p+2]&127)<<7)|(b[p+3]&127);
function collectEmbedded(timed,plain,raw,format){
  if(typeof raw!=='string')return;
  const text=raw.replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').trim();
  if(!text)return;
  const entries=parseCaptions(text).filter(e=>e.text&&e.text.trim());
  if(entries.length)timed.push({format,entries:entries.map(e=>({...e,text:e.text.trim()})),raw:text});
  else{
    const lines=text.split('\n').map(s=>s.trim()).filter(s=>s&&!LRC_META.test(s));
    if(lines.length)plain.push({format,plain:lines.slice(0,300),raw:text});
  }
}
function chooseEmbedded(timed,plain){
  if(timed.length){
    timed.sort((a,b)=>b.entries.length-a.entries.length);
    const best=timed[0],entries=best.entries.map(e=>({...e}));
    for(const c of timed.slice(1)){
      if(c.entries.length!==entries.length)continue;
      if(!c.entries.every((e,i)=>Math.abs(e.start-entries[i].start)<.08))continue;
      c.entries.forEach((e,i)=>{
        if(e.text&&e.text!==entries[i].text&&!entries[i].text.includes(e.text)&&entries[i].text.split('\n').length<3)entries[i].text+='\n'+e.text;
      });
    }
    return {format:best.format,entries};
  }
  if(plain.length){
    plain.sort((a,b)=>b.plain.length-a.plain.length);
    const best=plain[0],lines=best.plain.slice();
    for(const c of plain.slice(1)){
      if(c.plain.length!==lines.length)continue;
      c.plain.forEach((s,i)=>{
        if(s&&s!==lines[i]&&!lines[i].includes(s)&&lines[i].split('\n').length<3)lines[i]+='\n'+s;
      });
    }
    return {format:best.format,plain:lines};
  }
  return null;
}
function id3Unsync(buf){
  const out=[];let ff=false;
  for(let i=0;i<buf.length;i++){
    const b=buf[i];
    if(ff&&b===0){ff=false;continue}
    out.push(b);ff=b===0xFF;
  }
  return Uint8Array.from(out);
}
function id3String(buf,pos,end,enc){
  if(pos>=end)return {text:'',next:pos};
  if(enc===1||enc===2){
    let i=pos;
    for(;i+1<end;i+=2)if(buf[i]===0&&buf[i+1]===0)break;
    return {text:embedDecode(buf.subarray(pos,Math.min(i,end)),enc),next:Math.min(end,i+2)};
  }
  let i=pos;for(;i<end&&buf[i]!==0;i++);
  return {text:embedDecode(buf.subarray(pos,i),enc),next:Math.min(end,i+1)};
}
function parseSyltPayload(p){
  if(p.length<7)return null;
  const enc=p[0],fmt=p[4];
  let pos=id3String(p,6,p.length,enc).next;
  const timed=[],plain=[];let guard=0;
  while(pos+4<=p.length&&guard++<500){
    const s=id3String(p,pos,p.length,enc);
    if(s.next<=pos)break;pos=s.next;
    if(pos+4>p.length)break;
    const ts=u32be(p,pos);pos+=4;
    const text=s.text.trim();if(!text)continue;
    plain.push(text);
    if(fmt===2)timed.push({text,start:ts/1000});
  }
  if(fmt===2&&timed.length)return {format:'ID3 SYLT',entries:timed.sort((a,b)=>a.start-b.start)};
  if(plain.length)return {format:'ID3 SYLT',plain:plain.slice(0,300)};
  return null;
}
function parseId3Tag(bytes){
  if(bytes.length<10||asciiAt(bytes,0,3)!=='ID3')return null;
  const ver=bytes[3];if(ver<2||ver>4)return null;
  const flags=bytes[5],tagSize=synchsafe(bytes,6);
  let body=bytes.subarray(10,Math.min(bytes.length,10+tagSize));
  if(flags&0x80)body=id3Unsync(body);
  let p=0;
  if(flags&0x40){
    if(ver===3&&body.length>=4)p=Math.min(body.length,4+u32be(body,0));
    else if(ver===4&&body.length>=4)p=Math.min(body.length,Math.max(6,synchsafe(body,0)));
  }
  const frames=[];
  if(ver===2){
    while(p+6<=body.length){
      const id=asciiAt(body,p,3),size=(body[p+3]<<16)|(body[p+4]<<8)|body[p+5];
      if(!/^[A-Z0-9]{3}$/.test(id)||!size||p+6+size>body.length)break;
      frames.push({id,payload:body.subarray(p+6,p+6+size)});p+=6+size;
    }
  }else{
    while(p+10<=body.length){
      const id=asciiAt(body,p,4);
      if(!/^[A-Z0-9]{4}$/.test(id))break;
      const size=ver===4?synchsafe(body,p+4):u32be(body,p+4);
      if(!size||p+10+size>body.length)break;
      const fl=(body[p+8]<<8)|body[p+9];
      let payload=body.subarray(p+10,p+10+size),skip=false;
      if(ver===4){
        if(fl&0x0040){if(payload.length<1)skip=true;else payload=payload.subarray(1)}
        if(fl&0x0001){if(payload.length<4)skip=true;else payload=payload.subarray(4)}
        if(fl&0x000C)skip=true;
        else if(fl&0x0002)payload=id3Unsync(payload);
      }else if(ver===3){
        if(fl&0x0020){if(payload.length<1)skip=true;else payload=payload.subarray(1)}
        if(fl&0x00C0)skip=true;
      }
      if(!skip)frames.push({id,payload});
      p+=10+size;
    }
  }
  const timed=[],plain=[];
  for(const {id,payload:P} of frames){
    if(id==='USLT'||id==='ULT'){
      if(P.length<4)continue;
      const enc=P[0],d=id3String(P,4,P.length,enc),text=embedDecode(P.subarray(d.next),enc);
      collectEmbedded(timed,plain,text,'ID3 USLT');
    }else if(id==='SYLT'||id==='SLT'){
      const sy=parseSyltPayload(P);
      if(sy?.entries)timed.push({format:sy.format,entries:sy.entries,raw:''});
      else if(sy?.plain)plain.push({format:sy.format,plain:sy.plain,raw:''});
    }else if(id==='TXXX'||id==='TXX'){
      if(P.length<2)continue;
      const enc=P[0],d=id3String(P,1,P.length,enc);
      if(/lyric|lrc|uslt|sylt/i.test(d.text)){
        const text=embedDecode(P.subarray(d.next),enc);
        collectEmbedded(timed,plain,text,'ID3 TXXX');
      }
    }
  }
  return chooseEmbedded(timed,plain);
}
async function embeddedId3(file){
  const h=new Uint8Array(await file.slice(0,10).arrayBuffer());
  if(h.length<10||asciiAt(h,0,3)!=='ID3')return null;
  const size=synchsafe(h,6);
  if(!size||size>64*1024*1024)return null;
  const bytes=new Uint8Array(await file.slice(0,Math.min(file.size,10+size)).arrayBuffer());
  return parseId3Tag(bytes);
}
function parseVorbisComments(buf,start,format){
  let p=start;
  if(p+4>buf.length)return null;
  const vendor=u32le(buf,p);p+=4;
  if(p+vendor+4>buf.length)return null;
  p+=vendor;
  const count=u32le(buf,p);p+=4;
  const timed=[],plain=[];
  for(let i=0;i<count&&p+4<=buf.length;i++){
    const len=u32le(buf,p);p+=4;
    if(p+len>buf.length)break;
    const entry=smartDecode(buf.subarray(p,p+len));p+=len;
    const eq=entry.indexOf('=');if(eq<=0)continue;
    const key=entry.slice(0,eq).trim().toUpperCase(),value=entry.slice(eq+1);
    if(/^(LYRICS?|UNSYNCED[ _]?LYRICS|SYNCED[ _]?LYRICS|LRC)$/.test(key))collectEmbedded(timed,plain,value,format);
  }
  return chooseEmbedded(timed,plain);
}
async function embeddedFlac(file){
  let p=4,guard=0;
  while(p+4<=file.size&&guard++<96){
    const h=new Uint8Array(await file.slice(p,p+4).arrayBuffer());
    if(h.length<4)break;
    const last=!!(h[0]&128),type=h[0]&127,len=(h[1]<<16)|(h[2]<<8)|h[3];
    p+=4;if(p+len>file.size)break;
    if(type===4&&len<=64*1024*1024){
      const data=new Uint8Array(await file.slice(p,p+len).arrayBuffer());
      const hit=parseVorbisComments(data,0,'FLAC VORBIS_COMMENT');
      if(hit)return hit;
    }
    p+=len;if(last)break;
  }
  return null;
}
function oggPacketResult(packet){
  if(packet.length>=7&&packet[0]===3&&asciiAt(packet,1,6)==='vorbis')return parseVorbisComments(packet,7,'OGG VORBIS');
  if(packet.length>=8&&asciiAt(packet,0,8)==='OpusTags')return parseVorbisComments(packet,8,'OGG OPUS');
  return null;
}
async function embeddedOgg(file){
  let off=0,packets=0,stream=null,pending=[],pendingLen=0;
  const limit=Math.min(file.size,16*1024*1024);
  while(off+27<=limit&&packets<12){
    const h=new Uint8Array(await file.slice(off,off+27).arrayBuffer());
    if(h.length<27||asciiAt(h,0,4)!=='OggS')break;
    const serial=u32le(h,14),pageSegments=h[26];
    const table=new Uint8Array(await file.slice(off+27,off+27+pageSegments).arrayBuffer());
    if(table.length<pageSegments)break;
    let bodyLen=0;for(const v of table)bodyLen+=v;
    const bodyStart=off+27+pageSegments;
    if(bodyStart+bodyLen>file.size)break;
    off=bodyStart+bodyLen;
    if(stream===null)stream=serial;
    if(serial!==stream)continue;
    const body=new Uint8Array(await file.slice(bodyStart,bodyStart+bodyLen).arrayBuffer());
    let bp=0;
    for(let i=0;i<table.length&&bp<=body.length;i++){
      const lace=table[i];
      if(lace){
        if(bp+lace>body.length)break;
        pending.push(body.subarray(bp,bp+lace));pendingLen+=lace;bp+=lace;
      }
      if(lace<255){
        const packet=new Uint8Array(pendingLen);let q=0;
        for(const part of pending){packet.set(part,q);q+=part.length}
        pending=[];pendingLen=0;packets++;
        const hit=oggPacketResult(packet);if(hit)return hit;
        if(packets>=12)break;
      }
    }
  }
  return null;
}
function mp4Scan(buf,start,end,out,depth=0){
  if(depth>10)return;
  let p=start;
  while(p+8<=end){
    let size=u32be(buf,p),header=8;
    const type=asciiAt(buf,p+4,4);
    if(size===1){if(p+16>end)break;size=u32be(buf,p+8)*4294967296+u32be(buf,p+12);header=16}
    else if(size===0)size=end-p;
    if(size<header||p+size>end)break;
    if(['moov','udta','ilst','trak','mdia','minf','stbl'].includes(type))mp4Scan(buf,p+header,p+size,out,depth+1);
    else if(type==='meta'&&p+header+4<=p+size)mp4Scan(buf,p+header+4,p+size,out,depth+1);
    else if(type==='©lyr'||type==='©LYR'){
      let q=p+header;
      while(q+8<=p+size){
        let ds=u32be(buf,q),qh=8;const dt=asciiAt(buf,q+4,4);
        if(ds===1){if(q+16>p+size)break;ds=u32be(buf,q+8)*4294967296+u32be(buf,q+12);qh=16}
        else if(ds===0)ds=p+size-q;
        if(ds<qh||q+ds>p+size)break;
        if(dt==='data'&&ds>=qh+8){
          const text=smartDecode(buf.subarray(q+qh+8,q+ds));
          if(text.trim())out.push({format:'MP4 ©lyr',text});
        }
        q+=ds;
      }
    }
    p+=size;
  }
}
async function embeddedMp4(file){
  let off=0,guard=0;
  while(off+8<=file.size&&guard++<96){
    const h=new Uint8Array(await file.slice(off,off+16).arrayBuffer());
    if(h.length<8)break;
    let size=u32be(h,0),header=8;
    const type=asciiAt(h,4,4);
    if(size===1){if(h.length<16)break;size=u32be(h,8)*4294967296+u32be(h,12);header=16}
    else if(size===0)size=file.size-off;
    if(size<header||off+size>file.size+1)break;
    if(type==='moov'){
      if(size>64*1024*1024)return null;
      const buf=new Uint8Array(await file.slice(off,off+size).arrayBuffer());
      const hits=[],timed=[],plain=[];
      mp4Scan(buf,0,buf.length,hits);
      for(const h of hits)collectEmbedded(timed,plain,h.text,h.format);
      return chooseEmbedded(timed,plain);
    }
    off+=size;
  }
  return null;
}
async function embeddedWavId3(file){
  let off=12,guard=0;
  while(off+8<=file.size&&guard++<160){
    const h=new Uint8Array(await file.slice(off,off+8).arrayBuffer());
    if(h.length<8)break;
    const id=asciiAt(h,0,4),len=u32le(h,4),body=off+8;
    if((id==='id3 '||id==='ID3 ')&&len>0&&len<=64*1024*1024){
      const hit=parseId3Tag(new Uint8Array(await file.slice(body,Math.min(file.size,body+len)).arrayBuffer()));
      if(hit){hit.format='WAV · '+hit.format;return hit}
    }
    off=body+len+(len&1);
  }
  return null;
}
async function embeddedLyrics(file){
  if(!file||typeof file.slice!=='function'||file.size<12)return null;
  try{
    const h=new Uint8Array(await file.slice(0,16).arrayBuffer());
    const tag=asciiAt(h,0,4),next=asciiAt(h,4,4);
    if(asciiAt(h,0,3)==='ID3')return await embeddedId3(file);
    if(tag==='fLaC')return await embeddedFlac(file);
    if(tag==='OggS')return await embeddedOgg(file);
    if(tag==='RIFF'&&asciiAt(h,8,4)==='WAVE')return await embeddedWavId3(file);
    if(['ftyp','moov','styp','free','wide','skip','mdat'].includes(next))return await embeddedMp4(file);
  }catch{}
  return null;
}
// A loopback stream supplies PCM, never the external player's transport.
// A manual clock exists only after the user explicitly loads a subtitle file.
let loopText=null;
function loopTime(now=performance.now()){
  return loopText?loopText.base+(loopText.running?(now-loopText.at)/1000:0):0;
}
function alignLoop(t,running=true){
  if(!loopText)return;
  Object.assign(loopText,{base:Math.max(0,t),running,at:performance.now()});
}
function pauseLoop(){
  alignLoop(loopTime(),!loopText.running);
  toast(loopText.running?'字幕继续计时':'字幕已暂停 · 系统播放不受影响');
}
async function attachCaptions(files,incoming=[],quiet=false){
  const external=!incoming.length&&files.length===1&&['preview','system'].includes(mode);
  const request=requestId;
  let matched=0,loaded=0;
  for(let file of files){
    if(file.size>5e6)continue;
    const entries=parseCaptions(decodeCaption(new Uint8Array(await file.arrayBuffer())));
    if(!entries.length)continue;
    let item={name:file.name,entries,delay:0};
    if(external&&request===requestId){
      item.lines=prepareLyrics(entries);
      if(!item.lines.length)continue;
      if(mode==='preview')system(endpoint);
      pendingSubs.set(subKey(file),{...item});loopText=item;subsOn=true;
      alignLoop(0);followLyrics();toast('字幕开始计时 · 点击任意句对齐 · P 暂停字幕');
      return;
    }
    let target=[...incoming,...queue].find(f=>subKey(f)===subKey(file))||(files.length===1&&(incoming.length===1?incoming[0]:queue[current]));
    loaded++;pendingSubs.set(subKey(file),item);
    if(target){
      matched++;subStore.set(target,item);
      if(target===queue[current]){subsOn=true;displayCaptions(target)}
    }
  }
  if(!quiet)toast(matched?'已匹配 '+matched+' 份字幕':loaded?'歌词已就绪，请打开同名音频':'没有找到可用的歌词时间标记');
}
async function displayCaptions(file){
  const job=++captionJob;
  subCurrent=null;
  let item=subStore.get(file)||pendingSubs.get(subKey(file));
  let autoDetected=false;
  if(!item){
    try{
      const hit=await embeddedLyrics(file);
      if(hit){
        autoDetected=true;
        const plain=hit.plain&&hit.plain.length?hit.plain:null;
        item={name:'内嵌歌词',entries:hit.entries||[],plain,format:hit.format,
          source:'内嵌 · '+hit.format+(plain?' · 自动时间轴':''),delay:0};
      }
    }catch{}
  }
  if(job!==captionJob)return;
  if(item){
    item.lines=item.plain&&item.plain.length?[]:prepareLyrics(item.entries||[]);
    subCurrent=item;subStore.set(file,item);
    recallCaptionOffset(file,item);
    if(autoDetected)toast('已自动识别内嵌歌词 · '+item.format+' · '+(item.plain?.length||item.lines.length)+' 行'+(item.plain?'，按曲长滚动':''));
  }
  $('cc').classList.toggle('active',!!subCurrent&&subsOn&&mode==='file');
}
// Unsynced embedded lyrics have no timestamps: spread them across the real track duration.
function lyricLines(item){
  if(!item)return [];
  if(item.plain&&item.plain.length){
    const dur=Number.isFinite(audio.duration)&&audio.duration>.8?audio.duration:Math.max(24,item.plain.length*4.6);
    if(item._autoDur!==dur||!item._autoLines){
      const n=item.plain.length,intro=Math.min(4.2,Math.max(1.2,dur*.045)),outro=Math.min(5.5,Math.max(1.2,dur*.075));
      const span=Math.max(.4,dur-intro-outro);
      item._autoLines=item.plain.map((text,i)=>({start:intro+span*i/n,text}));
      item._autoDur=dur;
    }
    return item._autoLines;
  }
  return item.lines||[];
}

function initCaptions(){
  initLyricGestures();
  $('captionHint').onclick=()=>{if(hasCaptions())toggleLyrics();else $('cc').click()};
  $('textPick').onchange=e=>{if(e.target.files.length)attachCaptions([...e.target.files]);e.target.value=''};
  function captionsMenu(force){
    openMenu('cc',294,()=>{
      node('div','<strong>歌词与字幕</strong>','row');
      const manual=mode==='system'&&loopText;
      const item=manual||(mode==='file'&&subCurrent);
      if(item){
        const count=item.plain?.length||item.lines?.length||item.entries?.length||0;
        node('p',esc(item.source||item.name)+' · '+count+' 行'+(manual?' · 手动对齐':item.plain?.length?' · 按曲长滚动':' · 同步时间轴'));
        if(manual){
          node('p','单击正在唱的句子对齐。只调整字幕时钟，外部播放器保持原进度。');
          opt((item.running?'暂停':'继续')+'字幕计时 · P',false,pauseLoop,item.running?'pause':'play');
          opt('从头开始计时',false,()=>{alignLoop(0);followLyrics()},'reset');
          opt('移除当前字幕',false,()=>{loopText=null},'close');
        }
        opt(subsOn?'隐藏歌词瀑布':'显示歌词瀑布',subsOn,toggleLyrics,'lyrics');
        node('small','时间偏移　'+item.delay.toFixed(1)+' s');
        let box=node('div','','group');
        for(let [k,v] of [['提前 0.2 s',-.2],['重置',0],['延后 0.2 s',.2]]){
          node('button',k,'',box).onclick=()=>{
            item.delay=v?Math.round((item.delay+v)*100)/100:0;
            if(mode==='file'&&item===subCurrent)rememberCaptionOffset(queue[current],item);
            captionsMenu(true);
          }
        }
        sep();
      }else{
        node('p',mode!=='file'?'系统音频不含歌词时间轴。载入 LRC、SRT 或 VTT 后，点击正在唱的句子即可手动对齐。':'当前曲目没有可用的内嵌歌词。可以选择 LRC、SRT 或 VTT 文件。');
      }
      node('small','双语字幕显示');
      let modeBox=node('div','','group');
      for(let [val,label] of [[0,'双语'],[1,'仅原文'],[2,'仅译文']]){
        let b=node('button',label,prefs.subMode===val?'selected':'',modeBox);
        b.onclick=()=>{change('subMode',val);captionsMenu(true)};
      }
      sep();
      opt(['preview','system'].includes(mode)?'载入字幕并手动对齐':'载入字幕文件',false,()=>$('textPick').click(),'folder');
      if(mode!=='file')opt('打开音频与字幕',false,()=>pick(),'list');
    },force);
  }
  $('cc').onclick=()=>captionsMenu(false);
}
