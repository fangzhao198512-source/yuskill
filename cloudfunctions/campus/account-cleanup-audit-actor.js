// Internal-only attribution detachment. Other parties' evidence/results remain
// intact and require their own retention and free-text review stages.
const {optional,lock}=require('./account-cleanup-context');
exports.detach=async function(raw,{closureId,generation,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,'audit',id);if(!row)return {handled:false,missing:true,complete:false};const same=m=>m?.closureId===closureId&&m?.generation===generation,patch={};let previously=false;
  for(const [field,marker] of [['actorId','actorCleanup'],['adminId','adminCleanup']]){if(same(row[marker]))previously=true;if(row[field]===closure.userId){if(row[marker]&&!same(row[marker]))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');patch[field]='';patch[marker]={closureId,generation,time:now}}}
  if(!Object.keys(patch).length){if(previously)return {handled:true,alreadyProcessed:true,manualReviewRequired:!!row.auditTextReviewRequired,complete:false};throw Error('FORBIDDEN')}
  patch.auditTextReviewRequired=!!(row.auditTextReviewRequired||row.reason||row.resolution||row.evidence||row.result||row.snapshot);await tx.collection('audit').doc(id).update({data:patch});return {handled:true,alreadyProcessed:false,manualReviewRequired:patch.auditTextReviewRequired,complete:false};
 });
};
exports.detachReviewer=async function(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['classRequests','classApplications','classMemberReports','classMemberAppeals'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};const same=row.reviewerCleanup?.closureId===closureId&&row.reviewerCleanup.generation===generation;if(same)return {handled:true,alreadyProcessed:true,manualReviewRequired:!!row.reviewerTextReviewRequired,complete:false};if(row.reviewedBy===undefined||row.reviewedBy==='')return {handled:false,notReferenced:true,complete:false};if(row.reviewedBy!==closure.userId||row.reviewerCleanup)throw Error('FORBIDDEN');
  const manualReviewRequired=!!(row.reason||row.reviewReason);await tx.collection(collection).doc(id).update({data:{reviewedBy:'',reviewerCleanup:{closureId,generation,time:now},reviewerTextReviewRequired:manualReviewRequired}});return {handled:true,alreadyProcessed:false,manualReviewRequired,complete:false};
 });
};
