// callFunction 不提供字节进度，因此只显示真实阶段，不模拟上传百分比。
const MAX_BYTES=900*1024;
const invoke=(object,name,args)=>new Promise((resolve,reject)=>object[name]({...args,success:resolve,fail:reject}));
function createUploader(wx,{getTasks,update,request,active=()=>true}){
 const running=new Map();
 function current(id){if(!active())throw new Error('图片任务已结束');const t=getTasks().find(t=>t.id===id);if(!t)throw new Error('图片已移除');return t}
 function change(id,values){current(id);if(update(id,values)===false)throw new Error('图片草稿保存失败，暂未上传，请重试')}
 async function prepare(id){
  let t=current(id);if(t.preparedPath&&t.uploadId)return t;
  if(!t.src)throw new Error('请先保存图片，或重新选择');
  change(id,{uploadStatus:'preparing',uploadError:''});
  const info=await invoke(wx,'getImageInfo',{src:t.src});
  if(!Number.isFinite(info.width)||!Number.isFinite(info.height)||info.width<=0||info.height<=0)throw new Error('图片尺寸无效，请重新选择');
  let path=t.src,size=(await invoke(wx,'getFileInfo',{filePath:path})).size;
  if(!Number.isFinite(size)||size<=0||size>20*1024*1024)throw new Error('原图无效或超过20MB');
  if(!['png','jpg','jpeg'].includes(info.type)||size>MAX_BYTES||info.width>750||info.height>1334){
   let found=false;
   for(const quality of [82,65,45,25]){
    current(id);const scale=Math.min(1,750/info.width,1334/info.height);
    const result=await invoke(wx,'compressImage',{src:t.src,quality,compressedWidth:Math.max(1,Math.floor(info.width*scale)),compressedHeight:Math.max(1,Math.floor(info.height*scale))});
    const measured=await invoke(wx,'getFileInfo',{filePath:result.tempFilePath});
    if(measured.size>0&&measured.size<=MAX_BYTES){path=result.tempFilePath;size=measured.size;found=true;break}
   }
   if(!found)throw new Error('这张图片自动压缩未成功，请换一张图片重试');
  }
  const verified=await invoke(wx,'getImageInfo',{src:path});
  if(!['png','jpg','jpeg'].includes(verified.type)||verified.width>750||verified.height>1334)throw new Error('图片格式或尺寸暂不支持，请换一张图片');
  const saved=path===t.src?{savedFilePath:path}:await invoke(wx,'saveFile',{tempFilePath:path});
  if(!saved.savedFilePath)throw new Error('压缩图片保存失败，请重试');
  try{change(id,{preparedPath:saved.savedFilePath,uploadId:'media_'+Date.now()+'_'+Math.random().toString(16).slice(2),uploadStatus:'prepared',uploadBytes:size})}
  catch(e){if(path!==t.src&&wx.removeSavedFile)wx.removeSavedFile({filePath:saved.savedFilePath,fail:()=>{}});throw e}
  return current(id);
 }
 async function work(id){
  try{
   let t=current(id);if(t.ref)return t.ref;t=await prepare(id);
   // Prepared file + request ID are durable before any network write. A retry never recompresses it.
   change(id,{uploadStatus:'uploading',uploadError:''});
   const result=await invoke(wx.getFileSystemManager(),'readFile',{filePath:t.preparedPath,encoding:'base64'});
   current(id);if(typeof result.data!=='string'||result.data.length>Math.ceil(MAX_BYTES/3)*4)throw new Error('图片文件无效，请移除后重新选择');
   const response=await request('uploadImage',{base64:result.data,requestId:t.uploadId});
   if(!response.data||!/^[a-f0-9]{64}$/.test(response.data.ref))throw new Error('图片服务返回异常，请重试');
   change(id,{ref:response.data.ref,uploadStatus:'uploaded',uploadError:''});return response.data.ref;
  }catch(e){if(active()&&getTasks().some(t=>t.id===id))update(id,{uploadStatus:'failed',uploadError:e.message||'图片上传未确认，请保持原图重试'});throw e}
 }
 function upload(id){if(running.has(id))return running.get(id);const promise=work(id).finally(()=>running.delete(id));running.set(id,promise);return promise}
 return {upload};
}
module.exports={createUploader,MAX_BYTES};
