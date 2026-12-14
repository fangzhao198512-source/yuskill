// Internal-only. Never appoints a successor or changes another account's role.
const {optional,lock}=require('./account-cleanup-context'),accountGuard=require('./account-guard');
exports.revoke=async function(raw,{closureId,generation,successorId=''},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||typeof successorId!=='string'||successorId.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),row=await optional(tx,'admins',closure.userId);if(!row)return {handled:false,missing:true,complete:false};if(row.cleanupMarker?.closureId===closureId&&row.cleanupMarker.generation===generation&&row.role==='revoked')return {handled:true,alreadyProcessed:true,complete:false};if(row.role!=='moderator'||row.cleanupMarker)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  if(!successorId||successorId===closure.userId)throw Error('CLEANUP_ADMIN_HANDOFF_REQUIRED');const successor=await optional(tx,'admins',successorId),user=await optional(tx,'users',successorId);if(successor?.role!=='moderator'||!user||accountGuard.state(user)!=='active')throw Error('CLEANUP_ADMIN_HANDOFF_REQUIRED');
  await tx.collection('admins').doc(closure.userId).set({data:{role:'revoked',revokedAt:now,cleanupMarker:{closureId,generation,time:now}}});return {handled:true,alreadyProcessed:false,complete:false};
 });
};
