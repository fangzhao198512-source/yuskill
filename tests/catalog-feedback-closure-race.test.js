const assert=require('node:assert/strict'),feedback=require('../cloudfunctions/campus/catalog-feedback'),{createDb}=require('./helpers/doc-db');
(async()=>{
 const state=createDb(),{db,put,rows}=state;put('users','student',{name:'同学'});put('users','admin',{name:'审核'});put('admins','admin',{role:'moderator'});put('catalogFeedback','feedback',{userId:'student',campus:'校区',type:'信息纠错',note:'PRIVATE',status:'pending',revision:0,time:1});
 let close=true;const get=async(tx,col,id)=>{const value=(await tx.collection(col).doc(id).get()).data;if(close&&col==='users'&&id==='student'){close=false;put('users','student',{name:'同学',accountState:'closing'})}return value},optional=async(tx,col,id)=>{try{return await get(tx,col,id)}catch(e){if(e.code==='DOCUMENT_NOT_FOUND')return null;throw e}},clean=(v,n)=>{if(typeof v!=='string'||!v.trim()||v.length>n)throw Error('INVALID');return v.trim()};
 await assert.rejects(feedback.handle({action:'reviewCatalogFeedback',id:'feedback',requestId:'catalog_race_review_1',status:'resolved',revision:0,resolution:'已核实',confirmed:true},{db,uid:'admin',now:100,optional,get,clean,admin:async()=>{}}),/STALE_CATALOG_FEEDBACK/);
 assert.equal(state.conflicts,1);assert.equal(rows.get('catalogFeedback:feedback').status,'pending');assert.equal([...rows.keys()].filter(k=>k.startsWith('messages:')||k.startsWith('audit:')).length,0);
 console.log('catalog feedback concurrent recipient closure: transaction conflict rechecks account and prevents review, audit and notice writes');
})().catch(e=>{console.error(e);process.exit(1)});
