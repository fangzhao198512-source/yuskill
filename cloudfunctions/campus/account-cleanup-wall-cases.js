// Internal-only own-party detachment. Reported content and other parties' cases
// remain intact; target snapshots and free-text references require other stages.
const {optional,lock}=require('./account-cleanup-context');
exports.detach=async function(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['reports','appeals'].includes(collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};
  const field=collection==='reports'?'reporterId':'authorId',markerKey=collection==='reports'?'reporterCleanup':'authorCleanup';
  if(row[markerKey]?.closureId===closureId&&row[markerKey]?.generation===generation)return {handled:true,alreadyProcessed:true,complete:false};if(row[field]!==closure.userId||row[markerKey])throw Error('FORBIDDEN');
  const marker={closureId,generation,time:now};
  if(collection==='reports')await tx.collection('reports').doc(id).update({data:{reporterId:'',reason:'',reporterCleanup:marker}});
  else{if(!['posts','comments'].includes(row.collection)||typeof row.targetId!=='string'||!row.targetId)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');await tx.collection('appeals').doc(id).set({data:{authorId:'',collection:row.collection,targetId:row.targetId,postId:row.postId||'',status:'withdrawn',reason:'',resolution:'',snapshot:null,time:row.time||now,withdrawnAt:now,authorCleanup:marker}})}
  return {handled:true,alreadyProcessed:false,complete:false};
 });
};
exports.redactReportContext=async function(raw,{closureId,generation,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{await lock(tx,closureId,generation);const row=await optional(tx,'reports',id);if(!row)return {handled:false,missing:true,complete:false};
  if(!['posts','comments'].includes(row.collection)||typeof row.targetId!=='string'||!row.targetId||typeof row.postId!=='string'||!row.postId)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const target=await optional(tx,row.collection,row.targetId),parent=row.collection==='comments'?await optional(tx,'posts',row.postId):target;
  if(!target||!parent||(row.collection==='posts'?row.targetId!==row.postId:target.postId!==row.postId))throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  const same=m=>m?.closureId===closureId&&m?.generation===generation,withdrawn=r=>same(r.cleanupMarker)&&r.authorId===''&&r.status==='deleted';
  const targetOwned=withdrawn(target),parentOwned=row.collection==='comments'&&withdrawn(parent);if(!targetOwned&&!parentOwned)throw Error('CLEANUP_DEPENDENCY_REQUIRED');
  if((targetOwned&&row.targetCleanup&&!same(row.targetCleanup))||(parentOwned&&row.parentCleanup&&!same(row.parentCleanup)))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const targetNeeded=targetOwned&&!same(row.targetCleanup),parentNeeded=parentOwned&&!same(row.parentCleanup);if(!targetNeeded&&!parentNeeded)return {handled:true,alreadyProcessed:true,manualReviewRequired:!!row.contextTextReviewRequired,complete:false};
  const source=row.snapshot;if(!source||typeof source!=='object'||Array.isArray(source)||Object.keys(source).some(k=>!['text','parentText','school','status'].includes(k))||typeof source.text!=='string'||(source.parentText!==undefined&&typeof source.parentText!=='string'))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const marker={closureId,generation,time:now},manualReviewRequired=!!(row.reason||row.resolution),patch={snapshot:{...source,...(targetNeeded?{text:''}:{}),...(parentNeeded?{parentText:''}:{})},contextTextReviewRequired:manualReviewRequired||!!row.contextTextReviewRequired};if(targetNeeded)patch.targetCleanup=marker;if(parentNeeded)patch.parentCleanup=marker;
  await tx.collection('reports').doc(id).update({data:patch});return {handled:true,alreadyProcessed:false,removedTargetText:targetNeeded,removedParentText:parentNeeded,manualReviewRequired:patch.contextTextReviewRequired,complete:false};
 });
};
