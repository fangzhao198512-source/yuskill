const assert=require('node:assert/strict'),{createHandler}=require('../cloudfunctions/campus'),{createDb}=require('./helpers/doc-db');
(async()=>{
 const {db,put,rows}=createDb();put('users','student',{name:'同学'});put('users','admin',{name:'审核'});put('admins','admin',{role:'moderator'});put('users','stranger',{name:'其他'});
 let uid='student';const call=createHandler({database:()=>db,getWXContext:()=>({OPENID:uid}),openapi:{security:{async msgSecCheck(){return {errCode:0,result:{suggest:'pass'}}}}}});
 const req={action:'submitCatalogFeedback',campus:'齐鲁师范学院 · 章丘校区',type:'信息纠错',note:'校区名称需核实',sourceUrl:'https://example.edu.cn/info',requestId:'catalog_feedback_001'};
 const results=await Promise.all([call(req),call(req)]);assert(results.every(x=>x.ok));const id=results[0].data.id;assert.equal(rows.get('users:student').catalogFeedbackCount,1);
 assert.equal((await call({...req,note:'不同内容'})).code,'INVALID');assert.equal((await call({...req,requestId:'catalog_bad_url_01',sourceUrl:'https://user:password@example.com'})).code,'INVALID');
 uid='stranger';assert.equal((await call({action:'catalogFeedbackList'})).data.length,0);assert.equal((await call({action:'catalogFeedbackList',review:true})).code,'FORBIDDEN');
 const review={action:'reviewCatalogFeedback',id,status:'resolved',resolution:'根据官网核实；目录将在核对后更新',revision:0,confirmed:true,requestId:'catalog_review_0001'};
 assert.equal((await call(review)).code,'FORBIDDEN');uid='admin';assert.equal((await call({...review,confirmed:false})).code,'INVALID');assert((await call(review)).ok);assert((await call(review)).ok);
 assert.equal((await call({...review,requestId:'catalog_review_0002'})).code,'STALE_CATALOG_FEEDBACK');assert.equal([...rows.keys()].filter(k=>k.startsWith('messages:')).length,1);
 assert(![...rows.keys()].some(k=>k.startsWith('classes:')||k.startsWith('schools:')),'feedback must never create classes or alter authoritative catalog');
 uid='student';assert.equal((await call({action:'catalogFeedbackList'})).data[0].status,'resolved');const second=await call({...req,requestId:'catalog_feedback_002'});assert(second.ok);put('users','student',{name:'同学',accountState:'closing'});assert.equal((await call({...req,requestId:'catalog_closed_001'})).code,'ACCOUNT_CLOSING');uid='admin';const noticeCount=[...rows.keys()].filter(k=>k.startsWith('messages:')).length;assert.equal((await call({...review,id:second.data.id,requestId:'catalog_closed_review'})).code,'STALE_CATALOG_FEEDBACK');assert.equal(rows.get('catalogFeedback:'+second.data.id).status,'pending');assert.equal([...rows.keys()].filter(k=>k.startsWith('messages:')).length,noticeCount);
 console.log('catalog feedback: private ownership, concurrent replay/quota, URL validation, moderator confirmation/version, notices and no automatic directory mutation passed');
})().catch(e=>{console.error(e);process.exit(1)});
