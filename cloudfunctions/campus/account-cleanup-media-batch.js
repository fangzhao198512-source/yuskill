// Internal-only registered-path rounds. Cursor progress is server-owned and a
// completed round is never proof of an empty storage prefix or settled uploads.
const crypto=require('node:crypto'),{lock}=require('./account-cleanup-context'),registry=require('./account-cleanup-media-registry');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function progress(row,generation,authority){
 const p=row.registryCleanupProgress;if(!p)return {generation,revision:0,round:1,cursor:'',ended:false,authorityHash:hash(authority)};
 if(p.generation!==generation||!Number.isInteger(p.revision)||p.revision<1||!Number.isInteger(p.round)||p.round<1||typeof p.ended!=='boolean'||!/^([a-f0-9]{64})?$/.test(p.cursor)||p.authorityHash!==hash(authority))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');return p;
}
exports.run=async function(raw,cloud,{closureId,generation,limit=5,restart=false},{authority},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!Number.isInteger(limit)||limit<1||limit>10||typeof restart!=='boolean'||typeof authority!=='string'||!/^[A-Za-z0-9][A-Za-z0-9.-]{2,240}$/.test(authority)||!Number.isSafeInteger(now)||now<0||typeof cloud?.deleteFile!=='function')throw Error('INVALID');
 const initial=await raw.runTransaction(tx=>lock(tx,closureId,generation)),before=progress(initial.closure,generation,authority);
 if(restart&&!before.ended)throw Error('INVALID');if(before.ended&&!restart)return {alreadyObserved:true,round:before.round,roundFinished:true,complete:false,inFlightSettled:false,prefixSweepDone:false};
 const round=before.round+(restart?1:0),cursor=restart?'':before.cursor,query={userId:initial.closure.userId};if(cursor)query._id=raw.command.gt(cursor);
 const rows=(await raw.collection('mediaFiles').where(query).orderBy('_id','asc').limit(limit+1).get()).data,selected=rows.slice(0,limit);let checked=0,blocked=0;
 for(const row of selected){const r=await registry.remove(raw,cloud,{closureId,generation,id:row._id},{authority},now);if(r.registeredPathChecked)checked++;else blocked++}
 const advance=blocked===0,nextCursor=advance&&selected.length?selected[selected.length-1]._id:cursor,ended=advance&&rows.length<=limit;
 await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),current=progress(closure,generation,authority);if(current.revision!==before.revision)throw Error('CLEANUP_BATCH_CHANGED');await tx.collection('accountClosures').doc(closureId).update({data:{registryCleanupProgress:{generation,revision:before.revision+1,round,cursor:nextCursor,ended,authorityHash:hash(authority),lastBatchChecked:checked,lastBatchBlocked:blocked,observedAt:now}}})});
 return {round,selected:selected.length,checked,blocked,advanced:advance,roundFinished:ended,complete:false,inFlightSettled:false,prefixSweepDone:false};
};
