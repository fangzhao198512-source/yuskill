const assert=require('node:assert/strict'),images=require('../miniprogram/utils/cloud-image-draft'),drafts=require('../miniprogram/utils/cloud-main-draft');
let tasks=[],size=5*1024*1024,fail=false,hold,active=true,saves=0,removed=[];
const wx={getFileInfo:({success})=>success({size}),saveFile:({success,fail:reject})=>{saves++;if(fail)return reject({errMsg:'file gone'});if(hold)return hold=()=>success({savedFilePath:'saved/image'});success({savedFilePath:'saved/image'})},removeSavedFile:({filePath})=>removed.push(filePath)};
const helper=images.createImages(wx,{getTasks:()=>tasks,active:()=>active,update:(id,value)=>tasks=tasks.map(t=>t.id===id?{...t,...value}:t)});
const reset=()=>tasks=[{id:'image_0001',tempPath:'temp/image',status:'queued'}];
(async()=>{
reset();await helper.save('image_0001');assert.equal(tasks[0].status,'saved');assert.equal(tasks[0].progress,100);assert.equal(saves,1);await helper.save('image_0001');assert.equal(saves,1);
let stored;const storage={setStorageSync:(k,v)=>stored=structuredClone(v),getStorageSync:()=>stored};drafts.save(storage,'scope',{imageTasks:tasks});assert.equal(drafts.load(storage,'scope').imageTasks[0].src,'saved/image');assert.equal(drafts.load(storage,'scope').imageTasks[0].status,'saved');
reset();size=21*1024*1024;await helper.save('image_0001');assert.equal(tasks[0].status,'failed');assert.equal(saves,1);size=5*1024*1024;fail=true;await helper.save('image_0001');assert.equal(tasks[0].status,'failed');fail=false;await helper.save('image_0001');assert.equal(tasks[0].status,'saved');
reset();hold=true;const pending=helper.save('image_0001');await Promise.resolve();await helper.save('image_0001');assert.equal(tasks[0].status,'saving');drafts.save(storage,'scope',{imageTasks:tasks});assert.equal(drafts.load(storage,'scope').imageTasks[0].status,'failed');tasks=[];hold();await pending;assert.deepEqual(removed,['saved/image']);assert.equal(tasks.length,0);
reset();hold=true;const stale=helper.save('image_0001');await Promise.resolve();active=false;hold();await stale;assert.equal(tasks[0].status,'saving');assert.equal(removed.length,2);
console.log('图片草稿检查通过：5MB原图可保存、20MB上限按实际文件校验、失败重试、重复点击去重、重进恢复、未完成标为可重试、移除及旧页面回调不复活图片。仅本机保存，非云上传验收。');
})().catch(e=>{console.error(e);process.exit(1)});
