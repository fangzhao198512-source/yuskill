const crypto=require('node:crypto');
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const idFor=(uid,ref,contentHash)=>hash('media-file:'+uid+':'+ref+':'+contentHash);
async function ensure(tx,{uid,ref,image,found,cloudPath,now},optional){
 const id=idFor(uid,ref,image.hash),old=await optional(tx,'mediaFiles',id);
 if(old){if(old.userId!==uid||old.ref!==ref||old.contentHash!==image.hash||old.cloudPath!==cloudPath||!['pending','ready'].includes(old.status))throw Error('CONTENT_UNAVAILABLE');if(old.status==='ready'&&(!old.fileID?.startsWith('cloud://')||!old.fileID.endsWith('/'+cloudPath)||!Number.isFinite(old.checkedAt)))throw Error('CONTENT_UNAVAILABLE');return {id,row:old,created:false}}
 const ready=found?.status==='ready';if(ready&&(!found.fileID?.startsWith('cloud://')||!found.fileID.endsWith('/'+cloudPath)||!Number.isFinite(found.checkedAt)))throw Error('CONTENT_UNAVAILABLE');
 const row={userId:uid,ref,contentHash:image.hash,cloudPath,status:ready?'ready':'pending',time:found?.time||now,createdAt:now,...(ready?{fileID:found.fileID,checkedAt:found.checkedAt,source:'legacy-cache'}:{source:'upload'})};await tx.collection('mediaFiles').doc(id).set({data:row});return {id,row,created:true};
}
exports.idFor=idFor;exports.ensure=ensure;
