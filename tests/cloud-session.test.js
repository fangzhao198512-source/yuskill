const assert=require('node:assert/strict');
const {createSession}=require('../miniprogram/utils/cloud-session');
const storage=new Map(),requests=[];let account='a'.repeat(64),storageFails=false;
const wx={getStorageSync:key=>storage.get(key),setStorageSync(key,value){if(storageFails)throw new Error('full');storage.set(key,structuredClone(value))},cloud:{async callFunction({data}){if(data.action==='login')return {result:{ok:true,data:{accountRef:account,school:'school-a',name:'同学',verifiedAt:123}}};if(data.action==='schools')return {result:{ok:true,data:[{id:'school-a',name:'A校'},{id:'school-b',name:'B校'}]}};if(data.action==='feed')return new Promise((resolve,reject)=>requests.push({school:data.school,resolve:posts=>resolve({result:{ok:true,data:posts}}),reject}));throw new Error('unexpected')}}};
const config={cloudEnv:'test-env',cloudFunction:'campus'};
(async()=>{
let s=createSession(wx,config);await s.login();assert.equal(s.snapshot().currentSchool,'school-a');s.chooseSchool('school-b');assert.equal(s.snapshot().profile.school,'school-a');assert.equal(s.snapshot().profile.verifiedAt,123);
s=createSession(wx,config);await s.login();assert.equal(s.snapshot().currentSchool,'school-b');assert.equal(s.snapshot().profile.school,'school-a');
const old=s.loadFeed();s.chooseSchool('school-a');const current=s.loadFeed();requests[1].resolve([{id:'current'}]);assert.equal(await current,true);requests[0].resolve([{id:'stale-foreign-post'}]);assert.equal(await old,false);assert.deepEqual(s.snapshot().posts,[{id:'current'}]);
const superseded=s.loadFeed();s.logout();requests[2].resolve([{id:'after-logout'}]);assert.equal(await superseded,false);assert.equal(s.snapshot().profile,null);assert.deepEqual(s.snapshot().posts,[]);
account='b'.repeat(64);await s.login();assert.equal(s.snapshot().currentSchool,'school-a');assert.equal(s.snapshot().defaultSchool,'school-a');
const staleFailure=s.loadFeed(),failedRequest=requests.at(-1);s.chooseSchool('school-b');failedRequest.reject(new Error('old school timeout'));assert.equal(await staleFailure,false);assert.equal(s.snapshot().currentSchool,'school-b');s.chooseSchool('school-a');
assert.throws(()=>s.chooseSchool('closed-school'));storageFails=true;assert.throws(()=>s.chooseSchool('school-b'),/保存失败/);assert.equal(s.snapshot().currentSchool,'school-a');assert.equal(s.snapshot().profile.school,'school-a');
console.log('真实数据会话检查通过：默认浏览学校持久化、学校归属不随切换改变、账号隔离、旧请求不能覆盖新学校、退出后响应失效、存储失败不静默切校。模拟网络，尚未切换主界面。');
})().catch(e=>{console.error(e);process.exit(1)});
