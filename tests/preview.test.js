
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
let html=fs.readFileSync(require('node:path').join(__dirname,'../preview.html'),'utf8'),nodes={};
let document={querySelector:s=>nodes[s]||(nodes[s]={innerHTML:'',hidden:true,addEventListener(){},showModal(){},close(){}})};
let localStorage={getItem(){return null},setItem(){}};
let context={document,localStorage,console,Date,setTimeout,clearTimeout};context.window=context;vm.createContext(context);
for(let m of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(m[1],context);
assert(nodes['#app'].innerHTML.includes('校园新鲜事'));
vm.runInContext("C.tab({currentTarget:{dataset:{tab:'intern'}}})",context);
assert(nodes['#app'].innerHTML.includes('学生免费浏览'));assert(!nodes['#app'].innerHTML.includes('登记我的需求'));
vm.runInContext("C.tab({currentTarget:{dataset:{tab:'publish'}}});C.data.text='今天一起去图书馆';C.publish()",context);
assert(nodes['#app'].innerHTML.includes('今天一起去图书馆'));
vm.runInContext("C.state.current=exportsMap.store.schools[1];C.sync()",context);
assert(nodes['#app'].innerHTML.includes('正在浏览外校'));
console.log('预览脚本检查通过：首页渲染、实习只读、发帖、外校切换');

vm.runInContext("C.state.current=exportsMap.store.schools[0];C.sync()",context);
assert(nodes['#app'].innerHTML.includes('今日校园热点'));
assert(vm.runInContext('C.data.hotspots.length>0 && C.data.hotspots.length<=3',context));
vm.runInContext("C.filter({currentTarget:{dataset:{value:'校园互助'}}});C.detail({currentTarget:{dataset:{id:C.data.hotspots[0].id}}})",context);
assert(vm.runInContext('!!C.data.detail',context));
vm.runInContext("C.close();C.state.posts.forEach(p=>{p.time-=86400000*2});C.sync()",context);
assert.equal(vm.runInContext('C.data.hotspots.length',context),0);
console.log('热点检查通过：前三条、跨分类打开、过期空态');

vm.runInContext("C.state.user.counts={};C.state.user.day=exportsMap.rules.bjDay(Date.now());C.state.posts.unshift({id:'flow',school:C.state.user.school,authorSchool:C.state.user.school,name:'匿名同学',category:'找搭子',text:'一起自习',time:Date.now(),likes:4,comments:[],status:'published',owner:true});C.sync();C.detail({currentTarget:{dataset:{id:'flow'}}});C.data.comment='欢迎一起';C.sendComment();C.reply({currentTarget:{dataset:{id:C.data.detail.comments[0].id}}});C.data.comment='回复测试';C.sendComment()",context);
assert(vm.runInContext("C.data.detail.comments[1].parentId===C.data.detail.comments[0].id",context));
assert(vm.runInContext("C.data.detail.comments[1].name==='匿名同学'",context));
assert(vm.runInContext("C.state.user.counts.localComment===2",context));
vm.runInContext("wx.showModal=({success})=>success?.({confirm:true});C.finish({currentTarget:{dataset:{id:'flow'}}})",context);
assert(vm.runInContext("C.data.detail.resolved && !C.data.hotspots.some(p=>p.id==='flow')",context));
vm.runInContext("C.state.posts.find(p=>p.id==='flow').owner=false;C.state.posts.find(p=>p.id==='flow').resolved=false;C.finish({currentTarget:{dataset:{id:'flow'}}})",context);
assert(!vm.runInContext("C.state.posts.find(p=>p.id==='flow').resolved",context));
console.log('互动流程检查通过：逐条回复、匿名楼主、共享评论额度、结束后退出热点、非作者不可结束');

vm.runInContext("C.setData({filter:'全部'});C.search({detail:{value:'一起自习'}})",context);
assert(vm.runInContext("C.data.posts.length===1 && C.data.posts[0].id==='flow'",context));
vm.runInContext("C.openShared('p1')",context);assert(vm.runInContext("C.data.detail.id==='p1' && C.data.search===''",context));
assert(vm.runInContext("C.onShareAppMessage().path.includes('?post=p1&source=') && !C.onShareAppMessage().title.includes(C.data.detail.text)",context));
vm.runInContext("C.state.posts.find(p=>p.id==='p1').onlyLocal=true;C.state.user.school=exportsMap.store.schools[1];C.close();C.openShared('p1')",context);
assert.equal(vm.runInContext('C.data.detail',context),null);
vm.runInContext("C.state.messages.unshift({text:'相关帖子',postId:'p4',read:false});C.sync();C.openMessage({currentTarget:{dataset:{index:0}}})",context);
assert(vm.runInContext("C.state.messages[0].read && C.data.detail.id==='p4'",context));
vm.runInContext('C.readAll()',context);assert.equal(vm.runInContext('C.data.unread',context),0);
console.log('回访流程检查通过：搜索、分享路径、受限分享、消息直达与未读清除');

vm.runInContext("C.state.user.school=exportsMap.store.schools[0];C.state.current=C.state.user.school;C.state.posts.find(p=>p.id==='flow').owner=true;C.state.posts.find(p=>p.id==='flow').authorId='me';C.sync();C.detail({currentTarget:{dataset:{id:'flow'}}});C.toggleComments();C.data.comment='不应发送';C.sendComment()",context);
assert(vm.runInContext("C.data.detail.commentsClosed && C.data.detail.comments.length===2",context));
vm.runInContext("C.state.posts.push({id:'blocked-sibling',authorId:'demo-p2',school:C.state.current,authorSchool:C.state.current,name:'匿名同学',category:'校园互助',text:'同一账号另一条',time:Date.now(),likes:1,comments:[],status:'published'});C.state.saved.push('p2');C.sync();C.block({currentTarget:{dataset:{id:'p2'}}})",context);
assert(vm.runInContext("!C.visiblePost('p2') && !C.visiblePost('blocked-sibling') && !C.data.savedPosts.some(p=>p.id==='p2')",context));
vm.runInContext("C.data.admin=true;C.state.reports.unshift({id:'test-report',postId:'flow',commentId:C.state.posts.find(p=>p.id==='flow').comments[0].id,status:'待处理',targetAuthorId:'me'});C.resolve({currentTarget:{dataset:{id:'test-report',action:'remove'}}})",context);
assert(vm.runInContext("C.state.posts.find(p=>p.id==='flow').status==='published' && C.state.posts.find(p=>p.id==='flow').comments[0].status==='hidden'",context));
vm.runInContext("C.state.posts.find(p=>p.id==='flow').status='hidden';C.state.appeals.push({id:'test-appeal',postId:'flow',status:'pending'});C.resolveAppeal({currentTarget:{dataset:{id:'test-appeal',action:'approve'}}})",context);
assert(vm.runInContext("C.visiblePost('flow').status==='published'",context));
vm.runInContext("C.setData({companyName:'测试企业',companyCode:'仅演示',recruiterContact:'测试联系人',employer:'测试企业门店',relationship:'直营',storeAddress:'测试路1号',jobStart:new Date(Date.now()+86400000*2).toISOString().slice(0,10),jobEnd:new Date(Date.now()+86400000*10).toISOString().slice(0,10),jobPeople:'2',jobPayer:'企业月结',jobTrial:'无试岗',jobCancel:'按已做工时结算',jobTitle:'测试岗位',jobCity:'济南',jobSalary:'100元/日，月结',jobHours:'9—17点',jobTerm:'三个月',jobContact:'测试联系渠道',jobText:'仅演示岗位，不是真实招聘'});C.applyCompany();C.publishJob()",context);
assert.equal(vm.runInContext('C.state.jobs.length',context),0);
vm.runInContext("C.approveCompany({currentTarget:{dataset:{action:'approve'}}});C.grantCredits();C.publishJob()",context);
assert(vm.runInContext("C.state.jobs.length===1 && C.state.company.credits===0 && C.data.jobs.length===0",context));
vm.runInContext("C.moderateJob({currentTarget:{dataset:{id:C.state.jobs[0].id,action:'published'}}})",context);
assert.equal(vm.runInContext('C.data.jobs.length',context),1);
vm.runInContext("C.state.jobs[0].expiresAt=Date.now()-1;C.sync()",context);
assert.equal(vm.runInContext('C.data.jobs.length',context),0);
vm.runInContext("C.state.posts.find(p=>p.id==='flow').expiresAt=Date.now()-1;C.sync()",context);
assert(vm.runInContext("!C.data.hotspots.some(p=>p.id==='flow')",context));
console.log('六项流程检查通过：关闭评论、按账号屏蔽、评论单独处理、申诉恢复、企业审核额度、岗位审核及到期');

vm.runInContext("C.state.user.school=exportsMap.store.schools[0];C.state.current=C.state.user.school;C.state.user.counts={};C.state.user.day=exportsMap.rules.bjDay(Date.now());C.setData({tab:'publish',text:'带图片的测试',images:['data:image/png;base64,aGVsbG8=']});C.publish()",context);
assert(vm.runInContext("C.state.posts[0].images.length===1 && C.data.images.length===0",context));
vm.runInContext("C.setData({images:['a','b']});C.removeImage({currentTarget:{dataset:{index:0}}})",context);
assert(vm.runInContext("C.data.images.length===1 && C.data.images[0]==='b'",context));
console.log('图片流程检查通过：选填字段保存、发布后清空、移除图片');


vm.runInContext("C.state.company.type='个人招聘';C.state.company.status='approved';C.state.company.credits=1;C.publishJob()",context);
assert.equal(vm.runInContext('C.state.company.credits',context),1);
console.log('独立个人招聘关闭检查通过');

vm.runInContext("C.tab({currentTarget:{dataset:{tab:'wall'}}})",context);
assert(!nodes['#app'].innerHTML.includes("data-tab=\"intern\""));
vm.runInContext("C.tab({currentTarget:{dataset:{tab:'me'}}})",context);
assert(nodes['#app'].innerHTML.includes('校园服务'));
console.log('导航检查通过：招聘不占底部入口，校园服务与招聘者入口保留');

vm.runInContext("C.tab({currentTarget:{dataset:{tab:'map'}}})",context);
assert(nodes['#app'].innerHTML.includes('id="campus-map"'));
assert(nodes['#app'].innerHTML.includes('data-tab="map"'));
console.log('地图入口检查通过：底部地图按钮和独立地图页');

vm.runInContext("C.openClassInvite('demo-class-invite')",context);
assert(nodes['#app'].innerHTML.includes('确认申请加入'));
assert(nodes['#app'].innerHTML.includes('成员名单、联系方式不对外展示'));
vm.runInContext("C.state.classCircles.find(c=>c.id==='demo-circle').members.push('me');C.sync();C.share()",context);
assert(nodes['#app'].innerHTML.includes('分享卡片预览'));
assert(nodes['#app'].innerHTML.includes('share-class-v2.png'));
assert(!nodes['#app'].innerHTML.includes('demo-peer'));
console.log('邀请页面检查通过：落地申请、卡片预览、静态封面与名单隐藏');

vm.runInContext('C.schoolDirectory()',context);
assert(nodes['#app'].innerHTML.includes('校园班级'));
assert(nodes['#app'].innerHTML.includes('山东财经大学'));
assert(nodes['#app'].innerHTML.includes('进入班级圈'));
for(const text of ['查看学校官网来源','核对日期：','经十东路18602号','计算机科学与技术','计算机与人工智能学院'])assert(!nodes['#app'].innerHTML.includes(text));
console.log('目录页面检查通过：隐藏学校详情、校址、专业与学院，保留选择和班级入口');
