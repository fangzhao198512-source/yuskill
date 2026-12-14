const assert=require('node:assert/strict'),{createUploader}=require('../miniprogram/utils/cloud-image-upload'),pictures=require('../miniprogram/utils/cloud-image-draft');
let tasks,compressed=0,requests=[],timeout=true,persist=true,oversize=false,active=true,hold;
const wx={getImageInfo:({src,success})=>success({width:src==='original'?4000:750,height:src==='original'?3000:562,type:'jpg'}),getFileInfo:({filePath,success})=>success({size:filePath==='original'||oversize?5*1024*1024:200000}),compressImage:o=>{compressed++;assert.equal(o.src,'original');assert.equal(o.compressedWidth,750);assert.equal(o.compressedHeight,562);o.success({tempFilePath:'compressed'})},saveFile:({success})=>success({savedFilePath:'prepared'}),getFileSystemManager:()=>({readFile:({filePath,encoding,success})=>{assert.equal(filePath,'prepared');assert.equal(encoding,'base64');success({data:'valid-base64'})}})};
const update=(id,values)=>{tasks=tasks.map(t=>t.id===id?{...t,...values}:t);return persist};
const request=async(action,payload)=>{assert.equal(action,'uploadImage');requests.push(structuredClone(payload));if(hold)await new Promise(r=>hold=r);if(timeout){timeout=false;throw new Error('上传结果尚未确认')}return {ok:true,data:{ref:'a'.repeat(64)}}};
const make=()=>createUploader(wx,{getTasks:()=>tasks,update,request,active:()=>active});
const reset=()=>{tasks=[{id:'image_0001',src:'original',status:'saved'}];compressed=0;requests=[];timeout=true;persist=true;oversize=false;active=true;hold=null};
(async()=>{
reset();let h=make();await assert.rejects(h.upload('image_0001'),/尚未确认/);assert.equal(compressed,1);assert.equal(tasks[0].uploadStatus,'failed');const first=requests[0];assert(first.requestId);tasks=pictures.clean(tasks);h=make();await h.upload('image_0001');assert.deepEqual(requests[1],first);assert.equal(compressed,1);assert.equal(tasks[0].uploadStatus,'uploaded');await h.upload('image_0001');assert.equal(requests.length,2);
reset();persist=false;h=make();await assert.rejects(h.upload('image_0001'),/草稿保存失败/);assert.equal(requests.length,0);
reset();oversize=true;h=make();await assert.rejects(h.upload('image_0001'),/压缩未成功/);assert.equal(compressed,4);assert.equal(requests.length,0);
reset();timeout=false;hold=true;h=make();const a=h.upload('image_0001'),b=h.upload('image_0001');assert.equal(a,b);for(let i=0;i<20&&typeof hold!=='function';i++)await Promise.resolve();assert.equal(requests.length,1);tasks=[];hold();await assert.rejects(a,/图片已移除/);assert.equal(tasks.length,0);
console.log('图片上传恢复检查通过：5MB自动缩放压缩、实际文件大小校验、压缩失败不发送、保存失败不发送、超时重进复用文件和请求ID、重复点击去重、已移除任务不复活。不代表真实真机压缩验收。');
})().catch(e=>{console.error(e);process.exit(1)});
