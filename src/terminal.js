function initTerminal(){

  // Keyboard equivalents support fast comparisons without opening a menu.
  window.addEventListener('keydown',ev=>{
    if(ev.defaultPrevented||ev.isComposing||aurPlaylist.open||window.HeliosLibrary?.state.open||anchor)return;
    if(ev.altKey||ev.ctrlKey||ev.metaKey||ev.repeat||ev.target.matches?.('input,textarea'))return;
    if(selectedPanel&&['PageUp','PageDown'].includes(ev.code)){
      ev.preventDefault();
      const n=prefs.layout.indexOf(selectedPanel.id),dir=ev.code==='PageUp'?-1:1;
      const next=$(prefs.layout[(n+6+dir)%6]);expand(next);
      next.focus({preventScroll:true});
    }
  });
  for(const b of document.querySelectorAll('button.icon[title],.config[title]'))b.setAttribute('aria-label',b.title);
  for(const h of document.querySelectorAll('.heading h2'))h.title='单击聚焦，Page Up / Page Down 切换监测屏';
  initFeedback();
  requestAnimationFrame(()=>document.body.classList.add('mounted'));
}


const sectionCodes={spectrum:'FFT',wave:'WAVE',heat:'SPEC',loudness:'LUFS',phase:'PHASE',bands:'BAND',stereo:'L / R',trend:'TIME',detail:'DATA'};
function updateArchive(el){
  const rail=$('fileRail');rail.hidden=!el;
  if(!el)return;
  const i=prefs.layout.indexOf(el.id);
  put('fileType',sectionCodes[el.id]);
  rail.style.setProperty('--pick',i);
  const list=$('fileList');list.replaceChildren();
  for(const id of prefs.layout){
    const button=node('button','','',list);
    button.innerHTML='<b>'+$(id).dataset.slot+'</b> '+panelNames[id];
    button.classList.toggle('current',id===el.id);
    button.onclick=()=>{if(el!==$(id))expand($(id));else expand(null)};
  }
  if(!reduceMotion())$('fileType').animate([{opacity:0,filter:'blur(9px)',transform:'translateX(24%)'},{opacity:1,filter:'none',transform:'none'}],{duration:310,easing:'ease-out'});
}
function buildSelector(){
  for(const [i,btn] of [...menu.querySelectorAll('.opt')].entries()){
    const id=panels[i];
    btn.style.setProperty('--delay',Math.abs(4-i)*25+'ms');
    btn.setAttribute('data-code',sectionCodes[id]);
    btn.setAttribute('data-num',$(id).hidden?'—':$(id).dataset.slot);
  }
}
