const text=(v,max,required=true)=>{if(v==null&&!required)return '';if(typeof v!=='string'||v.trim().length>max||(required&&!v.trim()))throw new Error('INVALID');return v.trim()};
function time(date,clock){if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||typeof clock!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(clock))throw new Error('INVALID');const at=Date.parse(date+'T'+clock+':00+08:00');if(!Number.isFinite(at)||new Date(at+8*3600000).toISOString().slice(0,16)!==date+'T'+clock)throw new Error('INVALID');return at}
function location(v){if(v==null)return null;if(typeof v!=='object'||v.crs!=='GCJ02'||!Number.isFinite(v.latitude)||!Number.isFinite(v.longitude)||Math.abs(v.latitude)>90||Math.abs(v.longitude)>180)throw new Error('INVALID');return {latitude:v.latitude,longitude:v.longitude,crs:'GCJ02',name:text(v.name,100,false),address:text(v.address,200,false)}}
function normalize(e){
 const expiryDays=e.expiryDays===undefined?0:e.expiryDays;if(![0,3,7,30].includes(expiryDays))throw new Error('INVALID');
 const s=e.structured;if(s==null){if(e.category==='找搭子'||e.privateLost!=null)throw new Error('INVALID');return {structured:null,privateLost:null,expiryDays}}
 if(typeof s!=='object'||Array.isArray(s))throw new Error('INVALID');
 if(s.type==='buddy'){
  if(e.category!=='找搭子'||e.privateLost!=null||!['自习','吃饭','运动','出游','其他'].includes(s.activity)||!Number.isInteger(s.people)||s.people<1||s.people>50)throw new Error('INVALID');
  const at=time(s.date,s.time);if(!Number.isFinite(s.deadline)||s.deadline<0||s.deadline>at)throw new Error('INVALID');
  const deadlineLabel=new Date(s.deadline+8*3600000).toISOString().slice(0,16).replace('T',' ');if(s.deadline%60000)throw new Error('INVALID');
  return {structured:{type:'buddy',activity:s.activity,date:s.date,time:s.time,place:text(s.place,100),people:s.people,deadline:s.deadline,deadlineLabel,location:location(s.location)},privateLost:null,expiryDays};
 }
 if(s.type==='lost'){
  if(e.category!=='校园互助'||!['found','missing'].includes(s.mode))throw new Error('INVALID');time(s.date,s.time);
  const privateLost={clue:text(e.privateLost&&e.privateLost.clue,500,s.mode==='found'),contact:text(e.privateLost&&e.privateLost.contact,80,false)};
  if(s.mode==='found'&&[e.text,s.item,s.place,s.handover,s.location&&s.location.name,s.location&&s.location.address].some(v=>typeof v==='string'&&v.includes(privateLost.clue)))throw new Error('PRIVATE_CLUE_PUBLIC');
  return {structured:{type:'lost',mode:s.mode,item:text(s.item,80),date:s.date,time:s.time,place:text(s.place,100),handover:text(s.handover,200,false),location:location(s.location)},privateLost,expiryDays};
 }
 throw new Error('INVALID');
}
function timely(v,now){if(!v.structured)return;const s=v.structured,at=time(s.date,s.time);if(s.type==='buddy'&&(at<=now||s.deadline<=now)||s.type==='lost'&&at>now)throw new Error('INVALID')}
const same=(post,value)=>JSON.stringify(post.structured||null)===JSON.stringify(value.structured)&&JSON.stringify(post.privateLost||null)===JSON.stringify(value.privateLost)&&(post.expiryDays||0)===value.expiryDays;
function content(item){return item.text+(item.structured?'\n'+JSON.stringify(item.structured):'')}
const recommendable=(p,now)=>!p.resolved&&(!p.expiresAt||p.expiresAt>now)&&(!p.structured||p.structured.type!=='buddy'||p.structured.deadline>now);
module.exports={location,normalize,timely,same,content,recommendable,time};
