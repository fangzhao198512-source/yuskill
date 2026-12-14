const maps=require('./cloud-map');
const invoke=(name,args,active)=>require('./privacy-api').invoke(wx,name,args,active);
module.exports.install=function(page){
 const load=page.onLoad,reset=page.resetCloudMap,open=page.openMapEntry;
 page.resetCloudMap=function(options){reset.call(this,options);this.foodMapMore={posts:true,food:true};if(this.cloudActive)this.setData({mapFilters:['全部','找搭子','失物招领','校园美食']})};
 page.onLoad=function(options){const r=load.call(this,options);if(this.cloudActive)this.setData({mapFilters:['全部','找搭子','失物招领','校园美食']});return r};
 page.loadCloudMap=async function(n=0){
  if(n===0){this.cloudMapEpoch++;this.foodMapMore={posts:true,food:true};this.cloudMapItems=[];this.cloudMapPage=-1;this.cloudMapCentered=false;this.setData({mapHasMore:false,mapSelected:''});this.paintCloudMap()}
  if(n!==this.cloudMapPage+1)throw Error('地图分页已变化，请刷新');const epoch=this.cloudMapEpoch,session=this.cloudSession,school=session.snapshot().currentSchool,onlyOpen=this.data.mapOnlyOpen,sources={...this.foodMapMore};
  const results=await Promise.all([sources.posts?this.cloudRequest('mapFeed',{school,page:n,onlyOpen}):Promise.resolve({data:[],hasMore:false}),sources.food?this.cloudRequest('foodMapFeed',{school,page:n}):Promise.resolve({data:[],hasMore:false})]);
  if(this.cloudDisposed||epoch!==this.cloudMapEpoch||session!==this.cloudSession||school!==session.snapshot().currentSchool)return;
  for(const r of results)if(!Array.isArray(r.data))throw Error('地图数据暂不可用，请重试');
  const rows=new Map(this.cloudMapItems.map(x=>[x.id,x]));for(const r of results)for(const x of r.data)if(maps.point(x.location))rows.set(x.id,x);
  this.cloudMapItems=[...rows.values()];this.cloudMapPage=n;this.foodMapMore={posts:!!results[0].hasMore,food:!!results[1].hasMore};this.setData({mapHasMore:this.foodMapMore.posts||this.foodMapMore.food});this.paintCloudMap();
 };
 page.openMapEntry=function(e){if(!this.cloudActive)return open.call(this,e);const entry=this.data.mapEntries.find(x=>x.id===e.currentTarget.dataset.id);if(!entry||entry.type!=='校园美食')return open.call(this,e);return this.cloudRun(async()=>{try{await this.loadCloudFoodDetail(entry.targetId)}catch(err){if(err.code==='FORBIDDEN'){this.cloudMapItems=this.cloudMapItems.filter(x=>x.id!==entry.id);this.paintCloudMap()}throw err}})};
 page.chooseCloudFoodPoint=function(){return this.cloudRun(async()=>{const f=this.foodFormValue();if(!f||f.pending||this.foodComposeId)return;const epoch=this.foodComposeEpoch,session=this.cloudSession,key=this.foodDraftKey;let chosen;try{chosen=await invoke('chooseLocation',maps.point(f.location)?{latitude:f.location.latitude,longitude:f.location.longitude}:{},()=>!this.cloudDisposed&&epoch===this.foodComposeEpoch&&session===this.cloudSession&&key===this.foodDraftKey&&!!this.data.cloudFoodCompose)}catch(e){if(/cancel/i.test(e.errMsg||''))return;this.setData({cloudFoodComposeError:e.code?.startsWith('PRIVACY_')?e.message:'地图选点未完成，可以先填写详细地址，稍后再选点'});return}if(this.cloudDisposed||epoch!==this.foodComposeEpoch||session!==this.cloudSession||key!==this.foodDraftKey||!this.data.cloudFoodCompose)return;const point={latitude:chosen.latitude,longitude:chosen.longitude,name:(chosen.name||f.name||f.address||'').slice(0,100),address:(chosen.address||'').slice(0,200),crs:'GCJ02'};if(!maps.point(point)||!point.name)throw Error('请选定有效地点');try{this.updateCloudFoodForm({...this.foodFormValue(),location:point,address:f.address||point.address});this.setData({cloudFoodComposeError:''})}catch(e){this.setData({cloudFoodComposeError:e.message})}})};
 page.removeCloudFoodPoint=function(){if(this.data.cloudBusy)return;const f=this.foodFormValue();if(!f||f.pending)return;try{this.updateCloudFoodForm({...f,location:null})}catch(e){this.setData({cloudFoodComposeError:e.message})}};
 page.navigateCloudFood=function(){if(this.data.cloudBusy)return;const d=this.data.foodDetail,p=d&&d.location;if(!maps.point(p))return this.toast('这家店还没有可导航的地图位置');wx.openLocation({latitude:p.latitude,longitude:p.longitude,name:d.name,address:d.address,scale:16,fail:()=>this.toast('地图未能打开，请重试')})};
 return page;
};
