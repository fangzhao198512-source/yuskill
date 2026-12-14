const assert=require('node:assert/strict');
const {inspect,canPublish}=require('../cloudfunctions/campus/safety');
const mock=result=>({openapi:{security:{async msgSecCheck(args){assert.equal(args.openid,'caller');assert.equal(args.version,2);assert.equal(args.scene,3);assert.equal(args.content,'合法文本');return result}}}});
(async()=>{
 for(const suggest of ['pass','review']){const checked=await inspect(mock({errCode:0,result:{suggest}}),'caller','合法文本','post');assert(canPublish({text:'合法文本',safety:checked}));assert(!canPublish({text:'改成了其他内容',safety:checked}))}
 for(const suggest of ['risky','block'])await assert.rejects(inspect(mock({errCode:0,result:{suggest}}),'caller','合法文本','post'),/CONTENT_BLOCKED/);
 for(const result of [null,{}, {errCode:0,result:{}},{errCode:0,result:{suggest:'unknown'}},{errCode:40001,result:{suggest:'pass'}}])await assert.rejects(inspect(mock(result),'caller','合法文本','post'),/CONTENT_UNAVAILABLE/);
 await assert.rejects(inspect(mock({errCode:87014}),'caller','合法文本','post'),/CONTENT_BLOCKED/);
 await assert.rejects(inspect({openapi:{security:{msgSecCheck:async()=>{throw new Error('SecretKey=must-not-escape')}}}},'caller','合法文本','post'),err=>err.message==='CONTENT_UNAVAILABLE');
 await assert.rejects(inspect({},'caller','合法文本','post'),/CONTENT_UNAVAILABLE/);
 assert(!canPublish({text:'没有检测过'}));assert(!canPublish({text:'空结果',safety:{suggest:'pass'}}));
 let scene;await inspect({openapi:{security:{msgSecCheck:async x=>{scene=x.scene;return {errCode:0,result:{suggest:'pass'}}}}}},'caller','回复','comment');assert.equal(scene,2);
 console.log('内容安全边界检查通过：pass/review仍需人工审核、高风险拒绝、空结果/未知建议/异常不放行、检测结果绑定原文、未检测不发布、无错误密钥回显。未调用真实微信接口。');
})().catch(e=>{console.error(e);process.exit(1)});
