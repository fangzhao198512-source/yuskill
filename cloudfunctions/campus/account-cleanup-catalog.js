// Internal-only stage. Requires the original feedback to have been redacted by
// this exact closure generation. Does not assert whole-account completion.
const {optional,lock}=require('./account-cleanup-context');
exports.redactAudit=async function(raw,{closureId,generation,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{
  await lock(tx,closureId,generation);const row=await optional(tx,'audit',id);
  if(!row)return {handled:false,missing:true,complete:false};
  if(row.action!=='reviewCatalogFeedback'||typeof row.targetId!=='string'||!row.targetId||row.targetId.length>100)throw Error('FORBIDDEN');
  const feedback=await optional(tx,'catalogFeedback',row.targetId),marker=feedback?.cleanupMarker;
  if(!feedback||marker?.closureId!==closureId||marker?.generation!==generation||feedback.userId!==''||feedback.status!=='cancelled')throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  if(row.subjectCleanup?.closureId===closureId&&row.subjectCleanup.generation===generation)return {handled:true,alreadyProcessed:true,complete:false};
  if(row.subjectCleanup||row.result?.id!==row.targetId)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const data={actorId:row.actorId||'',action:row.action,targetId:row.targetId,time:row.time||now,result:{id:row.targetId,status:'cancelled',revision:feedback.revision},subjectCleanup:{closureId,generation,time:now}};
  await tx.collection('audit').doc(id).set({data});
  return {handled:true,alreadyProcessed:false,complete:false};
 });
};
