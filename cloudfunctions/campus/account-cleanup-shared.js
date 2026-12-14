// Internal-only attribution cleanup. Shared records and other people's content
// remain intact; this is not a full-account completion stage.
const {optional,lock}=require('./account-cleanup-context'),food=require('./food-model');
async function detach(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['classes','foodStores','users'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),r=await optional(tx,collection,id);if(!r)return {handled:false,missing:true,complete:false};const marker={closureId,generation,time:now},same=x=>x?.closureId===closureId&&x?.generation===generation;
  if(collection==='users'){
   if(r.blockedAuthors===undefined)return {handled:false,removedReferences:0,complete:false};if(!Array.isArray(r.blockedAuthors))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');const kept=r.blockedAuthors.filter(x=>x?.authorId!==closure.userId),removed=r.blockedAuthors.length-kept.length;if(removed)await tx.collection('users').doc(id).update({data:{blockedAuthors:kept}});return {handled:removed>0,removedReferences:removed,complete:false};
  }
  if(collection==='classes'){
   const patch={};if(r.creatorId===closure.userId){patch.creatorId='';patch.creatorCleanup=marker}if(r.verifiedBy===closure.userId){patch.verifiedBy='';patch.verifierCleanup=marker}if(!Object.keys(patch).length){if(same(r.creatorCleanup)||same(r.verifierCleanup))return {handled:true,alreadyProcessed:true,complete:false};throw Error('FORBIDDEN')}await tx.collection('classes').doc(id).update({data:patch});return {handled:true,alreadyProcessed:false,complete:false};
  }
  if(same(r.originCleanup)&&r.authorId==='')return {handled:true,alreadyProcessed:true,complete:false};if(r.authorId!==closure.userId)throw Error('FORBIDDEN');
  const count=r.ratingCount||0,sum=r.ratingSum||0;if(!Number.isSafeInteger(count)||count<0||!Number.isSafeInteger(sum)||sum<count||sum>5*count)throw Error('CLEANUP_COUNTER_MISMATCH');
  let data;if(['pending','rejected'].includes(r.status)){if(count)throw Error('CLEANUP_SHARED_REVIEW_REQUIRED');data={school:r.school||'',name:'',area:'',address:'',priceCents:0,location:null,status:'deleted',authorId:'',ratingSum:0,ratingCount:0,ratingTenth:0,revision:(r.revision||0)+1,moderationRevision:(r.moderationRevision||0)+1,time:r.time||now,originCleanup:marker}}
  else{if(!['published','hidden','deleted'].includes(r.status)||!food.safe(r.safety,food.storeContent(r)))throw Error('CLEANUP_SHARED_REVIEW_REQUIRED');data={school:r.school,name:r.name,area:r.area,address:r.address,priceCents:r.priceCents,location:r.location||null,status:r.status,authorId:'',authorDetached:true,ratingSum:sum,ratingCount:count,ratingTenth:count?Math.round(sum*10/count):0,revision:r.revision,moderationRevision:(r.moderationRevision||0)+1,time:r.time||now,safety:r.safety,originCleanup:marker}}
  await tx.collection('foodStores').doc(id).set({data});return {handled:true,alreadyProcessed:false,sharedDirectoryPreserved:!!data.authorDetached,complete:false};
 });
}
exports.detach=detach;
