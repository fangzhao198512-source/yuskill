// Internal execution primitive, intentionally not a public action. This handles
// only own-content withdrawal, not files, cases, counters or account completion.
const {lock}=require('./account-cleanup-context'),{withdraw,owners}=require('./account-cleanup-content');
exports.run=async function(raw,{closureId,generation,collection,limit=10},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!Object.prototype.hasOwnProperty.call(owners,collection)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('INVALID');
 const initial=await raw.runTransaction(tx=>lock(tx,closureId,generation)),owner=owners[collection],query={ [owner]:initial.closure.userId };
 // Always read the first remaining batch. An offset would skip records as
 // already-withdrawn records leave the ownership query after each commit.
 const candidates=(await raw.collection(collection).where(query).limit(limit).get()).data;
 let changed=0,replayed=0,missing=0;
 for(const row of candidates){const r=await withdraw(raw,{closureId,generation,collection,id:row._id},now);if(r.missing)missing++;else if(r.alreadyProcessed)replayed++;else if(r.handled)changed++}
 const counted=await raw.collection(collection).where(query).count();if(!Number.isSafeInteger(counted.total)||counted.total<0)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
 await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation);await tx.collection('accountClosures').doc(closureId).update({data:{contentProgress:{...(closure.contentProgress||{}),[collection]:{lastBatchChanged:changed,lastBatchReplayed:replayed,lastBatchMissing:missing,remainingObserved:counted.total,observedAt:now}}}})});
 return {phase:'own-content',collection,selected:candidates.length,changed,replayed,missing,remainingObserved:counted.total,emptyAtRead:counted.total===0,complete:false,filesChecked:false};
};
