function artwork(label='H'){
  const cv=$('cover'),c=cv.getContext('2d'),s=cv.width;
  c.save();c.fillStyle=prefs.dark?'#e6e6e5':'#1e1e1f';c.fillRect(0,0,s,s);
  c.fillStyle=prefs.dark?'#1e1e1f':'#f5f5f4';c.textAlign='center';c.textBaseline='middle';
  c.font='600 '+Math.round(s*.53)+'px "Segoe UI","Microsoft YaHei UI",sans-serif';
  c.fillText(Array.from(String(label).trim())[0]?.toUpperCase()||'H',s/2,s*.49,s*.8);c.restore();
}
