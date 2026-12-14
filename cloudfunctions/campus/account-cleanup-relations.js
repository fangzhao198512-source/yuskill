// Internal worker primitive. Not routed to a client action until the complete
// cleanup pipeline (including files and final verification) is available.
const food=require('./food-model');
const {optional,lock,fileRefs}=require('./account-cleanup-context');
const allowed=new Set(['buddyRegistrations','postReactions','classMemberships','foodReviews']);
function decrement(value){if(!Number.isSafeInteger(value)||value<1)throw Error('CLEANUP_COUNTER_MISMATCH');return value-1}
async function detach(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!allowed.has(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{
  const {closure}=await lock(tx,closureId,generation);
  const row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};
  if(row.cleanupMarker?.closureId===closureId&&row.cleanupMarker?.generation===generation)return {handled:true,alreadyProcessed:true,parentMissing:!!row.cleanupMarker.parentMissing,fileCount:(row.cleanupFileRefs||[]).length,complete:false};
  const owner=collection==='foodReviews'?row.authorId:row.userId;if(owner!==closure.userId)throw Error('FORBIDDEN');
  const marker={closureId,generation,phase:'relations-v1',time:now};let data,parentMissing=false;
  if(collection==='buddyRegistrations'){
   const post=await optional(tx,'posts',row.postId);parentMissing=!post;if(row.status==='joined'&&post)await tx.collection('posts').doc(row.postId).update({data:{buddyCount:decrement(post.buddyCount)}});
   data={postId:row.postId,userId:'',name:'已注销同学',school:'',status:'cancelled',revision:(row.revision||0)+1,time:row.time||now,cancelledAt:now,cleanupMarker:marker};
  }else if(collection==='postReactions'){
   const post=await optional(tx,'posts',row.postId);parentMissing=!post;if(row.liked&&post)await tx.collection('posts').doc(row.postId).update({data:{likeCount:decrement(post.likeCount)}});
   data={postId:row.postId,userId:'',liked:false,saved:false,revision:(row.revision||0)+1,time:row.time||now,cleanupMarker:marker};
  }else if(collection==='classMemberships'){
   const group=await optional(tx,'classes',row.classId);parentMissing=!group;if(row.status==='active'&&group)await tx.collection('classes').doc(row.classId).update({data:{memberCount:decrement(group.memberCount)}});
   data={classId:row.classId,userId:'',school:'',status:'left',showNickname:false,generation:(row.generation||0)+1,visibilityRevision:(row.visibilityRevision||0)+1,time:row.time||now,leftAt:now,cleanupMarker:marker};
  }else{
   const store=await optional(tx,'foodStores',row.storeId);parentMissing=!store;
   if(row.hasPublished){if(!Number.isInteger(row.published?.score)||row.published.score<1||row.published.score>5)throw Error('CLEANUP_COUNTER_MISMATCH');if(store)await food.adjust(tx,store,row.published.score,0)}
   const files=fileRefs(row,[row.pending,row.published].flatMap(v=>v?.images||[]));
   data={storeId:row.storeId,authorId:'',status:'deleted',hasPublished:false,pending:null,published:null,revision:(row.revision||0)+1,moderationRevision:(row.moderationRevision||0)+1,time:row.time||now,deletedAt:now,cleanupFileRefs:files,cleanupMarker:marker};
  }
  marker.parentMissing=parentMissing;
  await tx.collection(collection).doc(id).set({data});return {handled:true,alreadyProcessed:false,parentMissing,fileCount:(data.cleanupFileRefs||[]).length,complete:false};
 });
}
exports.detach=detach;
exports.owners=Object.freeze({buddyRegistrations:'userId',postReactions:'userId',classMemberships:'userId',foodReviews:'authorId'});
