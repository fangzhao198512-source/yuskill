const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex'),TTL=7*86400000;
const eventKey=(linkId,uid,action)=>hash('share-event:'+linkId+':'+uid+':'+action);
function card(post,link,now){
 const s=post.structured;let title='校内说说 · '+post.category,imageUrl='/assets/share-campus-v2.png';
 if(post.onlyLocal)title='本校同学分享了一条校园内容';
 else if(s&&s.type==='buddy'){const closed=post.resolved||post.expiresAt&&post.expiresAt<=now||s.deadline<=now,remaining=Math.max(0,s.people-(post.buddyCount||0));title=s.activity+'搭子 · '+s.date+' '+s.time+' · '+(closed?'已结束':remaining?'还缺'+remaining+'人':'名额已满');imageUrl='/assets/share-buddy-v2.png'}
 else if(s&&s.type==='lost'){title=(s.mode==='found'?'拾获':'寻找')+' · '+s.item+(post.resolved?' · 已找回':'');imageUrl='/assets/share-lost-v2.png'}
 return {title:title.slice(0,100),imageUrl,path:'/pages/index/index?backend=cloud&post='+encodeURIComponent(post._id)+'&source='+link.token,expiresAt:link.expiresAt};
}
async function lookup(db,token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return null;const result=await db.collection('shareLinks').where({token}).limit(1).get();return result.data[0]?{id:result.data[0]._id,token}:null}
async function record(tx,ref,postId,uid,action,now,optional){
 if(!ref||!['open','join','claim'].includes(action))return false;
 const link=await optional(tx,'shareLinks',ref.id);if(!link||link.type!=='post'||link.targetId!==postId||link.token!==ref.token||!link.active||link.expiresAt<=now||link.inviterId===uid)return false;
 const id=eventKey(ref.id,uid,action);if(await optional(tx,'shareEvents',id))return false;
 // No visitor UID, contact, claim text or visitor list is stored in the event.
 await tx.collection('shareEvents').doc(id).set({data:{linkId:ref.id,targetId:postId,action,time:now}});
 const field={open:'uniqueOpens',join:'uniqueJoins',claim:'uniqueClaims'}[action];await tx.collection('shareLinks').doc(ref.id).update({data:{[field]:(link[field]||0)+1}});return true;
}
async function handle(e,c){
 if(!['preparePostShare','resolvePostShare','shareStats','revokePostShare'].includes(e.action))return null;
 const {db,uid,u,now,get,optional,clean,admin,visible}=c;
 if(e.action==='preparePostShare'){
  const postId=clean(e.postId,100),id=hash('post-share:'+uid+':'+postId),token=crypto.randomBytes(32).toString('hex');
  return db.runTransaction(async tx=>{const user=await get(tx,'users',uid),post=await optional(tx,'posts',postId);if(!post||!visible(post,user))throw new Error('FORBIDDEN');const school=await get(tx,'schools',post.school);if(!school.enabled)throw new Error('FORBIDDEN');const old=await optional(tx,'shareLinks',id);if(old&&old.revokedAt&&e.renew!==true)throw new Error('SHARE_PAUSED');let link=old;if(!link||!link.active||link.expiresAt<=now){link={type:'post',targetId:postId,school:post.school,inviterId:uid,token,active:true,createdAt:old&&old.createdAt||now,time:now,expiresAt:now+TTL,uniqueOpens:old&&old.uniqueOpens||0,uniqueJoins:old&&old.uniqueJoins||0,uniqueClaims:old&&old.uniqueClaims||0};await tx.collection('shareLinks').doc(id).set({data:link})}return {ok:true,data:card(post,link,now)}});
 }
 if(e.action==='resolvePostShare'){
  const ref=await lookup(db,e.token);if(!ref)throw new Error('SHARE_UNAVAILABLE');
  return db.runTransaction(async tx=>{const user=await get(tx,'users',uid),link=await optional(tx,'shareLinks',ref.id);if(!link||link.token!==ref.token||!link.active||link.expiresAt<=now||link.type!=='post'||e.postId&&e.postId!==link.targetId)throw new Error('SHARE_UNAVAILABLE');const post=await optional(tx,'posts',link.targetId);if(!post||!visible(post,user))throw new Error('SHARE_UNAVAILABLE');const school=await get(tx,'schools',post.school);if(!school.enabled)throw new Error('SHARE_UNAVAILABLE');await record(tx,ref,post._id,uid,'open',now,optional);return {ok:true,data:{postId:post._id,school:post.school}}});
 }
 if(e.action==='revokePostShare'){
  const id=clean(e.id,100);return db.runTransaction(async tx=>{const link=await optional(tx,'shareLinks',id);if(!link||link.type!=='post'||link.inviterId!==uid)throw new Error('FORBIDDEN');if(link.active)await tx.collection('shareLinks').doc(id).update({data:{active:false,revokedAt:now}});return {ok:true}});
 }
 const page=e.page===undefined?0:e.page;if(!Number.isInteger(page)||page<0||page>10000)throw new Error('INVALID');if(e.admin===true)await admin(uid);
 const query=e.admin===true?{type:'post'}:{type:'post',inviterId:uid},result=await db.collection('shareLinks').where(query).orderBy('time','desc').skip(page*30).limit(31).get();
 const data=await Promise.all(result.data.slice(0,30).map(async link=>{const post=await optional(db,'posts',link.targetId);return {id:link._id,type:'post',title:post&&visible(post,u)?card(post,link,now).title:'内容暂不可用',time:link.time,expiresAt:link.expiresAt,active:!!link.active&&link.expiresAt>now,uniqueOpens:link.uniqueOpens||0,uniqueJoins:link.uniqueJoins||0,uniqueClaims:link.uniqueClaims||0,canRevoke:link.inviterId===uid}}));return {ok:true,data,hasMore:result.data.length>30,page};
}
module.exports={handle,lookup,record,card,TTL,eventKey};
