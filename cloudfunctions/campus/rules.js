const DAY=86400000;
function bjDay(t){return new Date(t+8*3600000).toISOString().slice(0,10)}
function quota(user,target,kind,now=Date.now()){
 if(!user.school)return {ok:false,message:'请先绑定所属学校'};
 if(!user.verifiedAt||now>=user.verifiedAt+104*DAY)return {ok:false,message:'请先完成校内复验'};
 if(user.day&&user.day>bjDay(now))return {ok:false,message:'日期已更新，请重新提交'};
 const foreign=user.school!==target;
 if(kind==='post'&&foreign&&user.lastForeignPost&&now<user.lastForeignPost+14*DAY)return {ok:false,message:'外校发帖额度已用完，下次可发：'+new Date(user.lastForeignPost+14*DAY).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})};
 const key=(foreign?'foreign':'local')+(kind==='post'?'Post':'Comment');
 const used=user.day===bjDay(now)?(user.counts[key]||0):0;
 const limit=foreign?(kind==='post'?1:1):(kind==='post'?3:30);
 if(!(foreign&&kind==='post')&&used>=limit)return {ok:false,message:foreign?'外校今日评论额度已用完':'今日发言额度已用完'};
 return {ok:true,foreign,key,day:bjDay(now)};
}
function consume(user,q,kind,now=Date.now()){
 if(user.day!==q.day){user.day=q.day;user.counts={}};
 user.counts[q.key]=(user.counts[q.key]||0)+1;
 if(q.foreign&&kind==='post')user.lastForeignPost=now;
 return user;
}
if(typeof module!=='undefined')module.exports={DAY,bjDay,quota,consume};
