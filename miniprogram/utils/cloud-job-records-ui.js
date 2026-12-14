const tabs={jobIntents:'jobIntentMine',jobFeedback:'jobLocationFeedbackMine'};
const stamp=n=>{const d=new Date(Number(n)+28800000);return Number.isFinite(d.getTime())?d.toISOString().slice(0,16).replace('T',' '):''};
module.exports.install=function(page){
 const load=page.onLoad,unload=page.onUnload,tab=page.tab,message=page.openMessage,share=page.onShareAppMessage;
 page.onLoad=function(o){this.jobRecordsEpoch=0;this.setData({jobRecords:[],jobRecordsPage:-1,jobRecordsMore:false,jobRecordsLoaded:false,jobRecordsError:''});return load.call(this,o)};
 page.loadJobRecords=async function(n=0){
  const current=this.data.tab,action=tabs[current],session=this.cloudSession,epoch=this.jobRecordsEpoch;
  if(!action)return;
  const active=()=>!this.cloudDisposed&&session===this.cloudSession&&epoch===this.jobRecordsEpoch&&current===this.data.tab;
  try{const r=await this.cloudRequest(action,{page:n});if(!active())return;
   const rows=new Map((n?this.data.jobRecords:[]).map(x=>[x.id,x]));
   for(const row of r.data)rows.set(row.id,{...row,timeLabel:stamp(row.time),startLabel:stamp(row.snapshot?.startsAt),choiceLabel:{matched:'与原岗位地址一致',different:'与原岗位地址不一致',changed:'工作地点发生变更'}[row.choice]||'',statusLabel:current==='jobIntents'?(row.status==='interested'?'已保存个人意向':'已取消个人意向'):(row.status==='pending'?'待核查':'已处理')});
   this.setData({jobRecords:[...rows.values()],jobRecordsPage:n,jobRecordsMore:!!r.hasMore,jobRecordsLoaded:true,jobRecordsError:''});
  }catch(e){if(active())this.setData({jobRecordsError:e.message||'记录暂时无法读取，请重试',...(e.code==='FORBIDDEN'?{jobRecords:[],jobRecordsMore:false,jobRecordsLoaded:false}:{})})}
 };
 page.openJobRecords=function(e){if(!this.cloudActive)return;const target=e?.currentTarget?.dataset?.target||'jobIntents';if(!tabs[target])return;return this.cloudRun(async()=>{this.saveDraft(true);this.jobRecordsEpoch++;this.setData({tab:target,detail:null,cloudJobDetail:null,foodDetail:null,jobRecords:[],jobRecordsPage:-1,jobRecordsMore:false,jobRecordsLoaded:false,jobRecordsError:''});await this.loadJobRecords(0)})};
 page.moreJobRecords=function(){return this.cloudRun(()=>this.loadJobRecords(this.data.jobRecordsPage+1))};
 page.refreshJobRecords=function(){return this.cloudRun(async()=>{this.jobRecordsEpoch++;await this.loadJobRecords(0)})};
 page.tab=function(e){if(this.cloudActive)this.jobRecordsEpoch++;return tab.call(this,e)};
 page.openMessage=function(e){const m=this.cloudActive&&(this.cloudMessages||[])[Number(e.currentTarget.dataset.index)];if(!m?.jobParticipant)return message.call(this,e);return this.cloudRun(async()=>{await this.cloudRequest('readMessage',{id:m.id});m.read=true;this.paintCloud();this.jobRecordsEpoch++;this.setData({tab:'jobFeedback',detail:null,cloudJobDetail:null,foodDetail:null,jobRecords:[],jobRecordsPage:-1,jobRecordsMore:false,jobRecordsLoaded:false,jobRecordsError:''});await this.loadJobRecords(0)})};
 page.onShareAppMessage=function(e){if(this.cloudActive&&tabs[this.data.tab])return {title:'校园生活交流',path:'/pages/index/index?backend=cloud',imageUrl:'/assets/share-campus-v2.png'};return share&&share.call(this,e)};
 page.onUnload=function(){this.jobRecordsEpoch++;return unload&&unload.call(this)};
 return page;
};
