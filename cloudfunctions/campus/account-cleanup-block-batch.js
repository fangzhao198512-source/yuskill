// Internal-only: scan users' block-list references, preserving other settings.
// Blocking now rejects closing targets; final verification remains separate.
const {lock}=require('./account-cleanup-context'),shared=require('./account-cleanup-shared');
function progress(closure,generation){const p=closure.blockReferenceProgress;if(!p)return {generation,revision:0,round:1,cursor:'',ended:false};if(p.generation!==generation||!Number.isInteger(p.revision)||p.revision<1||!Number.isInteger(p.round)||p.round<1||typeof p.cursor!=='string'||p.cursor.length>100||typeof p.ended!=='boolean')throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');return p}
exports.run=async function(raw,{closureId,generation,limit=10,restart=false},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!Number.isInteger(limit)||limit<1||limit>20||typeof restart!=='boolean')throw Error('INVALID');
 const {closure}=await raw.runTransaction(tx=>lock(tx,closureId,generation)),before=progress(closure,generation);if(restart&&!before.ended)throw Error('INVALID');if(before.ended&&!restart)return {alreadyObserved:true,round:before.round,existingUsersRoundFinished:true,complete:false};
 const round=before.round+(restart?1:0),cursor=restart?'':before.cursor,query=cursor?{_id:raw.command.gt(cursor)}:{},rows=(await raw.collection('users').where(query).orderBy('_id','asc').limit(limit+1).get()).data,selected=rows.slice(0,limit);let changed=0,removedReferences=0;
 for(const row of selected){const r=await shared.detach(raw,{closureId,generation,collection:'users',id:row._id},now);if(r.handled)changed++;removedReferences+=r.removedReferences||0}
 const nextCursor=selected.length?selected[selected.length-1]._id:cursor,ended=rows.length<=limit;
 await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation);if(progress(closure,generation).revision!==before.revision)throw Error('CLEANUP_BATCH_CHANGED');await tx.collection('accountClosures').doc(closureId).update({data:{blockReferenceProgress:{generation,revision:before.revision+1,round,cursor:nextCursor,ended,lastBatchChanged:changed,lastBatchRemovedReferences:removedReferences,observedAt:now}}})});
 return {round,selected:selected.length,changed,removedReferences,existingUsersRoundFinished:ended,complete:false};
};
