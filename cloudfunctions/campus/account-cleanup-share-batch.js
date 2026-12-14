// Internal-only link and event scans have independent server cursors.
// Observed rounds do not certify final erasure or whole-account completion.
const {lock}=require('./account-cleanup-context'),visitor=require('./account-cleanup-share-visitor');
function progress(closure,generation,field){const p=closure[field];if(!p)return {generation,revision:0,round:1,cursor:'',ended:false};if(p.generation!==generation||!Number.isInteger(p.revision)||p.revision<1||!Number.isInteger(p.round)||p.round<1||typeof p.ended!=='boolean'||!/^([a-f0-9]{64})?$/.test(p.cursor))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');return p}
async function scan(raw,{closureId,generation,limit=5,restart=false},now,eventMode){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!Number.isInteger(limit)||limit<1||limit>10||typeof restart!=='boolean'||!Number.isSafeInteger(now)||now<0)throw Error('INVALID');
 const field=eventMode?'shareEventProgress':'shareVisitorProgress',done=eventMode?'eventRoundFinished':'existingLinksRoundFinished',collection=eventMode?'shareEvents':'shareLinks';
 const {closure}=await raw.runTransaction(tx=>lock(tx,closureId,generation)),before=progress(closure,generation,field);if(restart&&!before.ended)throw Error('INVALID');if(before.ended&&!restart)return {alreadyObserved:true,round:before.round,[done]:true,complete:false,orphanCoverageVerified:false};
 const round=before.round+(restart?1:0),cursor=restart?'':before.cursor,query=cursor?{_id:raw.command.gt(cursor)}:{},rows=(await raw.collection(collection).where(query).orderBy('_id','asc').limit(limit+1).get()).data,selected=rows.slice(0,limit);let changed=0,replayed=0,blocked=0,unmatched=0,orphans=0;
 for(const row of selected){if(eventMode){const r=await visitor.redactEvent(raw,{closureId,generation,id:row._id},now);if(r.missing)blocked++;else if(r.unmatched)unmatched++;else if(r.alreadyProcessed)replayed++;else if(r.handled)changed++;if(r.parentMissing)orphans++}else{const r=await visitor.redact(raw,{closureId,generation,linkId:row._id},now);if(r.missingLink)blocked++;else{changed+=r.changed;replayed+=r.replayed}}}
 const advance=blocked===0,nextCursor=advance&&selected.length?selected[selected.length-1]._id:cursor,ended=advance&&rows.length<=limit;
 await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation);if(progress(closure,generation,field).revision!==before.revision)throw Error('CLEANUP_BATCH_CHANGED');await tx.collection('accountClosures').doc(closureId).update({data:{[field]:{generation,revision:before.revision+1,round,cursor:nextCursor,ended,lastBatchChanged:changed,lastBatchReplayed:replayed,lastBatchBlocked:blocked,lastBatchUnmatched:unmatched,lastBatchOrphans:orphans,observedAt:now}}})});
 return {round,selected:selected.length,changed,replayed,blocked,unmatched,orphans,advanced:advance,[done]:ended,complete:false,orphanCoverageVerified:false};
};

exports.run=(raw,task,now=Date.now())=>scan(raw,task,now,false);
exports.runEvents=(raw,task,now=Date.now())=>scan(raw,task,now,true);
