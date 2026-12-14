// Internal-only content withdrawal. Cases, indirect snapshots and files require
// separate cleanup stages; this module never reports the whole account complete.
const {optional,lock,fileRefs}=require('./account-cleanup-context');
const owners={posts:'authorId',comments:'authorId',jobs:'authorId',recruiters:'userId',lostClaims:'claimantId',shareLinks:'inviterId',classRequests:'creatorId',classApplications:'userId',schoolRequests:'userId',messages:'userId',catalogFeedback:'userId',jobIntents:'userId',jobLocationFeedback:'userId'};
async function withdraw(raw,{closureId,generation,collection,id},now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(closureId||'')||!Number.isInteger(generation)||generation<1||!Object.prototype.hasOwnProperty.call(owners,collection)||typeof id!=='string'||!id||id.length>100)throw Error('INVALID');
 return raw.runTransaction(async tx=>{
  const {closure}=await lock(tx,closureId,generation),row=await optional(tx,collection,id);if(!row)return {handled:false,missing:true,complete:false};if(row.cleanupMarker?.closureId===closureId&&row.cleanupMarker.generation===generation)return {handled:true,alreadyProcessed:true,fileCount:(row.cleanupFileRefs||[]).length,complete:false};if(row[owners[collection]]!==closure.userId)throw Error('FORBIDDEN');
  const marker={closureId,generation,phase:'content-v1',time:now},common={time:row.time||now,cleanupMarker:marker},revision=(row.revision||0)+1;let data;
  if(collection==='posts')data={...common,authorId:'',authorSchool:'',school:row.school||'',name:'已注销同学',text:'',status:'deleted',anonymous:true,images:[],structured:null,privateLost:null,commentsClosed:true,resolved:true,resolvedAt:now,deletedAt:now,likeCount:row.likeCount||0,buddyCount:row.buddyCount||0,claimCount:row.claimCount||0,cleanupFileRefs:fileRefs(row,row.images||[])};
  else if(collection==='comments')data={...common,postId:row.postId,authorId:'',authorSchool:'',name:'已注销同学',text:'',status:'deleted',privateContact:'',contactConsent:false,replyToId:'',deletedAt:now};
  else if(collection==='jobs')data={...common,authorId:'',recruiterId:row.recruiterId,school:row.school||row.details?.school||'',status:'closed',revision,moderationRevision:(row.moderationRevision||0)+1,details:{school:row.details?.school||'',jobType:row.details?.jobType||'parttime'},subjectSnapshot:{revision:row.subjectSnapshot?.revision||0},expiresAt:row.expiresAt||now,closedAt:now};
  else if(collection==='recruiters')data={...common,userId:'',application:null,status:'closed',revision,moderationRevision:(row.moderationRevision||0)+1,credits:row.credits||0,creditRevision:(row.creditRevision||0)+1};
  else if(collection==='lostClaims')data={...common,postId:row.postId,claimantId:'',description:'',contact:'',consent:false,status:'withdrawn',revision};
  else if(collection==='shareLinks')data={...common,type:row.type,targetId:row.targetId,school:row.school||'',inviterId:'',token:'',active:false,revokedAt:now,expiresAt:now};
  else if(collection==='classRequests')data={...common,creatorId:'',school:row.school||'',status:'cancelled',revision};
  else if(collection==='classApplications')data={...common,classId:row.classId,userId:'',school:'',note:'',status:'cancelled',revision,consent:false};
  else if(collection==='schoolRequests')data={...common,userId:'',school:'',status:'cancelled'};
  else if(collection==='catalogFeedback')data={...common,userId:'',campus:'',type:row.type||'',note:'',sourceUrl:'',resolution:'',status:'cancelled',revision};
  else if(collection==='jobIntents')data={...common,userId:'',publisherId:'',studentSchool:'',jobId:row.jobId,status:'withdrawn',revision,generation:row.generation||0,snapshot:null,cancelledAt:now};
  else if(collection==='jobLocationFeedback')data={...common,userId:'',publisherId:'',studentSchool:'',jobId:row.jobId,status:'withdrawn',revision,generation:row.generation||0,snapshot:null,choice:'',note:'',reason:'',decision:''};
  else data={...common,userId:'',text:'',read:true};
  await tx.collection(collection).doc(id).set({data});return {handled:true,alreadyProcessed:false,fileCount:(data.cleanupFileRefs||[]).length,complete:false};
 });
}
exports.withdraw=withdraw;
exports.owners=Object.freeze({...owners});
