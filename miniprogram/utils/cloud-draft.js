// 本机草稿与待确认请求按云环境、当前账号隔离；accountRef 不是登录凭据。
const fields={text:1000,school:100,commentText:300,selectedPost:100,replyToId:100,replyToName:100};
function key(env,accountRef){if(!/^[A-Za-z0-9_-]{1,100}$/.test(env)||!/^[a-f0-9]{64}$/.test(accountRef||''))throw new Error('无法确认草稿账号，请刷新微信身份');return 'campus-cloud-draft-v2:'+env+':'+accountRef}
function record(value){if(!value||typeof value!=='object'||typeof value.id!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(value.id)||typeof value.payload!=='string'||value.payload.length>4000)return null;return {id:value.id,payload:value.payload}}
function clean(value){const data={};for(const name of Object.keys(fields))data[name]=value&&typeof value[name]==='string'&&value[name].length<=fields[name]?value[name]:'';data.pendingPost=record(value&&value.pendingPost);data.pendingComment=record(value&&value.pendingComment);return data}
function load(wx,scope){const value=wx.getStorageSync(scope);return clean(value&&value.version===2?value:null)}
function save(wx,scope,value){wx.setStorageSync(scope,{version:2,...clean(value),savedAt:Date.now()})}
function pending(previous,payload,kind){const serial=JSON.stringify(payload),old=record(previous);return old&&old.payload===serial?old:{id:kind+'_'+Date.now()+'_'+Math.random().toString(36).slice(2),payload:serial}}
module.exports={key,load,save,pending};
