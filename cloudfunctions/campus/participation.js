const types=['我发布的','我评论的','我收藏的','我报名的','我认领的'];
async function handle(e,c){
 if(e.action!=='participation')return null;
 const page=e.page===undefined?0:e.page;if(!Number.isInteger(page)||page<0||page>10000)throw new Error('INVALID');
 const {db,uid,u,optional,visible,publicPost}=c,filter=e.filter||'全部';if(filter!=='全部'&&!types.includes(filter))throw new Error('INVALID');
 const sources=[['posts',{authorId:uid,status:'published'},'我发布的'],['comments',{authorId:uid,status:'published'},'我评论的'],['postReactions',{userId:uid,saved:true},'我收藏的'],['buddyRegistrations',{userId:uid},'我报名的'],['lostClaims',{claimantId:uid},'我认领的']].filter(x=>filter==='全部'||x[2]===filter);
 const groups=await Promise.all(sources.map(async([collection,query,label])=>{const result=await db.collection(collection).where(query).orderBy('time','desc').skip(page*30).limit(31).get();return {label,rows:result.data.slice(0,30),more:result.data.length>30}}));
 const candidates=new Map();for(const group of groups)for(const row of group.rows){const id=group.label==='我发布的'?row._id:row.postId;if(!id)continue;let entry=candidates.get(id);if(!entry){entry={labels:[],time:row.time||0};candidates.set(id,entry)}if(!entry.labels.includes(group.label))entry.labels.push(group.label);entry.time=Math.max(entry.time,row.time||0)}
 const items=await Promise.all([...candidates].map(async([id,entry])=>{const post=await optional(db,'posts',id);if(!post||!visible(post,u))return null;return {...publicPost(post,uid),participationTypes:entry.labels,participationLabel:entry.labels.join(' · '),participationTime:entry.time}}));
 const ordered=items.filter(Boolean).sort((a,b)=>b.participationTime-a.participationTime||b.time-a.time||a.id.localeCompare(b.id));return {ok:true,data:ordered,hasMore:groups.some(g=>g.more),page,scope:'recent'};
}
module.exports={handle};
