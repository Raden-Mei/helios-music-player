const lightInk={grid:'#1c1c1c14',text:'#6c6c6c',mint:'#202020',violet:'#787878',blue:'#595959',white:'#1d1d1d',amber:'#969696'};
const darkInk={grid:'#ffffff14',text:'#b7b8ba',mint:'#e3e3e3',violet:'#a8a8a8',blue:'#c9c9c9',white:'#e9e9e9',amber:'#868686'};
const nightHeat=heatLUT.map((_,i)=>{
  const stops=[[31,32,33],[43,44,45],[61,62,63],[93,94,95],[136,137,138],[187,188,189],[221,222,223],[244,244,244]];
  const a=i/255*(stops.length-1),j=Math.min(Math.floor(a),stops.length-2),f=a-j;
  return [0,1,2].map(k=>Math.round(stops[j][k]*(1-f)+stops[j+1][k]*f));
});
function applyAppearance(){
  const dark=prefs.dark;
  document.body.classList.toggle('night',dark);
  Object.assign(C,dark?darkInk:lightInk);
  if(mode!=='file')artwork();else if(!queue[current]?._aurMeta?.hasCover)renderTrackCover(queue[current]);
  dirty=true;layoutStage();
  $('theme').innerHTML=svg(dark?'sun':'moon');$('theme').title=(dark?'切换浅色「晨雾」':'切换深色「石墨」')+'  T';
  $('theme').setAttribute('aria-label',$('theme').title);
  if(document.body.classList.contains('mounted')&&!reduceMotion()&&!document.documentElement.classList.contains('theme-vt'))
    $('stage').animate([{opacity:.28},{opacity:1}],{duration:365,easing:'ease-out'});
}
