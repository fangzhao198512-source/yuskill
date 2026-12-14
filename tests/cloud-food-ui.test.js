const assert=require('node:assert/strict'),{install}=require('../miniprogram/utils/cloud-food-ui');
let school='school-a',calls=[],hold=null,failList=false,failReviews=false,forbidden=false,photos=[];
global.wx={previewImage:x=>photos.push(x)};
function create(){return install({data:{foodBudgets:['不限','20','40','60']},setData(v){Object.assign(this.data,v)},onLoad(){this.cloudActive=true;this.cloudSession={snapshot:()=>({currentSchool:school})}},food(){this.demoFood=true},openFood(){},closeFood(){},selectSchool(){school='school-b'},saveDraft(){},cloudSchoolName:x=>'学校 '+x,toast(){},paintCloud(){},openMessage(){this.otherMessage=true},async cloudRun(fn){try{await fn()}catch(e){this.error=e}},async cloudRequest(action,args){calls.push({action,...args});if(hold)return hold;
 if(action==='foodList'){if(failList)throw Error('offline');return args.offset===0?{data:[],nextOffset:30,hasMore:true}:{data:[{id:'store',name:'店铺'}],nextOffset:31,hasMore:false}}
 if(action==='foodDetail'){if(forbidden)throw Object.assign(Error('不可见'),{code:'FORBIDDEN'});return {data:{id:args.id,ownReview:null}}}
 if(action==='foodReviews'){if(forbidden)throw Object.assign(Error('不可见'),{code:'FORBIDDEN'});if(failReviews)throw Error('offline');return {data:[{id:'review-'+args.page,authorSchool:'school-a',imageRefs:['ref']}],hasMore:args.page===0}}
 if(action==='foodReviewImages')return {data:[{url:'https://signed.example/fresh'}]};if(action==='readMessage')return {ok:true};throw Error(action);
 }})}
(async()=>{
 let p=create();await p.onLoad();p.setData({cloudFoodArea:' 北门 ',cloudFoodBudget:1,cloudFoodSort:'price'});await p.food();
 assert.deepEqual(calls.at(-1),{action:'foodList',school:'school-a',sort:'price',area:'北门',maxPrice:20,offset:0});assert(p.data.cloudFoodLoaded);assert(p.data.cloudFoodMore);assert.equal(p.data.foodStores.length,0);
 failList=true;await p.moreCloudFood();assert.equal(p.data.cloudFoodOffset,30);assert.match(p.data.cloudFoodError,/offline/);failList=false;await p.retryCloudFood();assert.equal(calls.at(-1).offset,30);assert.equal(p.data.foodStores[0].id,'store');assert(!p.data.cloudFoodMore);
 await p.openFood({currentTarget:{dataset:{id:'store'}}});assert.equal(p.data.foodDetail.reviews.length,1);failReviews=true;await p.moreCloudFoodReviews();assert.equal(p.data.cloudFoodReviewsPage,0);failReviews=false;await p.moreCloudFoodReviews();assert.equal(calls.at(-1).page,1);assert.equal(p.data.foodDetail.reviews.length,2);
 await p.previewCloudFoodPhotos({currentTarget:{dataset:{id:'review-0'}}});assert.equal(photos.length,1);assert.equal(calls.at(-1).action,'foodReviewImages');assert.deepEqual(photos[0].urls,['https://signed.example/fresh']);
 let resolve;hold=new Promise(r=>resolve=r);const reading=p.loadCloudFoodReviews(2);p.closeFood();resolve({data:[{id:'late'}],hasMore:false});await reading;assert.equal(p.data.foodDetail,null);hold=null;
 hold=new Promise(r=>resolve=r);const listing=p.loadCloudFood(30);await p.selectSchool();resolve({data:[{id:'wrong-school'}],nextOffset:31,hasMore:false});await listing;assert.equal(p.data.foodStores.length,0);assert.equal(p.data.tab,'wall');hold=null;
 school='school-a';p=create();await p.onLoad();await p.food();await p.openFood({currentTarget:{dataset:{id:'store'}}});forbidden=true;await p.moreCloudFoodReviews();assert.equal(p.data.foodDetail,null);assert.equal(p.error.code,'FORBIDDEN');forbidden=false;
 p.cloudMessages=[{id:'message',foodStoreId:'store',read:false}];await p.openMessage({currentTarget:{dataset:{index:0}}});assert(p.cloudMessages[0].read);assert.equal(p.data.foodDetail.id,'store');
 hold=new Promise(r=>resolve=r);const preview=p.previewCloudFoodPhotos({currentTarget:{dataset:{id:'review-0'}}});p.closeFood();resolve({data:[{url:'https://signed.example/late'}]});await preview;assert.equal(photos.length,1);hold=null;
 p.cloudActive=false;p.food();assert(p.demoFood);
 console.log('美食公开页面：空批次继续、失败原偏移重试、筛选、详情分页、图片即时鉴权、关闭/换校迟到响应隔离、隐藏拒绝、消息直达与演示分流通过（模拟API）。');
})().catch(e=>{console.error(e);process.exit(1)});
