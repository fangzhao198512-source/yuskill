// Internal-only, fixed attribution selectors. This never appoints admins,
// changes student membership or declares full account cleanup complete.
const {lock}=require('./account-cleanup-context'),audit=require('./account-cleanup-audit-actor'),shared=require('./account-cleanup-shared');
const kinds={auditActor:['audit','actorId',audit.detach],auditAdmin:['audit','adminId',audit.detach],classRequestReviewer:['classRequests','reviewedBy',audit.detachReviewer],classApplicationReviewer:['classApplications','reviewedBy',audit.detachReviewer],classReportReviewer:['classMemberReports','reviewedBy',audit.detachReviewer],classAppealReviewer:['classMemberAppeals','reviewedBy',audit.detachReviewer],classCreator:['classes','creatorId',shared.detach],classVerifier:['classes','verifiedBy',shared.detach],foodAuthor:['foodStores','authorId',shared.detach]};
exports.run=async function(raw,{closureId,generation,kind,limit=10},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||typeof kind!=='string'||!Object.prototype.hasOwnProperty.call(kinds,kind)||!Number.isInteger(limit)||limit<1||limit>20)throw Error('INVALID');
 const [collection,field,apply]=kinds[kind],{closure}=await raw.runTransaction(tx=>lock(tx,closureId,generation)),query={[field]:closure.userId},rows=(await raw.collection(collection).where(query).limit(limit).get()).data;let changed=0,replayed=0,missing=0,notReferenced=0;
 for(const row of rows){const r=await apply(raw,{closureId,generation,collection,id:row._id},now);if(r.missing)missing++;else if(r.alreadyProcessed)replayed++;else if(r.notReferenced)notReferenced++;else if(r.handled)changed++}
 const count=await raw.collection(collection).where(query).count();if(!Number.isSafeInteger(count.total)||count.total<0)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
 await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation);await tx.collection('accountClosures').doc(closureId).update({data:{attributionProgress:{...(closure.attributionProgress||{}),[kind]:{lastBatchChanged:changed,lastBatchReplayed:replayed,lastBatchMissing:missing,lastBatchNotReferenced:notReferenced,remainingObserved:count.total,observedAt:now}}}})});
 return {kind,selected:rows.length,changed,replayed,missing,notReferenced,remainingObserved:count.total,emptyAtRead:count.total===0,complete:false};
};
