const crypto=require('node:crypto');
const key=(uid,id)=>crypto.createHash('sha256').update('reaction:'+uid+':'+id).digest('hex');
const view=(post,row)=>({likes:Number.isInteger(post.likeCount)?Math.max(0,post.likeCount):0,liked:!!(row&&row.liked),saved:!!(row&&row.saved),reactionRevision:row&&row.revision||0,lastReactionRequestId:row&&row.lastRequestId||''});
async function handle(e,c){
 if(!['reactionStatus','setReaction'].includes(e.action))return null;
 const {db,uid,now,get,optional,clean,visible}=c,id=clean(e.postId,100),recordId=key(uid,id);
 if(e.action==='reactionStatus'){
  const user=await get(db,'users',uid),post=await optional(db,'posts',id);if(!post||!visible(post,user))throw new Error('FORBIDDEN');return {ok:true,data:view(post,await optional(db,'postReactions',recordId))};
 }
 const field=e.field;if(!['like','save'].includes(field)||typeof e.active!=='boolean'||!Number.isInteger(e.revision)||e.revision<0)throw new Error('INVALID');const requestId=clean(e.requestId,100);if(!/^[A-Za-z0-9_-]{8,100}$/.test(requestId))throw new Error('INVALID');
 return db.runTransaction(async tx=>{
  const user=await get(tx,'users',uid),post=await optional(tx,'posts',id),row=await optional(tx,'postReactions',recordId);
  if(!post||e.active&&!visible(post,user)||!e.active&&!visible(post,user)&&!row)throw new Error('FORBIDDEN');const canView=visible(post,user),result=(p,r)=>{const value=view(p,r);if(!canView)delete value.likes;return value};
  if(row&&row.lastRequestId===requestId){if(row.lastField!==field||row.lastActive!==e.active)throw new Error('INVALID');return {ok:true,data:result(post,row)}}
  const revision=row&&row.revision||0;if(revision!==e.revision)throw new Error('STALE_REACTION');if(user.bannedUntil>now&&e.active)throw new Error('BANNED');
  const name=field==='like'?'liked':'saved',before=!!(row&&row[name]);
  const record={userId:uid,postId:id,liked:!!(row&&row.liked),saved:!!(row&&row.saved),[name]:e.active,revision:revision+1,lastRequestId:requestId,lastField:field,lastActive:e.active,time:now};
  const count=post.likeCount===undefined?0:post.likeCount;if(!Number.isSafeInteger(count)||count<0)throw new Error('INVALID');const likes=Math.max(0,count+(field==='like'&&before!==e.active?(e.active?1:-1):0));
  await tx.collection('postReactions').doc(recordId).set({data:record});if(field==='like'&&before!==e.active)await tx.collection('posts').doc(id).update({data:{likeCount:likes}});
  return {ok:true,data:result({...post,likeCount:likes},record)};
 });
}
module.exports={handle,key,view};
