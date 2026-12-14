const rules=require('./rules'),special=require('./structured');
const rank=(a,b)=>b.heat-a.heat||b.time-a.time||b.id.localeCompare(a.id);
async function handle(e,c){
 if(e.action!=='hotspotCandidates')return null;
 const {db,u,uid,now,clean,visible,projectPosts}=c,school=clean(e.school,100),day=rules.bjDay(now),offset=e.offset===undefined?0:e.offset;
 if(e.day!==undefined&&e.day!==day)throw new Error('HOTSPOTS_DAY_CHANGED');if(!Number.isInteger(offset)||offset<0||offset>1000000)throw new Error('INVALID');
 const campus=(await db.collection('schools').doc(school).get()).data;if(!campus.enabled)throw new Error('FORBIDDEN');
 const start=Date.parse(day+'T00:00:00+08:00'),query={school,status:'published',time:db.command.gte(start).and(db.command.lte(now))};if(u.school!==school)query.onlyLocal=false;
 const rows=(await db.collection('posts').where(query).orderBy('time','desc').orderBy('_id','desc').skip(offset).limit(31).get()).data;
 const candidates=rows.slice(0,30).filter(p=>visible(p,u)&&special.recommendable(p,now));
 const scored=await Promise.all(candidates.map(async p=>{const count=await db.collection('comments').where({postId:p._id,status:'published'}).count(),likes=p.likeCount===undefined?0:p.likeCount;if(!Number.isSafeInteger(count.total)||count.total<0||!Number.isSafeInteger(likes)||likes<0)throw new Error('SERVICE_UNAVAILABLE');return {post:p,id:p._id,time:p.time,commentCount:count.total,heat:likes+2*count.total}}));
 const best=scored.sort(rank).slice(0,3),posts=await projectPosts(best.map(x=>x.post),uid);
 return {ok:true,data:posts.map((p,i)=>({...p,heat:best[i].heat,approvedCommentCount:best[i].commentCount})),day,school,asOf:now,scanned:Math.min(rows.length,30),nextOffset:offset+Math.min(rows.length,30),hasMore:rows.length>30};
}
module.exports={handle,rank};
