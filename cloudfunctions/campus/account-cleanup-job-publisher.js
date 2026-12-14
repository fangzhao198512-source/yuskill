// Internal-only: detach a closing publisher from another student's record.
// Preserve student participation; free-text references still need manual review.
const {optional,lock}=require('./account-cleanup-context');
function snapshot(row,job){
 const old=row.snapshot;if(!old||typeof old!=='object'||old.id!==row.jobId||!Number.isSafeInteger(old.startsAt)||old.startsAt<=0)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
 const value={id:row.jobId,school:job.school||'',jobType:['internship','parttime'].includes(old.jobType)?old.jobType:'parttime',title:'已撤回的岗位',status:'closed',redacted:true,subject:{displayName:'原主体信息已清理'}};
 for(const key of ['startsAt','endsAt','deadline','time','expiresAt','people','revision','moderationRevision'])if(Number.isSafeInteger(old[key])&&old[key]>=0)value[key]=old[key];
 return value;
}
exports.redactSnapshot=snapshot;
exports.detach=async function(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['jobIntents','jobLocationFeedback'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};
  if(row.userId===closure.userId)throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  if(row.publisherCleanup?.closureId===closureId&&row.publisherCleanup.generation===generation)return {handled:true,alreadyProcessed:true,manualReviewRequired:!!row.publisherTextReviewRequired,complete:false};
  if(row.publisherId!==closure.userId||!row.userId||!row.jobId||row.publisherCleanup)throw Error('FORBIDDEN');
  const job=await optional(tx,'jobs',row.jobId),m=job?.cleanupMarker;if(!job||m?.closureId!==closureId||m?.generation!==generation||job.authorId!==''||job.status!=='closed')throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  const manualReviewRequired=collection==='jobLocationFeedback'&&!!(row.note||row.reason);
  await tx.collection(collection).doc(id).update({data:{publisherId:'',snapshot:snapshot(row,job),publisherCleanup:{closureId,generation,time:now},publisherTextReviewRequired:manualReviewRequired}});
  return {handled:true,alreadyProcessed:false,manualReviewRequired,complete:false};
 });
};
