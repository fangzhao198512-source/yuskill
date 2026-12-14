function point(value){return value&&value.crs==='GCJ02'&&Number.isFinite(value.latitude)&&Number.isFinite(value.longitude)&&Math.abs(value.latitude)<=90&&Math.abs(value.longitude)<=180}
function entry(post,now){
 const s=post.structured;if(!s||!['buddy','lost'].includes(s.type)||!point(s.location))return null;
 const closed=!!post.resolved||!!post.expiresAt&&post.expiresAt<=now||s.type==='buddy'&&(!Number.isFinite(s.deadline)||s.deadline<=now);
 return {id:'post:'+post._id,targetId:post._id,type:'校园帖子',title:s.type==='buddy'?s.activity+'搭子':(s.mode==='found'?'拾获：':'寻找：')+s.item,subtype:s.type==='buddy'?'找搭子':'失物招领',summary:typeof post.text==='string'?post.text.slice(0,120):'',school:post.school,time:post.time,closed,location:{latitude:s.location.latitude,longitude:s.location.longitude,name:s.location.name||s.place,address:s.location.address||'',crs:'GCJ02'}};
}
async function handle(e,c){
 if(!['mapFeed','foodMapFeed'].includes(e.action))return null;const {db,u,now,get,clean,visible}=c,school=clean(e.school,100),page=e.page===undefined?0:e.page;
 if(!Number.isInteger(page)||page<0||page>10000||e.onlyOpen!==undefined&&typeof e.onlyOpen!=='boolean')throw new Error('INVALID');
 const campus=await get(db,'schools',school);if(!campus.enabled)throw new Error('INVALID');
 if(e.action==='foodMapFeed'){const r=await db.collection('foodStores').where({school,status:'published'}).orderBy('time','desc').orderBy('_id','desc').skip(page*30).limit(31).get();return {ok:true,data:r.data.slice(0,30).filter(s=>point(s.location)).map(s=>({id:'food:'+s._id,targetId:s._id,type:'校园美食',subtype:'校园美食',title:s.name,summary:s.address,school:s.school,time:s.time,closed:false,location:{latitude:s.location.latitude,longitude:s.location.longitude,name:s.name,address:s.address,crs:'GCJ02'}})),hasMore:r.data.length>30,page}}
 const query={school,status:'published',hasMapLocation:true};if(u.school!==school)query.onlyLocal=false;
 const result=await db.collection('posts').where(query).orderBy('time','desc').skip(page*30).limit(31).get();
 return {ok:true,data:result.data.slice(0,30).filter(p=>visible(p,u)).map(p=>entry(p,now)).filter(p=>p&&(e.onlyOpen===false||!p.closed)),hasMore:result.data.length>30,page};
}
module.exports={handle,point,entry};
