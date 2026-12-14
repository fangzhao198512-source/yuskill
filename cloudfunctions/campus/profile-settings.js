const crypto=require('node:crypto'),safety=require('./safety'),rules=require('./rules');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
module.exports.handle=async function(e,c){
 if(e.action!=='updateNickname')return null;
 const {cloud,db,uid,now,get,optional,clean}=c,name=clean(e.name,20),revision=e.revision,requestId=clean(e.requestId,100);
 if(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(name)||['已注销账号','已注销同学','匿名同学'].includes(name)||!Number.isInteger(revision)||revision<0||!/^[A-Za-z0-9_-]{8,100}$/.test(requestId))throw Error('INVALID');
 const id=hash('nickname-operation:'+uid+':'+requestId),payloadHash=hash(JSON.stringify({name,revision}));
 async function prior(tx){const row=await optional(tx,'audit',id);if(!row)return null;if(row.action!==e.action||row.payloadHash!==payloadHash)throw Error('INVALID');return {ok:true,data:row.result}}
 const accepted=await prior(db);if(accepted)return accepted;
 const checked=await safety.inspect(cloud,uid,name,'comment');if(checked.suggest!=='pass')throw Error('NICKNAME_REVIEW_REQUIRED');
 return db.runTransaction(async tx=>{const replay=await prior(tx);if(replay)return replay;const user=await get(tx,'users',uid);if(user.bannedUntil>now)throw Error('BANNED');if((user.nicknameRevision||0)!==revision)throw Error('STALE_PROFILE');const changed=user.name!==name,day=rules.bjDay(now),count=user.nicknameDay===day?user.nicknameCount||0:0;if(user.nicknameDay&&user.nicknameDay>day)throw Error('STALE_PROFILE');if(changed&&count>=5)throw Error('NICKNAME_LIMIT');const result={name,nicknameRevision:revision+(changed?1:0)};
  if(changed)await tx.collection('users').doc(uid).update({data:{name,nicknameRevision:result.nicknameRevision,nicknameDay:day,nicknameCount:count+1,nicknameSafety:checked}});
  await tx.collection('audit').doc(id).set({data:{actorId:uid,action:e.action,targetId:uid,payloadHash,result,time:now}});return {ok:true,data:result};
 });
};
