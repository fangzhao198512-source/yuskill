// 本机图片准备与持久化；saved 不代表已上传或通过内容审核。
const MAX_BYTES=20*1024*1024,MAX_COUNT=3;
function clean(values){
 if(!Array.isArray(values))return [];
 return values.slice(0,MAX_COUNT).filter(t=>t&&typeof t.id==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(t.id)).map(t=>({
  id:t.id,name:'图片',preparedPath:typeof t.preparedPath==='string'?t.preparedPath:'',uploadId:typeof t.uploadId==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(t.uploadId)?t.uploadId:'',ref:typeof t.ref==='string'&&/^[a-f0-9]{64}$/.test(t.ref)?t.ref:'',uploadStatus:t.ref?'uploaded':t.uploadStatus?'failed':'',uploadError:t.ref?'':t.uploadStatus?'上传尚未完成，请重试':'',tempPath:typeof t.tempPath==='string'?t.tempPath:'',
  src:typeof t.src==='string'?t.src:'',status:t.status==='saved'&&t.src?'saved':'failed',
  progress:t.status==='saved'&&t.src?100:0,error:t.status==='saved'&&t.src?'':'图片尚未保存，请重试；原图失效时请重新选择'
 }));
}
const invoke=(wx,name,args)=>new Promise((resolve,reject)=>wx[name]({...args,success:resolve,fail:reject}));
function createImages(wx,{getTasks,update,active=()=>true}){
 const running=new Set();
 async function save(id){
  const t=getTasks().find(t=>t.id===id);if(!t||running.has(id)||t.status==='saved')return;
  running.add(id);update(id,{status:'saving',progress:0,error:''});
  let saved;
  try{
   const info=await invoke(wx,'getFileInfo',{filePath:t.tempPath});
   if(!Number.isFinite(info.size)||info.size<=0||info.size>MAX_BYTES)throw new Error('图片必须大于0且不超过20MB');
   saved=await invoke(wx,'saveFile',{tempFilePath:t.tempPath});
   if(!saved.savedFilePath)throw new Error('本机保存失败');
   if(!active()||!getTasks().some(t=>t.id===id)){
    if(wx.removeSavedFile)wx.removeSavedFile({filePath:saved.savedFilePath,fail:()=>{}});
    return;
   }
   update(id,{src:saved.savedFilePath,tempPath:saved.savedFilePath,status:'saved',progress:100,error:''});
  }catch(e){if(active()&&getTasks().some(t=>t.id===id))update(id,{status:'failed',progress:0,error:e.message||'本机保存失败，请重试或重新选图'})}
  finally{running.delete(id)}
 }
 return {save};
}
module.exports={clean,createImages,MAX_BYTES,MAX_COUNT};
