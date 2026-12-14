// Internal-only relation batch. Counter updates remain inside each detach
// transaction; observations here never certify the entire account as cleared.
const {lock}=require('./account-cleanup-context'),{detach,owners}=require('./account-cleanup-relations');
exports.run=async function(raw,{closureId,generation,collection,limit=10},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!Object.prototype.hasOwnProperty.call(owners,collection)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('INVALID');
 const {closure}=await raw.runTransaction(tx=>lock(tx,closureId,generation)),query={[owners[collection]]:closure.userId},candidates=(await raw.collection(collection).where(query).limit(limit).get()).data;
 let changed=0,replayed=0,missing=0,parentMissing=0;
 // Do not offset a query whose matched records disappear after every detach.
 for(const row of candidates){const r=await detach(raw,{closureId,generation,collection,id:row._id},now);if(r.missing)missing++;else if(r.alreadyProcessed)replayed++;else if(r.handled)changed++;if(r.parentMissing)parentMissing++}
 const counted=await raw.collection(collection).where(query).count();if(!Number.isSafeInteger(counted.total)||counted.total<0)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
 await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation);await tx.collection('accountClosures').doc(closureId).update({data:{relationProgress:{...(closure.relationProgress||{}),[collection]:{lastBatchChanged:changed,lastBatchReplayed:replayed,lastBatchMissing:missing,lastBatchParentMissing:parentMissing,remainingObserved:counted.total,observedAt:now}}}})});
 return {phase:'own-relations',collection,selected:candidates.length,changed,replayed,missing,parentMissing,remainingObserved:counted.total,emptyAtRead:counted.total===0,complete:false,filesChecked:false};
};
