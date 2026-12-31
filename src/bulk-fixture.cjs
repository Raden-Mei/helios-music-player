// Isolated, silent PCM fixtures for the desktop library QA suite.
const fs=require('fs'),path=require('path'),dir=path.join(__dirname,'build','qa-bulk');
const wav=Buffer.alloc(124,128);wav.write('RIFF');wav.writeUInt32LE(116,4);wav.write('WAVEfmt ',8);
wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);
wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34);wav.write('data',36);wav.writeUInt32LE(80,40);
function sample(f){
 const target=path.join(dir,f);if(!fs.existsSync(target)){fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,wav,{flag:'wx'});fs.utimesSync(target,1705000000,1705000000)}
}
for(let i=0;i<5997;i++)sample('组别'+(i%12)+'/Wave Study '+String(i).padStart(4,'0')+'.wav');
sample('组别1/Café 月光.wav');sample('组别3/同名.wav');sample('组别8/同名.wav');
console.log('6000 silent files under '+dir);
