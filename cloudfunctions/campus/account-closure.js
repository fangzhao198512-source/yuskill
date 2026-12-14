const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const view=r=>r?{id:r._id,status:r.status,revision:r.revision,generation:r.generation,time:r.time,cancelledAt:r.cancelledAt||0,noticeVersion:r.noticeVersion}:{status:'none',revision:0,generation:0};
module.exports.handle=async function(e,c){
 if(!['accountClosureStatus','requestAccountClosure','cancelAccountClosure','accountClosureQueue'].includes(e.action))return null;
 const {db,uid,now,get,optional,clean,admin}=c,id=hash('account-closure:'+uid);
 if(e.action==='accountClosureStatus')return {ok:true,data:view(await optional(db,'accountClosures',id)),cleanupAvailable:false};
 if(e.action==='accountClosureQueue'){await admin(uid);const page=e.page===undefined?0:e.page;if(!Number.isInteger(page)||page<0||page>10000)throw Error('INVALID');const r=await db.collection('accountClosures').where({status:'requested'}).orderBy('time','asc').orderBy('_id','asc').skip(page*30).limit(31).get();return {ok:true,data:r.data.slice(0,30).map(x=>({...view(x),accountRef:hash('draft-owner:'+x.userId)})),hasMore:r.data.length>30,page,cleanupAvailable:false}}
 const requestId=clean(e.requestId,100),revision=e.revision;if(!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)||!Number.isInteger(revision)||revision<0)throw Error('INVALID');if(e.action==='requestAccountClosure'&&(e.confirmed!==true||e.noticeVersion!=='closure-request-v1'))throw Error('ACCOUNT_CLOSURE_CONSENT_REQUIRED');const key=hash('account-closure-operation:'+uid+':'+requestId),payloadHash=hash(JSON.stringify({revision,noticeVersion:e.action==='requestAccountClosure'?e.noticeVersion:null}));
 return db.runTransaction(async tx=>{const prior=await optional(tx,'audit',key);if(prior){if(prior.action!==e.action||prior.payloadHash!==payloadHash)throw Error('INVALID');return {ok:true,data:prior.result,cleanupAvailable:false}}const r=await optional(tx,'accountClosures',id);if((r?.revision||0)!==revision)throw Error('STALE_ACCOUNT_CLOSURE');let result;
  if(e.action==='requestAccountClosure'){if(r&&['requested','processing','completed'].includes(r.status))throw Error('ACCOUNT_CLOSURE_PENDING');await get(tx,'users',uid);const data={userId:uid,status:'requested',revision:revision+1,generation:(r?.generation||0)+1,time:now,noticeVersion:e.noticeVersion};await tx.collection('accountClosures').doc(id).set({data});result=view({...data,_id:id})}
  else{if(!r||r.userId!==uid)throw Error('FORBIDDEN');if(r.status!=='requested')throw Error('ACCOUNT_CLOSURE_STARTED');const data={status:'cancelled',revision:revision+1,cancelledAt:now};await tx.collection('accountClosures').doc(id).update({data});result=view({...r,...data})}
  await tx.collection('audit').doc(key).set({data:{actorId:uid,action:e.action,targetId:id,payloadHash,result,time:now}});return {ok:true,data:result,cleanupAvailable:false};
 });
};
