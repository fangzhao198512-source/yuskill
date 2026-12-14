const crypto=require('node:crypto');
const registry=require('./media-registry');
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const MAX_BYTES=900*1024;
function decode(value){
 if(typeof value!=='string'||value.length>Math.ceil(MAX_BYTES/3)*4||!value.length||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value))throw new Error('INVALID');
 const buffer=Buffer.from(value,'base64');if(!buffer.length||buffer.length>MAX_BYTES||buffer.toString('base64')!==value)throw new Error('INVALID');
 const png=buffer.length>24&&buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 const jpeg=buffer.length>4&&buffer[0]===255&&buffer[1]===216&&buffer[buffer.length-2]===255&&buffer[buffer.length-1]===217;
 if(!png&&!jpeg)throw new Error('INVALID');return {buffer,type:png?'image/png':'image/jpeg',extension:png?'png':'jpg',hash:digest(buffer)};
}
async function inspect(cloud,decoded){
 let result;try{result=await cloud.openapi.security.imgSecCheck({media:{contentType:decoded.type,value:decoded.buffer}})}catch(e){throw Object.assign(new Error(Number(e.errCode??e.errcode)===87014?'CONTENT_BLOCKED':'CONTENT_UNAVAILABLE'),{providerCode:Number.isInteger(Number(e.errCode??e.errcode))?Number(e.errCode??e.errcode):null})}
 const code=result&&(result.errCode??result.errcode);if(Number(code)===87014)throw new Error('CONTENT_BLOCKED');
 if(code===undefined||code===null||Number(code)!==0)throw Object.assign(new Error('CONTENT_UNAVAILABLE'),{providerCode:Number.isInteger(Number(code))?Number(code):null});
 return {contentHash:decoded.hash,checkedAt:Date.now()};
}
function refs(value){if(value===undefined)return [];if(!Array.isArray(value)||value.length>3||value.some(x=>typeof x!=='string'||!/^[a-f0-9]{64}$/.test(x))||new Set(value).size!==value.length)throw new Error('INVALID');return value}
function assets(user,ids){return ids.map(id=>{const asset=(user.mediaAssets||[]).find(x=>x.ref===id&&x.status==='ready');if(!asset||!asset.fileID||!asset.checkedAt||!asset.contentHash)throw new Error('FORBIDDEN');return {ref:asset.ref,fileID:asset.fileID,contentHash:asset.contentHash,checkedAt:asset.checkedAt}})}
const fingerprint=items=>digest(JSON.stringify(items.map(x=>[x.ref,x.fileID,x.contentHash,x.checkedAt])));
async function handle(e,c){
 if(!['uploadImage','checkImage','postImages'].includes(e.action))return null;
 const {cloud,db,uid,u,now,get,optional,clean,admin,visible}=c;
 if(e.action==='postImages'){
  const p=await optional(db,'posts',clean(e.postId,100));if(!p||p.status==='deleted')throw new Error('FORBIDDEN');
  if(e.review===true)await admin(uid);else if(p.authorId!==uid&&!visible(p,u))throw new Error('FORBIDDEN');
  const images=p.images||[];if(!images.length)return {ok:true,data:[]};
  const result=await cloud.getTempFileURL({fileList:images.map(x=>({fileID:x.fileID,maxAge:300}))});
  if(!Array.isArray(result.fileList)||result.fileList.length!==images.length)throw new Error('CONTENT_UNAVAILABLE');
  const urls=images.map(x=>{const r=result.fileList.find(r=>r.fileID===x.fileID);if(!r||Number(r.status)!==0||typeof r.tempFileURL!=='string'||!r.tempFileURL.startsWith('https://'))throw new Error('CONTENT_UNAVAILABLE');return {ref:x.ref,url:r.tempFileURL}});
  return {ok:true,data:urls};
 }
 if(e.action==='checkImage'){
  await admin(uid);const image=decode(e.base64);await inspect(cloud,image);
  if(e.probeStorage===true){
   const path='deployment-probes/server-image-'+crypto.randomUUID()+'.'+image.extension;
   const stored=await cloud.uploadFile({cloudPath:path,fileContent:image.buffer});
   if(!stored||typeof stored.fileID!=='string')throw new Error('CONTENT_UNAVAILABLE');
   const signed=await cloud.getTempFileURL({fileList:[{fileID:stored.fileID,maxAge:300}]});const entry=signed.fileList&&signed.fileList[0];return {ok:true,data:{checked:true,bytes:image.buffer.length,probe:{path,fileID:stored.fileID},serverCanSign:!!entry&&Number(entry.status)===0&&typeof entry.tempFileURL==='string'&&entry.tempFileURL.startsWith('https://')}};
  }
  return {ok:true,data:{checked:true,bytes:image.buffer.length}};
 }
 if(!c.uploadsEnabled)throw new Error('CONTENT_UNAVAILABLE');
 if(!u.school||!u.verifiedAt)throw new Error('FORBIDDEN');if(u.bannedUntil>now)throw new Error('BANNED');
 const image=decode(e.base64),request=clean(e.requestId,100);if(!/^[A-Za-z0-9_-]{8,100}$/.test(request))throw new Error('INVALID');
 const ref=digest('media:'+uid+':'+request),day=new Date(now+8*3600000).toISOString().slice(0,10),cloudPath='campus-media/'+digest(uid)+'/'+ref+'-'+image.hash+'.'+image.extension;
 const prior=await db.runTransaction(async tx=>{
  const user=await get(tx,'users',uid);if(!user.school||!user.verifiedAt||user.bannedUntil>now)throw new Error('FORBIDDEN');
  const records=user.mediaAssets||[],found=records.find(x=>x.ref===ref);if(found&&found.contentHash!==image.hash)throw new Error('INVALID');
  const tracked=await registry.ensure(tx,{uid,ref,image,found,cloudPath,now},optional);if(found)return found;
  const count=user.mediaDay===day?user.mediaCount||0:0;if(tracked.created&&count>=20)throw new Error('MEDIA_LIMIT');
  const asset=tracked.row.status==='ready'?{ref,contentHash:image.hash,status:'ready',time:tracked.row.time,checkedAt:tracked.row.checkedAt,fileID:tracked.row.fileID}:{ref,contentHash:image.hash,status:'pending',time:now};
  await tx.collection('users').doc(uid).update({data:{mediaAssets:records.filter(x=>x.time>now-7*86400000).slice(-59).concat(asset),...(tracked.created?{mediaDay:day,mediaCount:count+1}:{})}});return asset;
 });
 if(prior.status==='ready')return {ok:true,data:{ref}};
 const checked=await inspect(cloud,image);
 // Only server writes this path; a request ID cannot change its bytes.
 const stored=await cloud.uploadFile({cloudPath,fileContent:image.buffer});
 if(!stored||typeof stored.fileID!=='string'||!stored.fileID.startsWith('cloud://')||!stored.fileID.endsWith('/'+cloudPath))throw new Error('CONTENT_UNAVAILABLE');
 await db.runTransaction(async tx=>{const user=await get(tx,'users',uid),records=user.mediaAssets||[],asset=records.find(x=>x.ref===ref);if(!asset||asset.contentHash!==image.hash)throw new Error('INVALID');const id=registry.idFor(uid,ref,image.hash),registered=await get(tx,'mediaFiles',id);if(registered.userId!==uid||registered.cloudPath!==cloudPath||registered.contentHash!==image.hash||!['pending','ready'].includes(registered.status))throw Error('CONTENT_UNAVAILABLE');await tx.collection('mediaFiles').doc(id).update({data:{status:'ready',fileID:stored.fileID,checkedAt:checked.checkedAt}});await tx.collection('users').doc(uid).update({data:{mediaAssets:records.map(x=>x.ref===ref?{...x,...checked,status:'ready',fileID:stored.fileID}:x)}})});
 return {ok:true,data:{ref}};
}
module.exports={handle,refs,assets,fingerprint,decode,inspect,MAX_BYTES};
