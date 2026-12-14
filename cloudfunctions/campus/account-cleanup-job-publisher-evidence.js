// Internal-only evidence redaction for publisher closure. Student observations
// remain canonical; free-text attribution is explicitly left for manual review.
const {optional,lock}=require('./account-cleanup-context'),{redactSnapshot}=require('./account-cleanup-job-publisher');
exports.redact=async function(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['recruitmentRequests','audit'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};
  const review=collection==='audit';if(row.action!==(review?'reviewJobLocationFeedback':'submitJobLocationFeedback'))throw Error('FORBIDDEN');
  const targetId=review?row.targetId:row.feedbackId;if(typeof targetId!=='string'||!targetId||targetId.length>100)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const source=await optional(tx,'jobLocationFeedback',targetId),marker=source?.publisherCleanup;
  if(!source||marker?.closureId!==closureId||marker?.generation!==generation||source.publisherId!==''||!source.userId||source.userId===closure.userId)throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  const job=await optional(tx,'jobs',source.jobId),jm=job?.cleanupMarker;if(!job||jm?.closureId!==closureId||jm?.generation!==generation||job.authorId!==''||job.status!=='closed')throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  if(row.publisherCleanup?.closureId===closureId&&row.publisherCleanup.generation===generation)return {handled:true,alreadyProcessed:true,manualReviewRequired:!!row.publisherTextReviewRequired,complete:false};
  if(row.publisherCleanup||(!review&&row.actorId!==source.userId)||(row.jobId!==undefined&&row.jobId!==source.jobId)||!Number.isInteger(row.feedbackRevision)||row.feedbackRevision<1||!row.evidence||!['matched','different','changed'].includes(row.evidence.choice)||typeof row.evidence.note!=='string'||row.evidence.note.length>500)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const evidence={choice:row.evidence.choice,note:row.evidence.note,snapshot:redactSnapshot({jobId:source.jobId,snapshot:row.evidence.snapshot},job)},manualReviewRequired=!!(evidence.note||row.reason);
  const data={actorId:row.actorId||'',action:row.action,time:row.time||now,evidence,publisherCleanup:{closureId,generation,time:now},publisherTextReviewRequired:manualReviewRequired};
  if(review){if(typeof row.reason!=='string'||row.reason.length>300||!['record','hideJob','dismiss'].includes(row.decision)||!Number.isInteger(row.feedbackRevision))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');Object.assign(data,{targetId,feedbackRevision:row.feedbackRevision,decision:row.decision,reason:row.reason})}
  else Object.assign(data,{feedbackId:targetId,jobId:source.jobId,feedbackRevision:row.feedbackRevision});
  await tx.collection(collection).doc(id).set({data});return {handled:true,alreadyProcessed:false,manualReviewRequired,complete:false};
 });
};
