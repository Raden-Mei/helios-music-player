let selectedPanel=null,folded=false;
const viewOrder=['monitor','lyrics','stage'];
const viewAlias={home:'monitor',reading:'lyrics',field:'monitor',veil:'monitor'};
const panelNames={spectrum:'实时频谱',wave:'立体声波形',heat:'频谱热力图',loudness:'响度与电平',phase:'相位示波器',bands:'频段能量',stereo:'分频声像',trend:'响度历史',detail:'信号统计'};
const panels=Object.keys(panelNames);

function initPanels(){
  if(!Array.isArray(prefs.layout)||new Set(prefs.layout).size!==6||prefs.layout.some(s=>!panels.includes(s)))prefs.layout=DEFAULT.layout.slice();
  if(!prefs.layout.includes(prefs.deck))prefs.deck=prefs.layout[0];
  all('article').forEach((el,i)=>{
    let head=el.querySelector('.heading'),name=el.querySelector('h2');
    name.lastChild.textContent=panelNames[el.id];
    let selector=node('button',svg('down'),'config',head);
    selector.id='config-'+el.id;name.after(selector);selector.title='切换监测项目';
    selector.onclick=()=>openMenu(selector.id,194,()=>{
      node('small','选择监测项目　·　与当前窗口互换');
      for(let [id,label] of Object.entries(panelNames)){
        const b=opt(label,id===el.id,()=>{
          if(id===el.id)return;
          let index=prefs.layout.indexOf(el.id),other=prefs.layout.indexOf(id),next=prefs.layout.slice();
          if(other!==-1)next[other]=el.id;
          next[index]=id;prefs.layout=next;
          if(prefs.deck===el.id)prefs.deck=id;
          save();
          let was=!!selectedPanel;expand(null);arrange();
          if(was)expand($(id));else pulsePanel($(id));
          toast('监测窗口已切换为「'+label+'」');
        },$(id).querySelector('h2 svg').dataset.i);
      }
    });
    let b=node('button',svg('expand'),'icon expand',head);
    b.title='聚焦监测窗口';b.onclick=()=>expand(el);
    // The same floating glass card carries its own window index, so the split
    // view never needs a detached toolbar.  ‹ 01/06 › sits beside the title.
    const pager=document.createElement('span');pager.className='deckPager';
    pager.innerHTML='<button type="button" class="pagerArrow pagerPrev" title="上一个监测窗口 · Page Up" aria-label="上一个监测窗口">'+svg('prev')+'</button>'+
      '<button type="button" class="pagerPick" title="选择监测窗口"><span class="pagerCode"></span><span class="pagerIdx"></span></button>'+
      '<button type="button" class="pagerArrow pagerNext" title="下一个监测窗口 · Page Down" aria-label="下一个监测窗口">'+svg('next')+'</button>';
    selector.after(pager);
    pager.querySelector('.pagerPrev').onclick=e=>{e.stopPropagation();cycleDeck(-1)};
    pager.querySelector('.pagerNext').onclick=e=>{e.stopPropagation();cycleDeck(1)};
    const pick=pager.querySelector('.pagerPick');pick.id='deckPick'+el.id;
    pick.onclick=e=>{e.stopPropagation();openMenu(pick.id,240,()=>{
      node('small','监测窗口　·　Page Up / Down 切换');
      for(const id of prefs.layout){
        const row=node('button','<b class="deckMenuCode">'+$(id).dataset.slot+'</b><span>'+esc(panelNames[id])+'</span>'+(prefs.deck===id?svg('check'):''),'opt'+(prefs.deck===id?' selected':''));
        row.title=panelNames[id];row.onclick=()=>{closeMenu();setDeck(id)};
      }
    })};
    el.addEventListener('click',ev=>{if(!ev.target.closest('button')&&(!selectedPanel||ev.target.closest('h2')))expand(el)});
    el.onpointerleave=()=>el.classList.remove('over');
    el.onpointerenter=()=>{el.classList.add('over')};
    el.tabIndex=0;el.onkeydown=e=>{if(e.target===el&&e.key==='Enter')expand(el)};
  });
  all('[data-go]').forEach(b=>b.onclick=()=>showView(b.dataset.go));
  $('shade').onclick=()=>{if(document.body.classList.contains('field-expanded'))expandField(false);else expand(null)};
  arrange();
}
function normalizeView(name){name=viewAlias[name]||name;return viewOrder.includes(name)?name:'monitor'}
function cycleView(dir=1){
  let i=viewOrder.indexOf(requestedPage());return showView(viewOrder[(i+(dir||1)+viewOrder.length)%viewOrder.length]);
}
function arrange(){
  if(!prefs.layout.includes(prefs.deck))prefs.deck=prefs.layout[0];
  all('article').forEach(el=>{
    let n=prefs.layout.indexOf(el.id),active=n>=0&&(view==='stage'?el.id===prefs.deck:true);
    el.hidden=!active;el.setAttribute('aria-label',panelNames[el.id]);el.setAttribute('aria-hidden',String(!active));
    if(n<0)return;
    el.dataset.slot=(n<3?'A':'B')+'0'+(n%3+1);el.dataset.position=String(n+1);el.dataset.side=n<3?'left':'right';
    el.style.setProperty('--row',n%3-1);el.style.setProperty('--side',n<3?-1:1);
  });
  updateDeckBar();dirty=true;
}
function updateDeckBar(){
  if(!prefs.deck||!$(prefs.deck))return;
  const n=prefs.layout.indexOf(prefs.deck),idx=String(n+1).padStart(2,'0')+' / '+String(prefs.layout.length).padStart(2,'0');
  all('.deckPager').forEach(p=>{
    p.querySelector('.pagerCode').textContent=$(prefs.deck).dataset.slot||'A01';
    p.querySelector('.pagerIdx').textContent=idx;
    p.querySelector('.pagerPick').title='监测窗口 '+panelNames[prefs.deck]+' · '+idx+' · 点击选择';
  });
}
function setDeck(id,instant=false){
  if(pageMotion)settleSurface();
  if(!prefs.layout.includes(id)||!$(id))return;
  const old=prefs.deck;if(old===id)return;
  const oi=prefs.layout.indexOf(old),ni=prefs.layout.indexOf(id),dir=ni>=oi?1:-1;
  if(selectedPanel)expand(null);
  closeMenu(true);prefs.deck=id;save();arrange();
  const el=$(id);if(!instant&&!reduceMotion()){
    el.animate([{opacity:.35,translate:'0 '+(dir>0?8:-8)+'px'},{opacity:1,translate:'0 0'}],{duration:320,easing:'cubic-bezier(.33,1,.68,1)'});
  }
  dirty=true;
}
function cycleDeck(dir=1){
  if(view!=='stage'||!prefs.layout.length||document.body.classList.contains('field-expanded'))return;
  let n=prefs.layout.indexOf(prefs.deck);return setDeck(prefs.layout[(n+dir+prefs.layout.length)%prefs.layout.length]);
}
function showView(name,opts={}){
  name=normalizeView(name);
  const instant=!!opts.instant||reduceMotion()||!document.body.classList.contains('mounted');
  if(!instant&&!opts.force&&pageMotion?.value===name)return;
  const origin=measureLane();
  const interrupted=!!pageMotion;
  settleSurface('page');
  if(name===view&&!opts.force){
    if(anchor)closeMenu();
    if(selectedPanel)expand(null);
    if(document.body.classList.contains('field-expanded'))expandField(false);
    syncViewChrome();if(interrupted&&!instant)returnLane(origin);return;
  }
  closeMenu(true);if(selectedPanel)expand(null,true);
  if(document.body.classList.contains('field-expanded'))expandField(false,true);
  for(const el of all('article,#fieldLayer')){
    el.classList.remove('over');
    for(const a of el.getAnimations())if(!(a instanceof CSSTransition))a.cancel();
  }
  const old=view;
  if(name==='lyrics'&&old!=='lyrics')readerOrigin=old;
  pointer={};$('tip').hidden=true;
  const apply=()=>{
    view=name;folded=name==='lyrics';prefs.view=name;save();
    document.body.dataset.view=name;document.body.classList.toggle('folded',folded);
    const panelView=name==='monitor'||name==='stage';
    $('dashboard').inert=!panelView;$('lyrics').inert=false;
    document.body.classList.toggle('overlay-on',name==='monitor'&&!!prefs.overlay);
    if(typeof syncOverlayChrome==='function')syncOverlayChrome();
    $('fieldLayer').setAttribute('aria-hidden',String(!(name==='stage'||(name==='monitor'&&prefs.overlay))));
    arrange();
    if(name==='lyrics'&&!hasCaptions()&&!opts.instant)$('cc').click();
    if(name==='lyrics'&&hasCaptions())subsOn=true;
    fieldView.hover=fieldView.pinned=-1;fieldView.dirty=true;fieldView.w=0;fieldPinText();
    if(name==='stage')fieldHud();
    syncViewChrome();layoutStage();dirty=true;
  };
  if(instant||old===name){apply();return}
  beginPageMotion(old,name,apply,origin,interrupted);
}
function syncViewChrome(active=view){
  $('views').style.setProperty('--i',viewOrder.indexOf(active));
  all('[data-go]').forEach(b=>{const on=normalizeView(b.dataset.go)===active;b.classList.toggle('active',on);b.setAttribute('aria-pressed',String(on))});
}
function expand(article,instant=false){
  if(!instant&&pageMotion)settleSurface();
  let was=selectedPanel,el=article===selectedPanel?null:article;
  if(was===el)return;
  if(document.body.classList.contains('field-expanded'))expandField(false);
  if(el&&prefs.deck!==el.id){prefs.deck=el.id;if(!prefs.layout.includes(el.id))prefs.layout[0]=el.id;arrange()}
  pointer={};$('tip').hidden=true;closeMenu();
  let from=(el||was).getBoundingClientRect();
  if(was){
    was.getAnimations().forEach(a=>a.cancel());
    if(was.contains(document.activeElement))document.activeElement.blur();
    was.classList.remove('zoom','over');
    let b=was.querySelector('.expand');b.innerHTML=svg('expand');b.title='聚焦监测窗口';
  }
  selectedPanel=el;$('lyrics').inert=!!el;updateArchive(el);
  document.body.classList.toggle('expanded',!!el);
  for(const item of all('article'))item.inert=!!el&&item!==el;
  if(el){
    el.classList.add('zoom');let b=el.querySelector('.expand');b.innerHTML=svg('shrink');b.title='返回监测 · Esc';
    el.getAnimations().forEach(a=>a.cancel());
  }
  fieldView.dirty=true;
  if(instant){dirty=true;return}
  if(was&&el){
    if(!reduceMotion())el.animate([{opacity:.24,transform:'translateY(6%) rotateX(5deg)',filter:'blur(6px)'},{opacity:1,transform:'none',filter:'none'}],{duration:350,easing:'cubic-bezier(.17,.8,.2,1)'});
    dirty=true;return;
  }
  if(!reduceMotion()&&from.width>0&&from.height>0){
    let target=el||was,to=target.getBoundingClientRect(),end=getComputedStyle(target).transform;
    if(!to.width||!to.height){dirty=true;return}
    let dx=from.left+from.width/2-to.left-to.width/2,dy=from.top+from.height/2-to.top-to.height/2;
    if(el)target.animate([{transform:'translate('+dx+'px,'+dy+'px) perspective(1200px) rotateY('+(el.dataset.side==='left'?23:-23)+'deg) scale('+from.width/to.width+','+from.height/to.height+')',opacity:.85},{transform:'translate(0,0) perspective(1200px) rotateY(0deg) scale(1,1)',opacity:1}],{duration:410,easing:'cubic-bezier(.21,.82,.24,1)'});
    else{
      const w=target.offsetWidth,h=target.offsetHeight;
      target.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+from.width/w+','+from.height/h+')',opacity:.45},{transform:end,opacity:1}],{duration:325,easing:'cubic-bezier(.24,.75,.29,1)'});
    }
  }
  dirty=true;
}
