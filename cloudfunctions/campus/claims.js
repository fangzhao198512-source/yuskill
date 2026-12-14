const shares=require('./shares');
const crypto=require('node:crypto'),rules=require('./rules'),safety=require('./safety');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const effective=(row,post)=>row.status==='pending'&&post.resolved?'rejected':row.status;
function project(row,post,owner){return {id:row._id,description:row.description,contact:row.contact,status:effective(row,post),revision:row.revision,lastSubmissionId:row.lastSubmissionId,time:row.time,posterContact:!owner&&row.status==='approved'&&post.approvedClaimId===row._id?(post.privateLost&&post.privateLost.contact||''):''}}
async function handle(e,c){
 if(!['claimsStatus','submitClaim','decideClaim'].includes(e.action))return null;
 const {cloud,db,uid,u,now,get,optional,clean,visible,isBlocked}=c;
 const notify=async(tx,recipient,key,text,postId)=>tx.collection('messages').doc(hash('claim-message:'+recipient+':'+key)).set({data:{userId:recipient,text,postId,time:now,read:false}});
 const found=p=>p&&p.structured&&p.structured.type==='lost'&&p.structured.mode==='found';
 if(e.action==='claimsStatus'){
  const postId=clean(e.postId,100),post=await optional(db,'posts',postId);if(!found(post)||!visible(post,u))throw new Error('FORBIDDEN');
  const owner=post.authorId===uid;let records;
  if(owner){const result=await db.collection('lostClaims').where({postId}).orderBy('time','asc').limit(50).get();records=result.data.filter(r=>!isBlocked(u,r.claimantId))}
  else{const row=await optional(db,'lostClaims',hash('claim:'+postId+':'+uid));records=row?[row]:[]}
  const own=owner?null:records[0];return {ok:true,data:{claims:records.map(r=>project(r,post,owner)),revision:own&&own.revision||0,canClaim:!owner&&!post.resolved&&(!post.expiresAt||post.expiresAt>now)&&(!own||own.status==='rejected')}};
 }
 if(e.action==='decideClaim'){
  const id=clean(e.id,100),decision=e.decision;if(!['approve','reject'].includes(decision)||!Number.isInteger(e.revision)||e.revision<1)throw new Error('INVALID');
  return db.runTransaction(async tx=>{
   const user=await get(tx,'users',uid),row=await optional(tx,'lostClaims',id),post=row&&await optional(tx,'posts',row.postId);
   if(!found(post)||post.authorId!==uid||!visible(post,user)||isBlocked(user,row.claimantId))throw new Error('FORBIDDEN');
   if(row.decisionFromRevision===e.revision&&row.decision===decision)return {ok:true,data:{status:row.status,revision:row.revision}};
   if(row.revision!==e.revision)throw new Error('STALE_CLAIM');if(post.resolved||row.status!=='pending')throw new Error('CLAIM_CLOSED');
   const status=decision==='approve'?'approved':'rejected';
   await tx.collection('lostClaims').doc(id).update({data:{status,revision:row.revision+1,decision,decisionFromRevision:e.revision,reviewedAt:now}});
   if(decision==='approve')await tx.collection('posts').doc(row.postId).update({data:{resolved:true,resolvedAt:now,approvedClaimId:id}});
   await notify(tx,row.claimantId,id+':'+e.revision,'认领申请'+(decision==='approve'?'已确认，可在详情查看发布者自愿提供的联系方式。':'线索未通过核对，可补充后再次申请。'),row.postId);
   return {ok:true,data:{status,revision:row.revision+1}};
  });
 }
 const postId=clean(e.postId,100),requestId=clean(e.requestId,100),description=clean(e.description,500),contact=e.contact==null?'':typeof e.contact==='string'&&e.contact.trim().length<=80?e.contact.trim():null;
 if(contact===null||!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)||!Number.isInteger(e.revision)||e.revision<0)throw new Error('INVALID');if(contact&&e.consent!==true)throw new Error('CONSENT_REQUIRED');
 const id=hash('claim:'+postId+':'+uid);
 function check(post,user,row){
  if(!found(post)||post.authorId===uid||!visible(post,user))throw new Error('FORBIDDEN');
  if(row&&row.lastSubmissionId===requestId){if(row.description!==description||row.contact!==contact)throw new Error('INVALID');return {ok:true,data:{id,status:effective(row,post),revision:row.revision}}}
  if((row&&row.revision||0)!==e.revision)throw new Error('STALE_CLAIM');
  if(post.resolved||post.expiresAt&&post.expiresAt<=now)throw new Error('CLAIM_CLOSED');if(row&&row.status!=='rejected')throw new Error('CLAIM_PENDING');
  if(user.bannedUntil>now)throw new Error('BANNED');if(!user.school||!user.verifiedAt||now>=user.verifiedAt+104*rules.DAY)throw new Error('VERIFY_REQUIRED');
  if(user.claimDay===rules.bjDay(now)&&(user.claimSubmissions||0)>=10)throw new Error('CLAIM_DAILY_LIMIT');
  if(!row&&(post.claimCount||0)>=50)throw new Error('CLAIM_LIMIT');
  return null;
 }
 const post=await optional(db,'posts',postId),previous=await optional(db,'lostClaims',id),replay=check(post,u,previous);if(replay)return replay;
 const checked=await safety.inspect(cloud,uid,description,'comment'),source=await shares.lookup(db,e.sourceToken);
 return db.runTransaction(async tx=>{
  const user=await get(tx,'users',uid),post=await optional(tx,'posts',postId),before=await optional(tx,'lostClaims',id),again=check(post,user,before);if(again)return again;
  const school=await get(tx,'schools',post.school);if(!school.enabled)throw new Error('FORBIDDEN');
  const data={postId,claimantId:uid,description,contact,consent:!!contact&&e.consent===true,status:'pending',revision:(before&&before.revision||0)+1,lastSubmissionId:requestId,time:now,safety:checked};
  await tx.collection('users').doc(uid).update({data:{claimDay:rules.bjDay(now),claimSubmissions:(user.claimDay===rules.bjDay(now)?user.claimSubmissions||0:0)+1}});await tx.collection('lostClaims').doc(id).set({data});if(!before)await tx.collection('posts').doc(postId).update({data:{claimCount:(post.claimCount||0)+1}});
  await notify(tx,post.authorId,id+':'+requestId,'有同学私下提交了认领线索，请在失物详情核对。',postId);
  await shares.record(tx,source,postId,uid,'claim',now,optional);
  return {ok:true,data:{id,status:'pending',revision:data.revision}};
 });
}
module.exports={handle};
