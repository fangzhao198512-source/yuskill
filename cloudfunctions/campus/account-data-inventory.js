const crypto=require('node:crypto');
// A read-only planning inventory. Reference counts are not unique document counts,
// and never establish that indirect references, embedded snapshots or files are gone.
const definitions=[
 ['users','账号资料',['_id'],'核对其他用户的屏蔽列表与关系引用'],
 ['mediaFiles','上传文件登记',['userId'],'历史未登记文件和在途上传仍需按账号专属目录核查'],
 ['catalogFeedback','目录反馈',['userId'],'核对反馈说明及审核结果中的个人信息'],
 ['schools','校园目录',[],'共享目录，不随账号整体删除'],
 ['schoolRequests','学校归属申请',['userId'],'核对审核记录'],
 ['posts','本人帖子',['authorId'],'核对评论、报名、认领、图片及证据快照'],
 ['comments','本人评论',['authorId'],'核对父帖子、回复引用及私密联系方式'],
 ['reports','校园举报',['reporterId'],'核对本人帖子和评论作为被举报目标的记录'],
 ['appeals','校园申诉',['authorId'],'核对关联内容及审核证据'],
 ['messages','站内消息',['userId'],'核对发送给其他人的相关通知内容'],
 ['admins','审核权限',['_id'],'移除权限与运营交接，不能当作已经删除'],
 ['audit','审核与操作记录',['actorId','adminId','targetId'],'逐项核定必要保留及嵌套证据，不自动永久保留'],
 ['buddyRegistrations','搭子报名',['userId'],'释放有效报名并维护帖子计数；核对本人活动的他人报名'],
 ['lostClaims','失物认领',['claimantId'],'核对本人失物下他人提交的认领资料及计数'],
 ['postReactions','点赞与收藏',['userId'],'同步帖子点赞数；核对本人帖子的他人反应'],
 ['shareLinks','分享与邀请',['inviterId'],'停用邀请并核对关联访问事件'],
 ['shareEvents','分享来源事件',[],'未存访客UID；须按链接重算本人事件键，不能推断为无数据'],
 ['classes','共享班级',['creatorId','verifiedBy'],'共享班级应保留其他成员服务，处理创建人和核实人引用'],
 ['classRequests','建班申请',['creatorId','reviewedBy'],'核对审核与创建关系'],
 ['classApplications','班级加入申请',['userId','reviewedBy'],'核对邀请来源与申请证据'],
 ['classMemberships','班级成员资格',['userId'],'退出有效资格并维护成员数'],
 ['classMemberReports','成员核实举报',['reporterId','targetId','reviewedBy'],'处理双方资料及嵌套证据'],
 ['classMemberAppeals','成员资格申诉',['targetId','reviewedBy'],'核对关联举报和复核记录'],
 ['foodStores','共享店铺推荐',['authorId'],'共享店铺不整店删除，处理作者引用和私密草稿'],
 ['foodReviews','美食评价',['authorId'],'扣除公开评价评分和数量，清理图片及版本快照'],
 ['foodSubmissions','美食操作请求',['userId'],'处理重复请求凭据与嵌套内容'],
 ['foodReports','美食举报',['reporterId'],'核对本人内容作为目标的证据与图片'],
 ['foodAppeals','美食申诉',['authorId'],'处理原版本内容与证据图片'],
 ['recruiters','招聘主体申请',['userId'],'停止发布并核对私密企业联系人和招聘关系'],
 ['recruitmentRequests','招聘与接活请求',['actorId'],'核对嵌套意向、反馈及原岗位快照'],
 ['jobs','本人招聘岗位',['authorId'],'停止公开并核对参与记录、反馈和案件快照'],
 ['jobIntents','接活意向',['userId','publisherId'],'区分本人意向和本人岗位的他人意向，处理原快照'],
 ['jobLocationFeedback','工作地点反馈',['userId','publisherId'],'处理双方数据及原岗位联系方式快照'],
 ['jobReports','岗位举报',['reporterId','publisherId'],'核对双方资料及原岗位证据'],
 ['jobAppeals','岗位申诉',['authorId'],'核对原处理、内容快照和复核记录'],
 ['accountClosures','注销申请',['userId'],'保留最小完成凭据与例外期限须另行核定']
].map(([key,label,fields,remaining])=>({key,label,fields,remaining}));
module.exports.definitions=definitions;
module.exports.handle=async function(e,c){
 if(e.action!=='accountDataInventory')return null;
 const {db,uid,now,get,clean,admin}=c;let target=uid;
 if(e.closureId){await admin(uid);const row=await get(db,'accountClosures',clean(e.closureId,100));target=row.userId;if(typeof target!=='string'||!target)throw Error('INVALID')}
 if(!e.section)return {ok:true,data:definitions.map(({key,label,remaining})=>({key,label,remaining})),checkedAt:now,complete:false,filesChecked:false};
 const d=definitions.find(x=>x.key===e.section);if(!d)throw Error('INVALID');const references=[];
 for(const field of d.fields){const r=await db.collection(d.key).where({[field]:target}).count();if(!Number.isSafeInteger(r.total)||r.total<0)throw Error('CONTENT_UNAVAILABLE');references.push({relation:field,count:r.total})}
 return {ok:true,data:{key:d.key,label:d.label,references,matchedReferenceCount:d.fields.length?references.reduce((n,x)=>n+x.count,0):null,remaining:d.remaining},checkedAt:now,complete:false,filesChecked:false,accountRef:crypto.createHash('sha256').update('draft-owner:'+target).digest('hex')};
};
