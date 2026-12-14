const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)?v:'';
const postId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(v)&&v!=='__proto__'?v:'';
const entries=require('./cloud-share-entry');
const generic=()=>({title:'校内说说 · 校园里的小事都有回声',path:'/pages/index/index?backend=cloud',imageUrl:'/assets/share-campus-v2.png'});
exports.token=token;
exports.install=function(page){
 const load=page.onLoad,detail=page.loadCloudDetail,originalShare=page.onShareAppMessage,run=page.cloudRun,show=page.onShow;
 page.onLoad=function(options={}){entries.ack(options);this.cloudShareOptions={...options};this.cloudReferralSources={};this.cloudShareCard=null;this.cloudShareEpoch=(this.cloudShareEpoch||0)+1;this.setData({shareReady:false,shareBusy:false,shareError:'',shareStatsOpen:false,shareStats:[]});return load.call(this,options)};
 page.consumeCloudShare=function(){if(this.cloudDisposed||this.data.cloudBusy||!entries.peek())return;if(!this.cloudActive){if(typeof this.saveDraft==='function')this.saveDraft();return this.onLoad(entries.take())}if(!this.cloudDraftScope)return;const options=entries.take();this.cloudShareOptions=options;return this.cloudRun(()=>this.openCloudShare(options))};
 page.cloudRun=async function(work){await run.call(this,work);await this.consumeCloudShare()};
 page.onShow=function(){if(!this.cloudActive&&show)show.call(this);return this.consumeCloudShare()};
 page.retryCloud=function(){if(this.data.cloudBusy)return;try{if(this.cloudDraftScope)this.saveDraft(true)}catch(e){this.setData({cloudError:e.message});return}return this.onLoad({...this.cloudShareOptions,backend:'cloud'})};
 page.loadCloudDetail=async function(id){this.cloudShareCard=null;this.cloudShareEpoch++;this.setData({shareReady:false,shareBusy:false,shareError:''});return detail.call(this,id)};
 page.openCloudShare=async function(options){if(options.invite)return this.openCloudClassInvite(options.invite);const id=postId(options.post);if(!id)return;let source=token(options.source),school='';if(source){try{const r=await this.cloudRequest('resolvePostShare',{token:source,postId:id});if(r.data.postId!==id)throw new Error('分享目标不一致');school=r.data.school}catch(e){if(!['SHARE_UNAVAILABLE','FORBIDDEN'].includes(e.code))throw e;source='';this.toast('分享来源已失效，正在重新检查帖子权限')}}
  // The normal post endpoint independently enforces visibility even without attribution.
  const p=(await this.cloudRequest('post',{postId:id})).data;school=p.school||school;
  if(source)this.cloudReferralSources[id]=source;
  if(school&&this.cloudSession.snapshot().schools.some(s=>s.id===school)){this.cloudSession.chooseSchool(school,{makeDefault:false});this.resetCloudMap();await this.cloudSession.loadFeed();this.paintCloud()}
  this.setData({tab:'wall'});await this.loadCloudDetail(id);
 };
 page.preparePostShare=function(){if(this.data.shareBusy||this.data.cloudBusy||!this.data.detail)return;const id=this.data.detail.id,epoch=++this.cloudShareEpoch;this.setData({shareBusy:true,shareReady:false,shareError:''});this.cloudSharePreparation=(async()=>{try{const r=await this.cloudRequest('preparePostShare',{postId:id,renew:true});if(this.cloudDisposed||epoch!==this.cloudShareEpoch||!this.data.detail||this.data.detail.id!==id)return;this.cloudShareCard={postId:id,...r.data};this.setData({shareReady:true})}catch(e){if(!this.cloudDisposed&&epoch===this.cloudShareEpoch)this.setData({shareError:e.message})}finally{if(!this.cloudDisposed&&epoch===this.cloudShareEpoch)this.setData({shareBusy:false})}})();return this.cloudSharePreparation};
 page.onShareAppMessage=function(e){if(!this.cloudActive)return originalShare.call(this,e);const c=this.cloudShareCard;if(!c||!this.data.detail||c.postId!==this.data.detail.id||c.expiresAt<=Date.now())return generic();return {title:c.title,path:c.path,imageUrl:c.imageUrl}};
 page.showShareStats=function(){return this.cloudRun(async()=>{const r=await this.cloudRequest('shareStats',{page:0});this.setData({shareStats:r.data,shareStatsPage:0,shareStatsMore:!!r.hasMore,shareStatsOpen:true})})};
 page.moreShareStats=function(){return this.cloudRun(async()=>{if(!this.data.shareStatsMore)return;const next=this.data.shareStatsPage+1,r=await this.cloudRequest('shareStats',{page:next}),items=new Map((this.data.shareStats||[]).map(x=>[x.id,x]));r.data.forEach(x=>items.set(x.id,x));this.setData({shareStats:[...items.values()],shareStatsPage:next,shareStatsMore:!!r.hasMore})})};
 page.closeShareStats=function(){this.setData({shareStatsOpen:false})};
 page.revokeShare=function(e){return this.cloudRun(async()=>{const id=e.currentTarget.dataset.id;if(!await this.confirmCloud('停用这个分享来源？','停用后不再记录新来源，帖子本身仍按原权限提供浏览。'))return;await this.cloudRequest('revokePostShare',{id});this.cloudShareCard=null;this.setData({shareReady:false,shareStats:this.data.shareStats.map(x=>x.id===id?{...x,active:false}:x)})})};
 return page;
};
