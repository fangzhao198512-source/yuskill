// Internal-only party detachment. Free-text evidence is not automatically
// declared anonymous, and another student's membership is never changed here.
const {optional,lock}=require('./account-cleanup-context');
exports.detach=async function(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['classMemberReports','classMemberAppeals'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};const same=m=>m?.closureId===closureId&&m?.generation===generation,marker={closureId,generation,time:now};
  if(collection==='classMemberAppeals'){if(same(row.authorCleanup))return {handled:true,alreadyProcessed:true,complete:false};if(row.targetId!==closure.userId||row.authorCleanup)throw Error('FORBIDDEN');await tx.collection(collection).doc(id).set({data:{reportId:row.reportId,classId:row.classId,targetId:'',reason:'',status:'withdrawn',revision:(row.revision||0)+1,reviewReason:'',time:row.time||now,withdrawnAt:now,authorCleanup:marker}});return {handled:true,alreadyProcessed:false,complete:false}}
  const patch={};if(row.reporterId===closure.userId){if(row.reporterCleanup&&!same(row.reporterCleanup))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');Object.assign(patch,{reporterId:'',lastRequestId:'',reporterCleanup:marker,reporterTextReviewRequired:!!row.reason})}
  if(row.targetId===closure.userId){if(row.targetCleanup&&!same(row.targetCleanup))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');const member=await optional(tx,'classMemberships',row.targetMemberId);if(!member||!same(member.cleanupMarker)||member.userId!==''||member.status!=='left')throw Error('CLEANUP_DEPENDENCY_REQUIRED');Object.assign(patch,{targetId:'',targetMemberId:'',targetGeneration:0,status:'withdrawn',revision:(row.revision||0)+1,targetView:null,targetNotified:false,targetCleanup:marker,targetTextReviewRequired:!!(row.reason||row.reviewReason),withdrawnAt:now})}
  if(!Object.keys(patch).length){if(same(row.reporterCleanup)||same(row.targetCleanup))return {handled:true,alreadyProcessed:true,complete:false};throw Error('FORBIDDEN')}
  await tx.collection(collection).doc(id).update({data:patch});return {handled:true,alreadyProcessed:false,complete:false};
 });
};
