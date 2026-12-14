const crypto=require('node:crypto'),classes=require('./classes'),shares=require('./shares');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const eventKey=(linkId,uid,action)=>hash('class-invite-event:'+linkId+':'+uid+':'+action);
async function valid(tx,ref,classId,now,optional){
 if(!ref)return null;const link=await optional(tx,'shareLinks',ref.id);if(!link||link.type!=='class'||link.targetId!==classId||link.token!==ref.token||!link.active||link.expiresAt<=now)return null;
 const group=await optional(tx,'classes',classId);if(!group||group.status!=='approved'||group.invitesPaused)return null;
 const school=await optional(tx,'schools',group.school),user=await optional(tx,'users',link.inviterId),member=await optional(tx,'classMemberships',classes.membership(classId,link.inviterId));if(!school||!school.enabled||!user||!member||member.status!=='active'||(member.generation||0)!==link.inviterGeneration)return null;
 try{classes.verified(user,group.school,now)}catch{return null}return {link,group};
}
async function record(tx,ref,classId,uid,action,now,optional,accepted=false){
 if(!ref||!['open','apply','approved'].includes(action))return false;
 const state=accepted&&action==='approved'?{link:await optional(tx,'shareLinks',ref.id)}:await valid(tx,ref,classId,now,optional),link=state&&state.link;
 if(!link||link.type!=='class'||link.targetId!==classId||link.inviterId===uid)return false;
 const id=eventKey(ref.id,uid,action);if(await optional(tx,'shareEvents',id))return false;
 await tx.collection('shareEvents').doc(id).set({data:{linkId:ref.id,targetId:classId,type:'class',action,time:now}});
 const field={open:'uniqueOpens',apply:'uniqueApplications',approved:'uniqueApprovals'}[action];await tx.collection('shareLinks').doc(ref.id).update({data:{[field]:(link[field]||0)+1}});return true;
}
async function handle(e,c){
 if(!['prepareClassInvite','resolveClassInvite','revokeClassInvite','classInviteStats','setClassInvitesPaused','leaveClass','myClasses'].includes(e.action))return null;
 const {db,uid,u,now,get,optional,clean,admin}=c;
 if(e.action==='resolveClassInvite'){
  const ref=await shares.lookup(db,e.token);if(!ref)throw new Error('CLASS_INVITE_UNAVAILABLE');return db.runTransaction(async tx=>{const link=await optional(tx,'shareLinks',ref.id),state=link&&await valid(tx,ref,link.targetId,now,optional);if(!state)throw new Error('CLASS_INVITE_UNAVAILABLE');await record(tx,ref,state.group._id,uid,'open',now,optional);const g=state.group;return {ok:true,data:{id:g._id,school:g.school,year:g.year,major:g.major,name:g.name}}});
 }
 if(e.action==='prepareClassInvite'){
  const classId=clean(e.id,100),id=hash('class-invite:'+uid+':'+classId),token=crypto.randomBytes(32).toString('hex');
  return db.runTransaction(async tx=>{const user=await get(tx,'users',uid),group=await optional(tx,'classes',classId),member=await optional(tx,'classMemberships',classes.membership(classId,uid));if(!group||group.status!=='approved'||group.invitesPaused||!member||member.status!=='active')throw new Error('FORBIDDEN');classes.verified(user,group.school,now);const school=await get(tx,'schools',group.school);if(!school.enabled)throw new Error('FORBIDDEN');const old=await optional(tx,'shareLinks',id);if(old&&old.revokedAt&&e.renew!==true)throw new Error('SHARE_PAUSED');let link=old;
   if(!old||!old.active||old.expiresAt<=now||old.inviterGeneration!==(member.generation||0)){link={type:'class',targetId:classId,school:group.school,inviterId:uid,inviterGeneration:member.generation||0,token,active:true,time:now,createdAt:old&&old.createdAt||now,expiresAt:now+shares.TTL,uniqueOpens:old&&old.uniqueOpens||0,uniqueApplications:old&&old.uniqueApplications||0,uniqueApprovals:old&&old.uniqueApprovals||0};await tx.collection('shareLinks').doc(id).set({data:link})}
   return {ok:true,data:{title:(group.year+'级 · '+group.major+' · '+group.name+'邀请你申请加入').slice(0,100),imageUrl:'/assets/share-class-v2.png',path:'/pages/index/index?backend=cloud&invite='+link.token,expiresAt:link.expiresAt}};
  });
 }
 if(e.action==='myClasses'){
  const page=e.page===undefined?0:e.page;if(!Number.isInteger(page)||page<0||page>10000)throw new Error('INVALID');const r=await db.collection('classMemberships').where({userId:uid,status:'active'}).orderBy('time','desc').skip(page*30).limit(31).get();return {ok:true,page,hasMore:r.data.length>30,data:await Promise.all(r.data.slice(0,30).map(async m=>{const group=await optional(db,'classes',m.classId);return {id:m.classId,school:m.school,year:group&&group.year||'',major:group&&group.major||'',name:group&&group.name||'班级暂不可用',membershipGeneration:m.generation||0,showNickname:!!m.showNickname,visibilityRevision:m.visibilityRevision||0,available:!!group&&group.status==='approved'&&group.school===u.school}}))};
 }
 if(e.action==='leaveClass'){
  const id=clean(e.id,100),requestId=clean(e.requestId,100);if(!/^[A-Za-z0-9_-]{8,100}$/.test(requestId)||!Number.isInteger(e.generation)||e.generation<0)throw new Error('INVALID');return db.runTransaction(async tx=>{const key=classes.membership(id,uid),member=await optional(tx,'classMemberships',key),group=await optional(tx,'classes',id);if(!member||!group)throw new Error('FORBIDDEN');if(member.lastLeaveId===requestId)return {ok:true,status:'left'};if((member.generation||0)!==e.generation)throw new Error('STALE_CLASS');if(member.status!=='active')return {ok:true,status:'left'};if(!Number.isInteger(group.memberCount)||group.memberCount<1)throw new Error('INVALID');await tx.collection('classMemberships').doc(key).update({data:{status:'left',lastLeaveId:requestId,leftAt:now}});await tx.collection('classes').doc(id).update({data:{memberCount:group.memberCount-1}});return {ok:true,status:'left'}});
 }
 if(e.action==='setClassInvitesPaused'){
  await admin(uid);const id=clean(e.id,100),reason=clean(e.reason,300);if(typeof e.paused!=='boolean'||!Number.isInteger(e.revision)||e.revision<0)throw new Error('INVALID');return db.runTransaction(async tx=>{const group=await optional(tx,'classes',id);if(!group||group.status!=='approved')throw new Error('FORBIDDEN');if((group.inviteRevision||0)!==e.revision)throw new Error('STALE_CLASS');if(!!group.invitesPaused===e.paused)return {ok:true,revision:group.inviteRevision||0};const revision=e.revision+1;await tx.collection('classes').doc(id).update({data:{invitesPaused:e.paused,inviteRevision:revision}});await tx.collection('audit').doc(hash('class-invites:'+id+':'+revision)).set({data:{actorId:uid,collection:'classes',targetId:id,decision:e.paused?'pauseInvites':'resumeInvites',reason,time:now}});return {ok:true,revision}});
 }
 if(e.action==='revokeClassInvite'){
  const id=clean(e.id,100);return db.runTransaction(async tx=>{const link=await optional(tx,'shareLinks',id);if(!link||link.type!=='class'||link.inviterId!==uid)throw new Error('FORBIDDEN');if(link.active)await tx.collection('shareLinks').doc(id).update({data:{active:false,revokedAt:now}});return {ok:true}});
 }
 const page=e.page===undefined?0:e.page;if(!Number.isInteger(page)||page<0||page>10000)throw new Error('INVALID');if(e.admin===true)await admin(uid);const result=await db.collection('shareLinks').where(e.admin===true?{type:'class'}:{type:'class',inviterId:uid}).orderBy('time','desc').skip(page*30).limit(31).get();
 return {ok:true,page,hasMore:result.data.length>30,data:await Promise.all(result.data.slice(0,30).map(async link=>{const group=await optional(db,'classes',link.targetId);return {id:link._id,type:'class',title:group&&group.school===u.school?group.year+'级 · '+group.major+' · '+group.name:'班级邀请',uniqueOpens:link.uniqueOpens||0,uniqueApplications:link.uniqueApplications||0,uniqueApprovals:link.uniqueApprovals||0,active:!!await valid(db,{id:link._id,token:link.token},link.targetId,now,optional),canRevoke:link.inviterId===uid,time:link.time,expiresAt:link.expiresAt}}))};
}
module.exports={handle,valid,record,eventKey};
