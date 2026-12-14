const privateApis=new Set(['chooseMedia','chooseLocation']);
function authorize(wx){
 if(typeof wx.requirePrivacyAuthorize!=='function')return Promise.reject(Object.assign(Error('当前微信版本不支持隐私授权，请升级后再选图或选点'),{code:'PRIVACY_UNSUPPORTED'}));
 return new Promise((resolve,reject)=>wx.requirePrivacyAuthorize({success:resolve,fail:e=>reject(Object.assign(Error('未完成隐私授权，本次未打开相册、相机或地图选点；你可继续使用其他功能'),{code:'PRIVACY_NOT_AUTHORIZED',errMsg:e?.errMsg||'',errno:e?.errno}))}));
}
async function invoke(wx,name,args={},active=()=>true){
 if(privateApis.has(name))await authorize(wx);
 if(!active())throw Object.assign(Error('页面或账号状态已变化，请重新操作'),{code:'PRIVACY_CONTEXT_CHANGED'});
 return new Promise((resolve,reject)=>wx[name]({...args,success:resolve,fail:reject}));
}
exports.authorize=authorize;exports.invoke=invoke;
