// Search public content only. A continuation scans the next bounded batch;
// a page with no matches can still have more candidates to scan.
function publicText(post){const s=post.structured;return [post.text,s&&s.type,s&&s.activity,s&&s.date,s&&s.place,s&&s.item,s&&s.mode,s&&s.location&&s.location.name].filter(x=>typeof x==='string').join(' ').normalize('NFKC').toLocaleLowerCase()}
async function handle(e,c){
 if(e.action!=='searchPosts')return null;
 const {db,u,uid,clean,visible,projectPosts}=c,school=clean(e.school,100),term=clean(e.query,80).normalize('NFKC').toLocaleLowerCase(),offset=e.offset===undefined?0:e.offset;
 if(!Number.isInteger(offset)||offset<0||offset>1000000)throw new Error('INVALID');const record=(await db.collection('schools').doc(school).get()).data;if(!record.enabled)throw new Error('FORBIDDEN');
 const query={school,status:'published'};if(u.school!==school)query.onlyLocal=false;
 const rows=(await db.collection('posts').where(query).orderBy('time','desc').skip(offset).limit(101).get()).data,found=[];let consumed=0;
 for(const post of rows.slice(0,100)){consumed++;if(visible(post,u)&&publicText(post).includes(term))found.push(post);if(found.length===30)break}
 return {ok:true,data:await projectPosts(found,uid),nextOffset:offset+consumed,hasMore:consumed<rows.length,scanned:consumed,query:e.query.trim(),school};
}
module.exports={handle,publicText};
