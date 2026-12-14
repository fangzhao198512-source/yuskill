const crypto=require('node:crypto'),rules=require('./rules'),safety=require('./safety'),accountGuard=require('./account-guard');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const view=r=>({id:r._id,campus:r.campus,type:r.type,note:r.note,sourceUrl:r.sourceUrl,status:r.status,resolution:r.resolution||'',revision:r.revision,time:r.time,reviewedAt:r.reviewedAt||0});
module.exports.handle=async function(e,c){
 if(!['submitCatalogFeedback','catalogFeedbackList','reviewCatalogFeedback'].includes(e.action))return null;
 const {db,cloud,uid,now,get,optional,clean,admin}=c;
 if(e.action==='catalogFeedbackList'){
  const page=e.page===undefined?0:e.page;if(!Number.isInteger(page)||page<0||page>10000)throw Error('INVALID');
  const filter=e.review===true?{}:{userId:uid};if(e.review===true)await admin(uid);
  if(e.status!==undefined){if(!['pending','checking','resolved','dismissed'].includes(e.status))throw Error('INVALID');filter.status=e.status}
  const r=await db.collection('catalogFeedback').where(filter).orderBy('time','desc').orderBy('_id','desc').skip(page*30).limit(31).get();
  return {ok:true,data:r.data.slice(0,30).map(view),page,hasMore:r.data.length>30};
 }
 const requestId=clean(e.requestId,100);if(!/^[A-Za-z0-9_-]{8,100}$/.test(requestId))throw Error('INVALID');
 if(e.action==='submitCatalogFeedback'){
  const campus=clean(e.campus,100),type=clean(e.type,30),note=clean(e.note,500),sourceUrl=e.sourceUrl?clean(e.sourceUrl,300):'';
  if(!['信息纠错','专业缺失','学校或校区缺失'].includes(type))throw Error('INVALID');
  if(sourceUrl){let url;try{url=new URL(sourceUrl)}catch{throw Error('INVALID')}if(url.protocol!=='https:'||!url.hostname||url.username||url.password)throw Error('INVALID')}
  const id=hash('catalog-feedback:'+uid+':'+requestId),payloadHash=hash(JSON.stringify({campus,type,note,sourceUrl}));
  async function replay(tx){const row=await optional(tx,'catalogFeedback',id);if(!row)return null;if(row.payloadHash!==payloadHash)throw Error('INVALID');return {ok:true,data:view({...row,_id:id})}}
  const before=await replay(db);if(before)return before;
  const checked=await safety.inspect(cloud,uid,[campus,type,note,sourceUrl].join('\n'),'comment');
  return db.runTransaction(async tx=>{const old=await replay(tx);if(old)return old;const u=await get(tx,'users',uid);if(u.bannedUntil>now)throw Error('BANNED');const day=rules.bjDay(now),count=u.catalogFeedbackDay===day?u.catalogFeedbackCount||0:0;if(u.catalogFeedbackDay>day||count>=5)throw Error('CATALOG_FEEDBACK_LIMIT');
   const row={userId:uid,campus,type,note,sourceUrl,payloadHash,safety:checked,status:'pending',revision:0,time:now};
   await tx.collection('users').doc(uid).update({data:{catalogFeedbackDay:day,catalogFeedbackCount:count+1}});await tx.collection('catalogFeedback').doc(id).set({data:row});return {ok:true,data:view({...row,_id:id})};
  });
 }
 await admin(uid);const id=clean(e.id,100),status=e.status,resolution=clean(e.resolution,500),revision=e.revision;
 if(!['checking','resolved','dismissed'].includes(status)||!Number.isInteger(revision)||revision<0||e.confirmed!==true)throw Error('INVALID');
 const op=hash('catalog-review:'+uid+':'+requestId),payloadHash=hash(JSON.stringify({id,status,resolution,revision}));
 return db.runTransaction(async tx=>{const role=await optional(tx,'admins',uid);if(!role||role.role!=='moderator')throw Error('FORBIDDEN');const old=await optional(tx,'audit',op);if(old){if(old.action!==e.action||old.payloadHash!==payloadHash)throw Error('INVALID');return {ok:true,data:old.result}}
  const row=await get(tx,'catalogFeedback',id);if(row.revision!==revision||!['pending','checking'].includes(row.status))throw Error('STALE_CATALOG_FEEDBACK');
  const recipient=await optional(tx,'users',row.userId);if(!recipient||accountGuard.state(recipient)!=='active')throw Error('STALE_CATALOG_FEEDBACK');
  const next={status,resolution,revision:revision+1,reviewedAt:now};await tx.collection('catalogFeedback').doc(id).update({data:next});
  const result=view({...row,...next,_id:id});await tx.collection('audit').doc(op).set({data:{action:e.action,actorId:uid,targetId:id,payloadHash,result,time:now}});
  await tx.collection('messages').doc(hash('catalog-notice:'+op)).set({data:{userId:row.userId,text:'目录反馈'+(status==='checking'?'正在核实':'已处理')+'：'+resolution,time:now,read:false}});
  return {ok:true,data:result};
 });
};
