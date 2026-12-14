// Internal-only: authority must come from trusted deployment configuration.
// This handles known references, not a complete storage-prefix sweep.
const crypto=require('node:crypto'),{optional,lock}=require('./account-cleanup-context');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function validateFiles(files,uid,authority){
 if(typeof authority!=='string'||!/^[A-Za-z0-9][A-Za-z0-9.-]{2,240}$/.test(authority)||!Array.isArray(files)||files.length>200)throw Error('CLEANUP_STORAGE_SCOPE_INVALID');
 const prefix='cloud://'+authority+'/campus-media/'+hash(uid)+'/';
 if(files.some(x=>typeof x!=='string'||!x.startsWith(prefix)||!/^[a-f0-9]{64}-[a-f0-9]{64}\.(png|jpg)$/.test(x.slice(prefix.length))))throw Error('CLEANUP_STORAGE_SCOPE_INVALID');
 return [...new Set(files)];
}
async function removeKnown(raw,cloud,{closureId,generation,collection,id},{authority},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!['posts','foodReviews'].includes(collection)||typeof id!=='string'||!id||id.length>100||typeof cloud?.deleteFile!=='function'||!Number.isSafeInteger(now)||now<0)throw Error('INVALID');
 const leaseId=crypto.randomUUID();
 const claim=await raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),r=await optional(tx,collection,id);if(!r||r.cleanupMarker?.closureId!==closureId||r.cleanupMarker?.generation!==generation||r.status!=='deleted'||(collection==='posts'?(!Array.isArray(r.images)||r.images.length>0):(r.hasPublished||r.pending!==null||r.published!==null)))throw Error('CLEANUP_RECORD_NOT_READY');const files=validateFiles(r.cleanupFileRefs||[],closure.userId,authority);if(!files.length)return {empty:true};if(r.cleanupFileLease?.until>now)return {busy:true};const fingerprint=hash(JSON.stringify(files));await tx.collection(collection).doc(id).update({data:{cleanupFileLease:{id:leaseId,until:now+60000,fingerprint}}});return {files,fingerprint}});
 if(claim.empty)return {knownRefsDeleted:true,remainingFiles:0,complete:false,prefixSweepDone:false};
 if(claim.busy)return {busy:true,complete:false,prefixSweepDone:false};
 const batch=claim.files.slice(0,20),result=await cloud.deleteFile({fileList:batch});
 if(!Array.isArray(result?.fileList))throw Error('CLEANUP_STORAGE_UNCONFIRMED');
 const succeeded=new Set(batch.filter(file=>{const matches=result.fileList.filter(x=>x?.fileID===file);return matches.length===1&&matches[0].status===0}));
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),r=await optional(tx,collection,id);if(!r||r.cleanupMarker?.closureId!==closureId||r.cleanupMarker?.generation!==generation||r.cleanupFileLease?.id!==leaseId)throw Error('CLEANUP_FILE_LEASE_CHANGED');const files=validateFiles(r.cleanupFileRefs||[],closure.userId,authority);if(hash(JSON.stringify(files))!==claim.fingerprint||r.cleanupFileLease.fingerprint!==claim.fingerprint)throw Error('CLEANUP_FILE_LEASE_CHANGED');const remaining=files.filter(f=>!succeeded.has(f));await tx.collection(collection).doc(id).update({data:{cleanupFileRefs:remaining,cleanupFileLease:null,knownRefsDeletedAt:remaining.length?0:now,cleanupFileReceipt:{deletedCount:(r.cleanupFileReceipt?.deletedCount||0)+succeeded.size,lastCheckedAt:now}}});return {knownRefsDeleted:remaining.length===0,deletedThisBatch:succeeded.size,remainingFiles:remaining.length,complete:false,prefixSweepDone:false}});
}
exports.validateFiles=validateFiles;exports.removeKnown=removeKnown;
