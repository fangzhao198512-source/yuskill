// Internal-only indirect cleanup. The original student's record must already be
// withdrawn by this closure generation. Publisher-side copies need other stages.
const {optional,lock}=require('./account-cleanup-context');
exports.redact=async function(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['recruitmentRequests','audit'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};
  const intent=['recordJobIntent','cancelJobIntent'].includes(row.action),feedback=['submitJobLocationFeedback','reviewJobLocationFeedback'].includes(row.action),review=row.action==='reviewJobLocationFeedback';
  if((!intent&&!feedback)||(collection==='audit'&&!review))throw Error('FORBIDDEN');
  const targetId=collection==='audit'?row.targetId:intent?row.intentId:row.feedbackId;
  if(typeof targetId!=='string'||!targetId||targetId.length>100)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const source=await optional(tx,intent?'jobIntents':'jobLocationFeedback',targetId),m=source?.cleanupMarker;
  if(!source||m?.closureId!==closureId||m?.generation!==generation||source.userId!==''||source.status!=='withdrawn')throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  if(row.subjectCleanup?.closureId===closureId&&row.subjectCleanup.generation===generation)return {handled:true,alreadyProcessed:true,complete:false};
  if(row.subjectCleanup||(!review&&row.actorId!==closure.userId)||(row.jobId!==undefined&&row.jobId!==source.jobId))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const data={actorId:row.actorId===closure.userId?'':row.actorId||'',action:row.action,time:row.time||now,subjectCleanup:{closureId,generation,time:now}};
  if(collection==='audit')data.targetId=targetId;else{data[intent?'intentId':'feedbackId']=targetId;data.jobId=source.jobId}
  await tx.collection(collection).doc(id).set({data});return {handled:true,alreadyProcessed:false,complete:false};
 });
};
