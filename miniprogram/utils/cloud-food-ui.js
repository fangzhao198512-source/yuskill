const foodMaps=require('./cloud-map');
// Public food reads always recheck server visibility; signed photos are fetched on demand.
module.exports.install=function(page){
 const load=page.onLoad,food=page.food,open=page.openFood,close=page.closeFood,choose=page.selectSchool,unload=page.onUnload,message=page.openMessage;
 page.resetCloudFood=function(){this.foodEpoch=(this.foodEpoch||0)+1;this.foodDetailEpoch=(this.foodDetailEpoch||0)+1;this.foodQuery=null;this.setData({foodStores:[],foodDetail:null,cloudFoodLoaded:false,cloudFoodError:'',cloudFoodOffset:0,cloudFoodMore:false,cloudFoodReviewsMore:false,cloudFoodReviewsPage:-1,cloudFoodDetailError:'',cloudFoodArea:'',cloudFoodBudget:0,cloudFoodSort:'rating'})};
 page.onLoad=function(options){this.resetCloudFood();return load.call(this,options)};
 page.loadCloudFood=async function(offset){
  const epoch=this.foodEpoch,session=this.cloudSession,q=this.foodQuery;
  if(!q)return;const active=()=>!this.cloudDisposed&&epoch===this.foodEpoch&&session===this.cloudSession&&q.school===session.snapshot().currentSchool;
  try{const r=await this.cloudRequest('foodList',{...q,offset});if(!active())return;
   if(!Array.isArray(r.data)||!Number.isInteger(r.nextOffset)||r.nextOffset<offset||r.hasMore&&r.nextOffset<=offset)throw Error('美食列表返回异常，请重试');
   const rows=new Map((offset?this.data.foodStores:[]).map(x=>[x.id,x]));r.data.forEach(x=>rows.set(x.id,x));
   this.setData({foodStores:[...rows.values()],cloudFoodOffset:r.nextOffset,cloudFoodMore:!!r.hasMore,cloudFoodLoaded:true,cloudFoodError:''});
  }catch(e){if(active())this.setData({cloudFoodError:e.message||'美食列表暂不可用，请重试'})}
 };
 page.food=function(e){if(!this.cloudActive)return food.call(this,e);return this.cloudRun(async()=>{
  this.saveDraft(true);const school=this.cloudSession.snapshot().currentSchool;if(!school)throw Error('请先选择开放校园');
  this.foodEpoch++;this.foodDetailEpoch++;this.foodQuery={school,sort:this.data.cloudFoodSort,area:this.data.cloudFoodArea.trim(),...([0,20,40,60][this.data.cloudFoodBudget]?{maxPrice:[0,20,40,60][this.data.cloudFoodBudget]}:{})};
  this.setData({tab:'food',foodStores:[],foodDetail:null,cloudFoodLoaded:false,cloudFoodError:'',cloudFoodOffset:0,cloudFoodMore:false});await this.loadCloudFood(0);
 })};
 page.cloudFoodInput=function(e){this.setData({cloudFoodArea:e.detail.value})};
 page.cloudFoodBudgetChange=function(e){const n=Number(e.detail.value);if(Number.isInteger(n)&&n>=0&&n<=3)this.setData({cloudFoodBudget:n})};
 page.cloudFoodSortChange=function(e){if(['rating','price'].includes(e.currentTarget.dataset.sort))this.setData({cloudFoodSort:e.currentTarget.dataset.sort})};
 page.moreCloudFood=function(){return this.cloudRun(()=>this.loadCloudFood(this.data.cloudFoodOffset))};
 page.retryCloudFood=function(){return this.cloudRun(()=>this.loadCloudFood(this.data.cloudFoodOffset))};
 page.loadCloudFoodDetail=async function(id){
  const epoch=++this.foodDetailEpoch,session=this.cloudSession;this.setData({foodDetail:null,cloudFoodDetailError:'',cloudFoodReviewsPage:-1,cloudFoodReviewsMore:false});
  const r=await this.cloudRequest('foodDetail',{id});if(this.cloudDisposed||epoch!==this.foodDetailEpoch||session!==this.cloudSession)return;
  this.setData({foodDetail:{...r.data,reviews:[],mapMarkers:foodMaps.point(r.data.location)?[{id:1,latitude:r.data.location.latitude,longitude:r.data.location.longitude,title:r.data.name}]:[]}});await this.loadCloudFoodReviews(0);
 };
 page.loadCloudFoodReviews=async function(n){
  const epoch=this.foodDetailEpoch,session=this.cloudSession,d=this.data.foodDetail;if(!d)return;
  const active=()=>!this.cloudDisposed&&epoch===this.foodDetailEpoch&&session===this.cloudSession&&this.data.foodDetail&&this.data.foodDetail.id===d.id;
  try{const r=await this.cloudRequest('foodReviews',{id:d.id,page:n});if(!active())return;
   const rows=new Map((n?this.data.foodDetail.reviews:[]).map(x=>[x.id,x]));r.data.forEach(x=>rows.set(x.id,{...x,school:this.cloudSchoolName(x.authorSchool)}));
   this.setData({foodDetail:{...this.data.foodDetail,reviews:[...rows.values()]},cloudFoodReviewsPage:n,cloudFoodReviewsMore:!!r.hasMore,cloudFoodDetailError:''});
  }catch(e){if(active()){if(e.code==='FORBIDDEN'){this.setData({foodDetail:null,foodStores:this.data.foodStores.filter(x=>x.id!==d.id)});throw e}this.setData({cloudFoodDetailError:e.message||'评价暂不可用，请重试'})}}
 };
 page.openFood=function(e){if(!this.cloudActive)return open.call(this,e);return this.cloudRun(()=>this.loadCloudFoodDetail(e.currentTarget.dataset.id))};
 page.closeFood=function(){if(!this.cloudActive)return close.call(this);this.foodDetailEpoch++;this.setData({foodDetail:null,cloudFoodDetailError:''})};
 page.moreCloudFoodReviews=function(){return this.cloudRun(()=>this.loadCloudFoodReviews(this.data.cloudFoodReviewsPage+1))};
 page.previewCloudFoodPhotos=function(e){return this.cloudRun(async()=>{
  const id=e.currentTarget.dataset.id,d=this.data.foodDetail,epoch=this.foodDetailEpoch;if(!d)return;
  const row=d.reviews.find(x=>x.id===id);if(!row)return;const r=await this.cloudRequest('foodReviewImages',{id});
  if(this.cloudDisposed||epoch!==this.foodDetailEpoch||!this.data.foodDetail||this.data.foodDetail.id!==d.id)return;
  const urls=r.data.map(x=>x.url);if(!urls.length)return this.toast('这条评价没有图片');wx.previewImage({current:urls[0],urls});
 })};
 page.openMessage=function(e){if(!this.cloudActive)return message.call(this,e);const m=(this.cloudMessages||[])[Number(e.currentTarget.dataset.index)];if(!m||!m.foodStoreId)return message.call(this,e);return this.cloudRun(async()=>{await this.cloudRequest('readMessage',{id:m.id});m.read=true;this.paintCloud();await this.loadCloudFoodDetail(m.foodStoreId)})};
 page.selectSchool=async function(...args){const before=this.cloudSession&&this.cloudSession.snapshot().currentSchool;await choose.apply(this,args);if(this.cloudActive&&this.cloudSession.snapshot().currentSchool!==before){this.resetCloudFood();if(this.data.tab==='food')this.setData({tab:'wall'})}};
 page.onUnload=function(){this.foodEpoch++;this.foodDetailEpoch++;if(unload)return unload.call(this)};
 return page;
};
