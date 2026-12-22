// Local-only interface for Cheng. Dates are inclusive ISO calendar dates.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const tones = ['research','project','life','love','gray'];
function dateKey(day) {
  if (typeof day !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(day) ||
      new Date(day + 'T12:00:00Z').toISOString().slice(0,10) !== day) throw Error('日期无效');
  return day;
}
function check(note) {
  if (!note || !tones.includes(note.tone) || !/^\p{Script=Han}$/u.test(note.mark) ||
      (note.heart !== undefined && (typeof note.heart !== 'boolean' || (note.heart && note.tone !== 'love'))))
    throw Error('请指定有效底色与一个汉字；爱心仅用于恋爱色');
  if (note.cellLabel !== undefined &&
      (typeof note.cellLabel !== 'string' || !/^\p{Script=Han}$/u.test(note.cellLabel)))
    throw Error('日格文字须为一个汉字');
  const checked = {tone:note.tone,mark:note.mark,heart:!!note.heart};
  if (note.cellLabel !== undefined) checked.cellLabel = note.cellLabel;
  return checked;
}
function read(dir) {
  const file=path.join(dir,'calendar-notes-v1.json');
  if (!fs.existsSync(file)) return {};
  const stat=fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size>1_000_000) throw Error('月历标注文件无效');
  const doc=JSON.parse(fs.readFileSync(file,'utf8'));
  if(doc.version!==1 || !doc.days || typeof doc.days!=='object' || Array.isArray(doc.days))throw Error('月历标注格式无效');
  for(const [day,note] of Object.entries(doc.days)){dateKey(day);check(note);}
  return doc.days;
}
function update(dir,start,end,note) {
  dateKey(start);dateKey(end);
  const days=(Date.parse(end)-Date.parse(start))/86400000;
  if(days<0 || days>366)throw Error('日期范围须在一年以内');
  if(note!==null)note=check(note);
  const changes=Array.from({length:days+1},(_,i)=>[
    new Date(Date.parse(start)+86400000*i).toISOString().slice(0,10),note
  ]);
  writeChanges(dir,changes);
}
function setTrip(dir,start,place) {
  dateKey(start);
  if(typeof place!=='string' || !/^\p{Script=Han}{2}$/u.test(place))
    throw Error('请提供两字地名或两字简称');
  const end=dateKey(new Date(Date.parse(start)+86400000).toISOString().slice(0,10));
  const changes=[...place].map((cellLabel,i)=>[
    i===0 ? start : end,check({tone:'love',mark:'游',heart:true,cellLabel})
  ]);
  writeChanges(dir,changes);
}
function writeChanges(dir,changes) {
  const file=path.join(dir,'calendar-notes-v1.json'), lock=file+'.lock', temp=file+'.'+crypto.randomUUID()+'.tmp';
  const fd=fs.openSync(lock,'wx');
  try {
    const entries=read(dir);
    for(const [day,note] of changes){
      if(note)entries[day]=note;else delete entries[day];
    }
    fs.writeFileSync(temp,JSON.stringify({version:1,days:entries}),'utf8');fs.renameSync(temp,file);
  }finally{fs.rmSync(temp,{force:true});fs.closeSync(fd);fs.unlinkSync(lock);}
}
module.exports={read,update,setTrip};
if(require.main===module){
  try{
    const [op,start,end,tone,mark,shape,cellLabel]=process.argv.slice(2);
    const dir=process.env.POMATEZ_PROFILE || path.join(process.env.APPDATA,'pomatez-focus');
    if(op==='list')console.log(JSON.stringify(read(dir)));
    else if(op==='trip')setTrip(dir,start,end);
    else if(op==='clear')update(dir,start,end,null);
    else if(op==='set')update(dir,start,end,{tone,mark,heart:shape==='heart',cellLabel});
    else throw Error('list | trip START 两字地名 | set START END research|project|life|love|gray 单字 [heart|square] [日格单字] | clear START END');
  }catch(e){console.error(e.message);process.exitCode=1;}
}
