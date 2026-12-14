// Explicit offline fixture; production defaults to the real backend.
require('../miniprogram/config').cloudMainEnabled=false;
const assert=require('node:assert/strict');
let memory={},controller,failImage=true;
global.wx={getStorageSync:k=>memory[k]||null,setStorageSync:(k,v)=>{memory[k]=JSON.parse(JSON.stringify(v))},showToast(){},showModal:o=>o.success?.({confirm:true}),saveFile:o=>{if(failImage)o.fail({errMsg:'磁盘模拟失败'});else o.success({savedFilePath:'saved-image-test'})}};
global.Page=p=>{controller=p;p.setData=v=>Object.assign(p.data,v)};
require('../miniprogram/pages/index/index');
(async()=>{
const c=controller;c.onLoad();
c.data.tab='publish';c.input({currentTarget:{dataset:{key:'text'}},detail:{value:'没写完的校园小事'}});c.data.anonymous=false;c.data.images=['saved-before'];c.saveDraft();const target=c.state.current;
c.setData({text:'',images:[],anonymous:true});c.restoreDraft();assert.equal(c.data.text,'没写完的校园小事');assert.equal(c.data.anonymous,false);assert.equal(c.data.images[0],'saved-before');assert.equal(c.data.draftSchool,target);
c.state.current='临时外校';c.tab({currentTarget:{dataset:{tab:'publish'}}});assert.equal(c.state.current,target);
c.state.posts.push({id:'participation',authorId:'demo-other',name:'同学',school:target,authorSchool:target,category:'校园互助',text:'参与过的帖子',time:Date.now(),comments:[{id:'c-own',owner:true,authorId:'me',status:'published',text:'我的评论'}],status:'published'});c.sync();c.participation({currentTarget:{dataset:{value:'我评论的'}}});assert(c.data.participated.some(p=>p.id==='participation'));c.state.posts.find(p=>p.id==='participation').status='hidden';c.sync();assert(!c.data.participated.some(p=>p.id==='participation'));
c.setData({imageTasks:[{id:'task',status:'queued',tempPath:'temp',progress:0}],images:['saved-before']});await c.saveImageTask('task');assert.equal(c.data.imageTasks[0].status,'failed');assert.equal(c.data.text,'没写完的校园小事');assert.equal(c.data.images.length,1);let count=c.state.posts.length;c.publish();assert.equal(c.state.posts.length,count);
failImage=false;await c.saveImageTask('task');assert.equal(c.data.imageTasks[0].status,'done');assert.equal(c.data.imageTasks[0].progress,100);assert.deepEqual(c.data.images,['saved-before','saved-image-test']);c.publish();assert.equal(memory['campus-wall-draft-v1'],null);assert.equal(c.data.images.length,0);
c.setData({text:'测试保存失败'});const setter=wx.setStorageSync;wx.setStorageSync=()=>{throw Error('quota')};assert.equal(c.saveDraft(),false);assert.equal(c.data.text,'测试保存失败');wx.setStorageSync=setter;
console.log('草稿与图片任务检查通过：恢复学校及选项、参与权限、保存失败保留、阻止未完成发布、重试成功、成功发布清稿、存储失败提示');
})().catch(e=>{console.error(e);process.exitCode=1});
