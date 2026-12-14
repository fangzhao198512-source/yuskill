// Internal-only event tombstoning. Uses production event keys, never adds raw
// visitor IDs to events. Full scan coverage and final erasure are separate stages.
const {optional,lock}=require('./account-cleanup-context'),shares=require('./shares'),invites=require('./class-invites');
exports.redact=async function(raw,{closureId,generation,linkId},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!/^[a-f0-9]{64}$/.test(linkId||''))throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),link=await optional(tx,'shareLinks',linkId);if(!link)return {handled:false,missingLink:true,complete:false};if(!['post','class'].includes(link.type)||typeof link.targetId!=='string'||!link.targetId)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const fields=link.type==='post'?{open:'uniqueOpens',join:'uniqueJoins',claim:'uniqueClaims'}:{open:'uniqueOpens',apply:'uniqueApplications',approved:'uniqueApprovals'},key=link.type==='post'?shares.eventKey:invites.eventKey,patch={};let changed=0,replayed=0,missing=0,countersAlreadyRemoved=0;
  const retired=link.inviterId===''&&link.active===false&&link.cleanupMarker?.phase==='content-v1'&&/^[a-f0-9]{64}$/.test(link.cleanupMarker.closureId||'')&&Number.isInteger(link.cleanupMarker.generation)&&link.cleanupMarker.generation>0;
  for(const [action,field] of Object.entries(fields)){const id=key(linkId,closure.userId,action),event=await optional(tx,'shareEvents',id);if(!event){missing++;continue}if(event.cleanupMarker?.closureId===closureId&&event.cleanupMarker.generation===generation){replayed++;continue}
   if(event.cleanupMarker||event.linkId!==linkId||event.targetId!==link.targetId||event.action!==action||(link.type==='class'?event.type!=='class':event.type!==undefined&&event.type!=='post'))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
   if(link[field]===undefined&&retired)countersAlreadyRemoved++;else{if(!Number.isSafeInteger(link[field])||link[field]<1)throw Error('CLEANUP_COUNTER_MISMATCH');patch[field]=link[field]-1}
   await tx.collection('shareEvents').doc(id).set({data:{cleanupMarker:{closureId,generation,phase:'share-visitor-v1',time:now}}});changed++;
  }
  if(Object.keys(patch).length)await tx.collection('shareLinks').doc(linkId).update({data:patch});return {handled:true,changed,replayed,missing,countersAlreadyRemoved,complete:false};
 });
};
exports.redactEvent=async function(raw,{closureId,generation,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!/^[a-f0-9]{64}$/.test(id||''))throw Error('INVALID');
 return raw.runTransaction(async tx=>{const {closure}=await lock(tx,closureId,generation),event=await optional(tx,'shareEvents',id);if(!event)return {handled:false,missing:true,complete:false};
  if(event.cleanupMarker){const m=event.cleanupMarker;if(!['share-visitor-v1','share-event-v1'].includes(m.phase)||!/^[a-f0-9]{64}$/.test(m.closureId||'')||(!Number.isInteger(m.generation)||m.generation<1))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');return m.closureId===closureId&&m.generation===generation?{handled:true,alreadyProcessed:true,parentMissing:!!m.parentMissing,complete:false}:{handled:false,unmatched:true,complete:false}}
  const type=event.type===undefined||event.type==='post'?'post':event.type==='class'?'class':'';if(!type||!/^[a-f0-9]{64}$/.test(event.linkId||'')||typeof event.targetId!=='string'||!event.targetId)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');
  const fields=type==='post'?{open:'uniqueOpens',join:'uniqueJoins',claim:'uniqueClaims'}:{open:'uniqueOpens',apply:'uniqueApplications',approved:'uniqueApprovals'};if(!Object.prototype.hasOwnProperty.call(fields,event.action))throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');const key=type==='post'?shares.eventKey:invites.eventKey;if(key(event.linkId,closure.userId,event.action)!==id)return {handled:false,unmatched:true,complete:false};
  const link=await optional(tx,'shareLinks',event.linkId);let countersAlreadyRemoved=false;if(link){if(link.type!==type||link.targetId!==event.targetId)throw Error('CLEANUP_REFERENCE_FORMAT_INVALID');const field=fields[event.action],retired=link.inviterId===''&&link.active===false&&link.cleanupMarker?.phase==='content-v1'&&/^[a-f0-9]{64}$/.test(link.cleanupMarker.closureId||'')&&Number.isInteger(link.cleanupMarker.generation)&&link.cleanupMarker.generation>0;if(link[field]===undefined&&retired)countersAlreadyRemoved=true;else{if(!Number.isSafeInteger(link[field])||link[field]<1)throw Error('CLEANUP_COUNTER_MISMATCH');await tx.collection('shareLinks').doc(event.linkId).update({data:{[field]:link[field]-1}})}}
  await tx.collection('shareEvents').doc(id).set({data:{cleanupMarker:{closureId,generation,phase:'share-event-v1',parentMissing:!link,time:now}}});return {handled:true,alreadyProcessed:false,parentMissing:!link,countersAlreadyRemoved,complete:false};
 });
};
