const crypto=require('node:crypto'),accountGuard=require('./account-guard');
const entries=user=>Array.isArray(user.blockedAuthors)?user.blockedAuthors.filter(b=>b&&typeof b.authorId==='string'&&typeof b.ref==='string'):[];
const isBlocked=(user,authorId)=>entries(user).some(b=>b.authorId===authorId);
async function handle(e,c){
 if(!['blockAuthor','unblockAuthor','listBlocked'].includes(e.action))return null;
 const {db,uid,u,now,get,optional,clean,visible}=c;
 if(e.action==='listBlocked')return {ok:true,data:entries(u).map(b=>({id:b.ref,name:b.name||'已屏蔽的账号',time:b.time||0}))};
 if(e.action==='unblockAuthor'){const ref=clean(e.id,100);return db.runTransaction(async tx=>{const user=await get(tx,'users',uid),before=entries(user),after=before.filter(b=>b.ref!==ref);if(after.length!==before.length)await tx.collection('users').doc(uid).update({data:{blockedAuthors:after}});return {ok:true}})}
 const commentId=e.commentId?clean(e.commentId,100):'',id=clean(commentId||e.postId,100);
 return db.runTransaction(async tx=>{const user=await get(tx,'users',uid),item=await get(tx,commentId?'comments':'posts',id),post=commentId?await get(tx,'posts',item.postId):item;if(item.authorId===uid)throw new Error('INVALID');const list=entries(user),old=list.find(b=>b.authorId===item.authorId);if(old)return {ok:true,id:old.ref};if(typeof item.authorId!=='string'||!item.authorId)throw Error('FORBIDDEN');const author=await optional(tx,'users',item.authorId);if(!author||accountGuard.state(author)!=='active')throw Error('FORBIDDEN');if(!visible(post,{...user,blockedAuthors:[]})||item.status!=='published')throw new Error('FORBIDDEN');if(list.length>=200)throw new Error('BLOCK_LIMIT');const ref=crypto.createHash('sha256').update('block:'+uid+':'+item.authorId).digest('hex');await tx.collection('users').doc(uid).update({data:{blockedAuthors:list.concat({authorId:item.authorId,ref,name:typeof item.name==='string'?item.name.slice(0,100):'同学',time:now})}});return {ok:true,id:ref}})
}
module.exports={handle,isBlocked};
