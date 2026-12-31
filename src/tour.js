/* Helios · first-run field guide.
   A small, keyboard-friendly spotlight tour over the real interface. It never
   ducks the app into a fake demo: every highlighted control is the live one.
   The temporary panel swap is restored when the guide closes or is interrupted. */
(function(){
  'use strict';
  const DONE_KEY='helios.onboarding.v1',SNAP_KEY='helios.onboarding.scene.v1';
  const root=document.createElement('div');
  root.id='tourLayer';root.hidden=true;
  root.innerHTML=
    '<div id="tourVeil" hidden></div><div id="tourSpot" hidden></div>'+
    '<section id="tourCard" role="dialog" aria-modal="true" aria-labelledby="tourTitle" aria-describedby="tourText" tabindex="-1" hidden>'+
      '<i class="tourArrow" id="tourArrow" aria-hidden="true"></i>'+
      '<div class="tourTop"><span class="tourKicker" id="tourKicker"></span><span class="tourCount" id="tourCount"></span></div>'+
      '<div class="tourHero" id="tourHero" hidden><span class="tourMark">H</span><b>Helios</b></div>'+
      '<div class="tourDots" id="tourDots" aria-hidden="true"></div>'+
      '<h2 id="tourTitle"></h2><p id="tourText"></p><div class="tourHint" id="tourHint" hidden></div>'+
      '<div class="tourFoot"><button type="button" class="tourSkip" id="tourSkip">跳过引导</button><button type="button" class="tourPrimary" id="tourPrimary"><span id="tourAction"></span><span class="tourGo" aria-hidden="true">→</span></button></div>'+
    '</section>';
  document.body.appendChild(root);
  const veil=document.getElementById('tourVeil'),spot=document.getElementById('tourSpot'),card=document.getElementById('tourCard'),arrow=document.getElementById('tourArrow');
  const kicker=document.getElementById('tourKicker'),count=document.getElementById('tourCount'),hero=document.getElementById('tourHero'),dots=document.getElementById('tourDots');
  const title=document.getElementById('tourTitle'),text=document.getElementById('tourText'),hint=document.getElementById('tourHint');
  const skipBtn=document.getElementById('tourSkip'),primaryBtn=document.getElementById('tourPrimary'),actionLabel=document.getElementById('tourAction');
  let active=false,busy=false,current=0,snapshot=null,demoId='',baseId='spectrum';
  const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  const paint=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  const label=id=>typeof panelNames!=='undefined'&&panelNames[id]?panelNames[id]:id;
  const clampNum=(v,a,b)=>Math.max(a,Math.min(b,v));

  function stepForBase(){
    const el=document.getElementById(baseId);
    return {kicker:'HELIOS  /  监测卡片',target:()=>el,place:'right',pad:8,title:'监测卡片，点开细看',
      body:'监测页两侧的六张卡片实时显示<b>频谱、热力、响度、相位与声像</b>等读数。点开任意一张，就能在大视图里看清曲线与刻度。',
      hint:['实时监测','点击展开'],primary:'打开这张卡片',action:async()=>{expand(el);await wait(560);return 2}};
  }

  const steps=[
    {hero:true,kicker:'HELIOS  /  初次见面',title:'你好，欢迎使用 Helios',
      body:'一台安静、离线优先的本地音乐播放器。跟着几步，看看怎样把音乐、封面、歌词与实时声学仪表放进同一张桌面。',
      hint:['本地音乐','无需账号','随时可跳过'],primary:'开始认识 Helios'},
    null,
    {kicker:'HELIOS  /  聚焦读数',target:()=>document.getElementById(baseId),place:'auto',pad:8,title:'现在，读数更清楚了',
      body:'这是刚才那张卡片的<b>聚焦视图</b>。标题旁的小箭头可以更换监测项目，方框按钮或 <b>Esc</b> 返回总览。',
      hint:['小箭头 · 更换项目','Esc · 返回'],primary:'选择监测项目',action:async()=>{const b=document.getElementById('config-'+baseId);if(b)b.click();await wait(300);return 3}},
    {kicker:'HELIOS  /  监测项目',target:()=>document.getElementById('dialog'),place:'auto',pad:6,title:'九种监测项目，自由互换',
      body:'每个窗口都能换成实时频谱、立体声波形、热力图、响度、相位、声像等九项。选中的项目会与当前窗口<b>互换位置</b>，并记住你的布局。',
      hint:['九种仪表','点击选择'],primary:'选择「'+label(demoId)+'」',action:async()=>{
        const want=label(demoId),opts=Array.from(document.querySelectorAll('#dialog .opt'));
        const hit=opts.find(b=>b.textContent.trim()===want)||opts.find(b=>b.textContent.includes(want));
        if(hit)hit.click();await wait(820);return 4}},
    {kicker:'HELIOS  /  已切换',target:()=>document.getElementById(demoId),place:'auto',pad:8,title:'「'+label(demoId)+'」已经就位',
      body:'同一个位置，现在展示的是<b>'+label(demoId)+'</b>。引导会暂时借这个窗口做演示，关闭后会恢复你原来的排列。',
      hint:['与当前窗口互换','结束后恢复'],primary:'回到监测页',action:async()=>{expand(null);await wait(540);return 5}},
    {kicker:'HELIOS  /  导入音乐',target:()=>{const s=document.getElementById('standby');if(s&&!s.hidden){const a=s.querySelector('.idleActions');if(a&&a.getBoundingClientRect().width>2)return a}return document.getElementById('open')},place:'bottom',pad:10,title:'从这里开始听歌',
      body:'首次打开还没有播放内容。可以从这里<b>浏览本机曲库、打开单个音频或歌词</b>；也可以把文件直接拖进窗口，或随时使用底栏的文件夹与曲库按钮。',
      hint:['浏览曲库 Ctrl K','打开文件 Ctrl O','拖入文件'],primary:'打开曲库看看',action:async()=>{HeliosLibrary.openLibrary();await wait(900);return 6}},
    {kicker:'HELIOS  /  我的曲库',target:()=>document.querySelector('#libraryPanel .libTools'),place:'bottom',pad:8,title:'我的曲库：本地音乐的家',
      body:'这里读取音乐文件夹与手动打开的文件，可以按<b>曲名、歌手、专辑</b>搜索，也支持 <b>track: / disc: / year:</b> 等条件。点「多选」后能跨搜索批量播放、插播、喜欢、加入歌单或移除。',
      hint:['Ctrl K 搜索','双击播放','Ctrl D 喜欢','多选批量管理'],primary:'看看播放队列',action:async()=>{HeliosLibrary.closeLibrary();await wait(520);openCollection('queue');await wait(640);return 7}},
    {kicker:'HELIOS  /  播放队列',target:()=>document.getElementById('collectionPanel'),place:'left',pad:4,title:'播放队列：接下来听什么',
      body:'曲目旁的「•••」可以选择<b>下一首播放</b>或<b>加入队列</b>；「下一首播放」插到当前曲之后，队尾追加放到最后。右侧箭头调整顺序，多选可批量移除，清空只影响队列，不会删除文件。',
      hint:['下一首播放 · 插队','加入队列 · 队尾','清空不删文件'],primary:'再看看歌单',action:async()=>{setCollectionTab('playlists');await wait(520);return 8}},
    {kicker:'HELIOS  /  歌单与喜欢',target:()=>document.getElementById('collectionPanel'),place:'left',pad:4,title:'我的歌单与喜欢',
      body:'心形按钮把当前歌曲加入<b>「我喜欢的音乐」</b>；自建歌单可新建、重命名、排序并一键播放。歌单只保存本机曲库引用，<b>不复制音频、不上传内容</b>。',
      hint:['本机引用','不复制音频','最多 40 张歌单'],primary:'最后看看界面',action:async()=>{closeCollection();await wait(520);return 9}},
    {hero:false,kicker:'HELIOS  /  准备就绪',target:()=>document.querySelector('nav#views'),place:'bottom',pad:8,title:'三种视图，一套安静的界面',
      body:'顶部或数字键 <b>1 / 2 / 3</b> 切换监测、纯字幕与声像分栏；<b>V</b> 叠加声像，<b>T</b> 切换晨雾/石墨，<b>Space</b> 播放暂停。以后可在 <b>设置 → 首次使用引导</b> 重看这段演示。',
      hint:['1 监测','2 纯字幕','3 声像分栏','V 声像叠影','T 晨雾 / 石墨'],primary:'开始使用 Helios',final:true}
  ];
  steps[1]=stepForBase();
  function applyDemoLabels(){
    const l=label(demoId);
    steps[3].primary='选择「'+l+'」';
    steps[4].title='「'+l+'」已经就位';
    steps[4].body='同一个位置，现在展示的是<b>'+l+'</b>。引导会暂时借这个窗口做演示，关闭后会恢复你原来的排列。';
    steps[4].hint=['与当前窗口互换','结束后恢复'];
  }
  applyDemoLabels();
  steps.forEach(()=>{const d=document.createElement('i');d.className='tourDot';dots.appendChild(d)});

  function readSnap(){try{return JSON.parse(localStorage.getItem(SNAP_KEY)||'null')}catch{return null}}
  function recoverInterrupted(){
    const s=readSnap();if(!s)return;
    try{localStorage.removeItem(SNAP_KEY)}catch{}
    try{
      if(Array.isArray(s.layout)&&s.layout.length===6&&new Set(s.layout).size===6&&s.layout.every(id=>document.getElementById(id))){
        prefs.layout=s.layout.slice();prefs.deck=s.deck&&s.layout.includes(s.deck)?s.deck:s.layout[0];
      }
      if(typeof s.view==='string')prefs.view=s.view;
      save();arrange();showView(prefs.view||'monitor',{instant:true,force:true});
    }catch{}
  }
  function rectOf(el,pad){
    if(!el)return null;
    const r=el.getBoundingClientRect();
    if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth)return null;
    const vw=innerWidth,vh=innerHeight;
    const left=Math.max(4,r.left-pad),top=Math.max(4,r.top-pad),right=Math.min(vw-4,r.right+pad),bottom=Math.min(vh-4,r.bottom+pad);
    let radius=4;try{radius=Math.min(18,Math.max(3,(parseFloat(getComputedStyle(el).borderTopLeftRadius)||0)+pad*.55))}catch{}
    return {left,top,right,bottom,width:right-left,height:bottom-top,radius};
  }
  function moveSpot(rect,animate){
    if(!rect){spot.hidden=true;return}
    const next={left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px',borderRadius:rect.radius+'px'};
    const had=!spot.hidden&&spot.getBoundingClientRect().width>0;
    if(had&&animate&&!reduceMotion()){
      const from={left:spot.style.left,top:spot.style.top,width:spot.style.width,height:spot.style.height,borderRadius:spot.style.borderRadius};
      try{spot.animate([from,next],{duration:470,easing:'cubic-bezier(.22,.85,.2,1)'})}catch{}
    }
    Object.assign(spot.style,next);spot.hidden=false;
  }
  function placeCard(step,rect){
    card.dataset.place='center';arrow.hidden=true;arrow.style.cssText='';
    const vw=innerWidth,vh=innerHeight,cw=card.offsetWidth,ch=card.offsetHeight;
    if(!rect){card.style.left=Math.round((vw-cw)/2)+'px';card.style.top=Math.round((vh-ch)/2)+'px';return}
    const gap=18,margin=12;
    const spaces={right:vw-rect.right-gap-margin,left:rect.left-gap-margin,bottom:vh-rect.bottom-gap-margin,top:rect.top-gap-margin};
    const need={right:cw,left:cw,bottom:ch,top:ch},order=['right','bottom','left','top'];
    let pref=step.place||'auto',side='';
    if(pref!=='auto'&&spaces[pref]>=need[pref])side=pref;
    if(!side){for(const s of order)if(spaces[s]>=need[s]){side=s;break}}
    if(!side){let best=-Infinity;for(const s of order){const score=spaces[s]/need[s];if(score>best){best=score;side=s}}}
    let x,y;
    if(side==='right'){x=rect.right+gap;y=rect.top+(rect.height-ch)/2}
    else if(side==='left'){x=rect.left-gap-cw;y=rect.top+(rect.height-ch)/2}
    else if(side==='bottom'){x=rect.left+(rect.width-cw)/2;y=rect.bottom+gap}
    else{x=rect.left+(rect.width-cw)/2;y=rect.top-gap-ch}
    x=clampNum(x,margin,Math.max(margin,vw-cw-margin));y=clampNum(y,margin,Math.max(margin,vh-ch-margin));
    card.style.left=Math.round(x)+'px';card.style.top=Math.round(y)+'px';card.dataset.place=side;
    arrow.hidden=false;
    if(side==='right'||side==='left'){
      arrow.style.top=Math.round(clampNum(rect.top+rect.height/2-y,24,ch-24))+'px';
      if(side==='right')arrow.style.left='0px';else arrow.style.right='0px';
    }else{
      arrow.style.left=Math.round(clampNum(rect.left+rect.width/2-x,24,cw-24))+'px';
      if(side==='bottom')arrow.style.top='0px';else arrow.style.bottom='0px';
    }
  }
  function targetFor(step){
    try{return typeof step.target==='function'?step.target():(step.target?document.querySelector(step.target):null)}catch{return null}
  }
  async function go(index){
    if(!active)return;
    current=index;const step=steps[index];if(!step)return;
    card.classList.toggle('tour-welcome',!!step.hero);hero.hidden=!step.hero;
    kicker.textContent=step.kicker||'HELIOS  /  快速上手';count.textContent=String(index+1).padStart(2,'0')+' / '+String(steps.length).padStart(2,'0');
    Array.from(dots.children).forEach((d,i)=>{d.className='tourDot'+(i===index?' is-active':i<index?' is-done':'')});
    title.textContent=step.title;text.innerHTML=step.body;
    hint.replaceChildren();(step.hint||[]).forEach(s=>{const c=document.createElement('span');c.textContent=s;hint.appendChild(c)});hint.hidden=!step.hint||!step.hint.length;
    actionLabel.textContent=step.primary||'下一步';skipBtn.hidden=!!step.final;primaryBtn.disabled=false;primaryBtn.classList.remove('is-busy');
    await paint();
    const el=targetFor(step),rect=el?rectOf(el,step.pad==null?8:step.pad):null;
    veil.hidden=!!rect;moveSpot(rect,index!==0);
    placeCard(step,rect);
    if(!reduceMotion())try{card.animate([{opacity:0,translate:'0 9px',scale:'.985'},{opacity:1,translate:'0 0',scale:'1'}],{duration:360,easing:'cubic-bezier(.19,.9,.22,1)'})}catch{}
    try{primaryBtn.focus({preventScroll:true})}catch{}
  }
  async function nextScene(){
    if(!active)return;
    const step=steps[current];if(!step)return;
    if(step.final){await finish('done');return}
    if(!step.action){await go(current+1);return}
    if(busy)return;
    busy=true;primaryBtn.disabled=true;primaryBtn.classList.add('is-busy');
    let dest=current+1;
    try{const r=await step.action();if(typeof r==='number')dest=r}catch(err){console.warn('Helios tour',err)}
    busy=false;
    if(active)await go(dest);
  }
  async function restoreScene(){
    const s=snapshot;if(!s)return;
    try{closeMenu(true)}catch{}
    try{if(aurPlaylist.open)closeCollection(true)}catch{}
    try{if(typeof HeliosLibrary!=='undefined'&&HeliosLibrary.state.open)HeliosLibrary.closeLibrary(true)}catch{}
    try{if(document.body.classList.contains('field-expanded'))expandField(false,true)}catch{}
    try{if(selectedPanel)expand(null,true)}catch{}
    try{prefs.layout=s.layout.slice();prefs.deck=s.deck;save();arrange()}catch{}
    try{showView(s.view||'monitor',{instant:true,force:true})}catch{}
    try{if(s.expanded&&document.getElementById(s.expanded)&&(view==='monitor'||view==='stage'))expand(document.getElementById(s.expanded))}catch{}
    try{if(s.fieldExpanded&&view==='stage')expandField(true)}catch{}
    try{if(s.collectionOpen)openCollection(s.collectionTab||'queue')}catch{}
    try{if(s.libraryOpen&&typeof HeliosLibrary!=='undefined')HeliosLibrary.openLibrary()}catch{}
    try{localStorage.removeItem(SNAP_KEY)}catch{}
    snapshot=null;
  }
  async function finish(reason){
    if(!active)return;
    active=false;busy=false;
    const s=snapshot;
    try{localStorage.setItem(DONE_KEY,'done')}catch{}
    await restoreScene();
    root.classList.add('tour-leaving');card.classList.add('tour-finishing');
    if(!reduceMotion())try{await root.animate([{opacity:1},{opacity:0}],{duration:280,easing:'ease-out',fill:'forwards'}).finished}catch{}
    root.hidden=true;root.classList.remove('tour-leaving');card.classList.remove('tour-finishing');
    root.getAnimations().forEach(a=>a.cancel());
    root.style.opacity='1';
    try{if(s&&s.focus&&document.contains(s.focus)&&typeof s.focus.focus==='function')s.focus.focus({preventScroll:true})}catch{}
  }
  async function begin(manual){
    if(active)return;
    if(manual){try{closeMenu(true)}catch{}}
    await paint();
    const currentFocus=document.activeElement&&document.activeElement!==document.body?document.activeElement:null;
    snapshot={view:typeof view==='string'&&view?view:(prefs.view||'monitor'),library:!!(typeof HeliosLibrary!=='undefined'&&HeliosLibrary.state.open),collection:!!(typeof aurPlaylist!=='undefined'&&aurPlaylist.open),collectionTab:typeof aurPlaylist!=='undefined'?aurPlaylist.tab:'queue',layout:prefs.layout.slice(),deck:prefs.deck,expanded:selectedPanel?selectedPanel.id:'',fieldExpanded:document.body.classList.contains('field-expanded'),focus:currentFocus};
    try{localStorage.setItem(SNAP_KEY,JSON.stringify({layout:snapshot.layout,deck:snapshot.deck,view:snapshot.view}))}catch{}
    active=true;busy=false;root.hidden=false;root.style.opacity='1';card.hidden=false;card.classList.remove('tour-finishing');root.classList.remove('tour-leaving');
    // First-run means first display, not first successful completion. Claim
    // the automatic showing before the user can close the window mid-tour;
    // otherwise closing without clicking Skip/Finish would replay it forever.
    // Manual replays from Settings never enter this branch.
    if(!manual){try{localStorage.setItem(DONE_KEY,'done')}catch{}}
    baseId=snapshot.layout.includes(snapshot.deck)?snapshot.deck:snapshot.layout[0];
    demoId=['stereo','trend','detail','heat','wave','loudness','phase','bands'].find(id=>!snapshot.layout.includes(id))||'heat';
    applyDemoLabels();
    steps[1]=stepForBase();
    root.getAnimations().forEach(a=>a.cancel());card.getAnimations().forEach(a=>a.cancel());
    try{closeMenu(true)}catch{}
    try{if(aurPlaylist.open)closeCollection(true)}catch{}
    try{if(typeof HeliosLibrary!=='undefined'&&HeliosLibrary.state.open)HeliosLibrary.closeLibrary(true)}catch{}
    try{if(document.body.classList.contains('field-expanded'))expandField(false,true)}catch{}
    try{if(selectedPanel)expand(null,true)}catch{}
    try{showView('monitor',{instant:true,force:true})}catch{}
    if(!reduceMotion())try{root.animate([{opacity:0},{opacity:1}],{duration:340,easing:'ease-out'})}catch{}
    await go(0);
  }

  primaryBtn.addEventListener('click',e=>{e.preventDefault();nextScene()});
  skipBtn.addEventListener('click',()=>finish('skipped'));
  ['pointerdown','mousedown','click','dblclick','contextmenu','wheel','touchstart'].forEach(ev=>root.addEventListener(ev,e=>e.stopPropagation()));
  window.addEventListener('keydown',e=>{
    if(!active)return;
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();finish('skipped');return}
    if(e.key==='Tab'){
      e.preventDefault();const order=[skipBtn,primaryBtn].filter(b=>!b.hidden&&!b.disabled);
      if(!order.length)return;const at=order.indexOf(document.activeElement),dir=e.shiftKey?-1:1;
      order[(at+dir+order.length)%order.length].focus({preventScroll:true});return;
    }
    if(e.target===card&&(e.key==='Enter'||e.key===' ')){e.preventDefault();nextScene()}
  },true);
  window.addEventListener('resize',()=>{if(!active)return;const step=steps[current],el=targetFor(step),rect=el?rectOf(el,step.pad==null?8:step.pad):null;veil.hidden=!!rect;moveSpot(rect,false);placeCard(step,rect)});
  window.addEventListener('pagehide',()=>{if(active&&snapshot){try{prefs.layout=snapshot.layout.slice();prefs.deck=snapshot.deck;prefs.view=snapshot.view;save()}catch{}}});

  // Automatic showing is a one-shot grant per profile. Keep it separate from
  // start() so the Settings replay control can always open the guide again.
  let autoStarting=false;
  async function startAutomatic(){
    if(active||autoStarting)return false;
    let seen=false;try{seen=localStorage.getItem(DONE_KEY)==='done'}catch{}
    if(seen)return false;
    autoStarting=true;
    try{await begin(false);return active}finally{autoStarting=false}
  }
  window.HeliosTour={start(){begin(true)},startAutomatic,finish(){return finish('completed')},get active(){return active},get step(){return current}};
  recoverInterrupted();
  if(!window.__HELIOS_QA__){
    let tries=0;
    const ready=()=>{
      let seen=false;try{seen=localStorage.getItem(DONE_KEY)==='done'}catch{}
      if(active||seen)return;
      const restoring=typeof aurRestoringSession!=='undefined'&&aurRestoringSession;
      if((restoring||tries<4)&&tries<100){tries++;setTimeout(ready,220);return}
      startAutomatic().catch(()=>{});
    };
    setTimeout(ready,850);
  }
})();
