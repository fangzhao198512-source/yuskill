const crypto=require('node:crypto'),rules=require('./rules'),shares=require('./shares');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function state(post,record,uid,now){
 const s=post.structured,at=Date.parse(s.date+'T'+s.time+':00+08:00'),count=post.buddyCount||0,joined=!!record&&record.status==='joined';
 let reason='';if(post.resolved)reason='作者已结束招募';else if(post.expiresAt&&post.expiresAt<=now)reason='帖子已到期';else if(!Number.isFinite(at)||at<=now)reason='活动已开始或时间不可用';else if(!Number.isFinite(s.deadline)||s.deadline<=now)reason='报名已截止';else if(count>=s.people)reason='名额已满';
 return {count,remaining:Math.max(0,s.people-count),joined,cancelled:!!record&&record.status==='cancelled',revision:record&&record.revision||0,lastRequestId:record&&record.lastRequestId||'',canJoin:post.authorId!==uid&&!joined&&!reason,canLeave:post.authorId!==uid&&joined&&Number.isFinite(at)&&at>now,reason,participants:[]};
}
async function handle(e,c){
 if(!['buddyStatus','joinBuddy','leaveBuddy'].includes(e.action))return null;
 const {db,uid,now,get,optional,clean,visible}=c,id=clean(e.postId,100),key=hash('buddy:'+id+':'+uid);
 if(e.action==='buddyStatus'){
  const snapshot=await db.runTransaction(async tx=>{const user=await get(tx,'users',uid),post=await optional(tx,'posts',id);if(!post||!post.structured||post.structured.type!=='buddy'||!visible(post,user))throw new Error('FORBIDDEN');const record=await optional(tx,'buddyRegistrations',key);return {post,data:state(post,record,uid,now)}});
  if(snapshot.post.authorId===uid){const rows=await db.collection('buddyRegistrations').where({postId:id,status:'joined'}).orderBy('time','asc').limit(50).get();snapshot.data.participants=rows.data.map(r=>({name:r.name,school:r.school,time:r.time}))}
  return {ok:true,data:snapshot.data};
 }
 const requestId=clean(e.requestId,100);if(!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)||!Number.isInteger(e.revision)||e.revision<0)throw new Error('INVALID');
 const source=await shares.lookup(db,e.sourceToken);
 return db.runTransaction(async tx=>{
  const user=await get(tx,'users',uid),post=await optional(tx,'posts',id),record=await optional(tx,'buddyRegistrations',key);
  if(!post||!post.structured||post.structured.type!=='buddy'||post.authorId===uid)throw new Error('FORBIDDEN');
  if(record&&record.lastRequestId===requestId){if(record.lastAction!==e.action)throw new Error('INVALID');return {ok:true,data:{status:record.status,revision:record.revision}}}
  const revision=record&&record.revision||0;if(revision!==e.revision)throw new Error('STALE_MEMBERSHIP');
  const status=state(post,record,uid,now),joining=e.action==='joinBuddy';
  if(joining){
   if(!visible(post,user))throw new Error('FORBIDDEN');const school=await get(tx,'schools',post.school);if(!school.enabled)throw new Error('FORBIDDEN');
   if(user.bannedUntil>now)throw new Error('BANNED');if(!user.school||!user.verifiedAt||now>=user.verifiedAt+104*rules.DAY)throw new Error('VERIFY_REQUIRED');
   if(status.joined)return {ok:true,data:{status:'joined',revision}};if(!status.canJoin)throw new Error('BUDDY_CLOSED');
  }else{if(!status.joined)return {ok:true,data:{status:'cancelled',revision}};if(!status.canLeave)throw new Error('BUDDY_STARTED')}
  const count=post.buddyCount||0;if(!Number.isInteger(count)||count<0||joining&&count>=post.structured.people||!joining&&count<1)throw new Error('INVALID');
  const data={postId:id,userId:uid,name:user.name,school:user.school,status:joining?'joined':'cancelled',revision:revision+1,lastRequestId:requestId,lastAction:e.action,time:now};
  await tx.collection('buddyRegistrations').doc(key).set({data});await tx.collection('posts').doc(id).update({data:{buddyCount:count+(joining?1:-1)}});
  for(const recipient of [uid,post.authorId])await tx.collection('messages').doc(hash('buddy-message:'+recipient+':'+key+':'+requestId)).set({data:{userId:recipient,text:recipient===uid?(joining?'已报名搭子活动，活动开始前可以退出。':'已退出搭子报名，名额已释放。'):(joining?'有同学报名了你的搭子活动，可在详情查看名单。':'有同学退出了你的搭子活动。'),postId:id,time:now,read:false}});
  if(joining)await shares.record(tx,source,id,uid,'join',now,optional);
  return {ok:true,data:{status:data.status,revision:data.revision}};
 });
}
module.exports={handle,state};
