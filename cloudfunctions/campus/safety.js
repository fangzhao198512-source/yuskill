const crypto=require('node:crypto'),media=require('./media'),special=require('./structured');
const failure=(message,code)=>Object.assign(new Error(message),{providerCode:code!==undefined&&Number.isInteger(Number(code))?Number(code):null});
const digest=text=>crypto.createHash('sha256').update(text).digest('hex');
async function inspect(cloud,uid,text,kind){
 let result;
 try{result=await cloud.openapi.security.msgSecCheck({openid:uid,scene:kind==='post'?3:2,version:2,content:text})}catch(err){const code=err.errCode??err.errcode??err.code;if(Number(code)===87014)throw failure('CONTENT_BLOCKED',code);throw failure('CONTENT_UNAVAILABLE',code)}
 if(result&&Number(result.errCode||result.errcode)===87014)throw failure('CONTENT_BLOCKED',result&&result.errCode||result&&result.errcode);
 if(!result||Number(result.errCode||result.errcode||0)!==0)throw failure('CONTENT_UNAVAILABLE',result&&result.errCode||result&&result.errcode);
 const suggest=result.result&&result.result.suggest;
 if(suggest==='risky'||suggest==='block')throw failure('CONTENT_BLOCKED',result&&result.errCode||result&&result.errcode);
 if(!['pass','review'].includes(suggest))throw failure('CONTENT_UNAVAILABLE',result&&result.errCode||result&&result.errcode);
 return {suggest,contentHash:digest(text),checkedAt:Date.now()};
}
function canPublish(item){if(item.images&&(!Array.isArray(item.images)||item.images.length>3||item.images.some(x=>!x.ref||!x.fileID||!x.contentHash||!Number.isFinite(x.checkedAt))||!item.safety||item.safety.imagesHash!==media.fingerprint(item.images)))return false;return !!item.safety&&['pass','review'].includes(item.safety.suggest)&&item.safety.contentHash===digest(special.content(item))&&Number.isFinite(item.safety.checkedAt)}
module.exports={inspect,canPublish};
