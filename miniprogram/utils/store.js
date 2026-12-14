const rules=require('./rules'),catalog=require('./catalog');
const schools=['示例大学A · 章丘校区','示例大学B · 章丘校区','示例学院C · 章丘校区'];
function seed(){let now=Date.now();return {version:1,current:schools[0],user:{name:'今天也要开心',school:schools[0],verifiedAt:now,counts:{},day:rules.bjDay(now)},posts:[
{id:'p1',school:schools[0],authorSchool:schools[0],name:'匿名同学',category:'表白心情',text:'想把今天的晚霞分享给你。也想说，和你一起去图书馆的日子，是这学期最开心的小事。',time:now-3600000,likes:26,comments:[],status:'published',owner:false},
{id:'p2',school:schools[0],authorSchool:schools[1],name:'山间来信',category:'找搭子',text:'周六想在章丘找个安静的地方看书，有一起的吗？下午两点出发，各自带一本喜欢的书。',time:now-7200000,likes:8,comments:[],status:'published',owner:false},
{id:'p3',school:schools[0],authorSchool:schools[0],name:'橘子汽水',category:'校园互助',text:'在教学楼附近捡到一个蓝色水杯，已经交给值班老师。失主可以带上水杯的特征去认领。',time:now-10800000,likes:14,comments:[],status:'published',owner:false},
{id:'p4',school:schools[1],authorSchool:schools[1],name:'匿名同学',category:'表白心情',text:'新的一天，愿我们都能鼓起勇气，和喜欢的人说声你好。',time:now-1800000,likes:6,comments:[],status:'published',owner:false}],likes:[],saved:[],reports:[],blocked:[],needs:[],messages:[{text:'欢迎来到校内说说。当前为本机演示，学校、帖子和验证均为示例。',time:now}]}}
function load(){return wx.getStorageSync('campus-wall-v1')||seed()}
function save(s){wx.setStorageSync('campus-wall-v1',s)}
function inspect(text){return /手机号|身份证|加微信|转账|押金|去堵|人肉|弄死/.test(text)}
module.exports={schools,schoolOptions:catalog.options().concat(schools),load,save,inspect};
