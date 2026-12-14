const assert=require('node:assert/strict'),{DAY,bjDay,quota,consume}=require('../miniprogram/utils/rules');
const now=Date.UTC(2026,10,10,4),make=()=>({school:'A',verifiedAt:now,day:bjDay(now),counts:{}});
let u=make(),q=quota(u,'B','post',now);assert(q.ok);consume(u,q,'post',now);assert(!quota(u,'C','post',now+DAY).ok);assert(quota(u,'C','post',now+14*DAY).ok);
u=make();consume(u,quota(u,'B','comment',now),'comment',now);assert(!quota(u,'C','comment',now).ok);assert(quota(u,'C','comment',now+DAY).ok);assert(quota(u,'A','comment',now).ok);
u=make();for(let i=0;i<3;i++)consume(u,quota(u,'A','post',now),'post',now);assert(!quota(u,'A','post',now).ok);
u=make();assert(!quota(u,'A','post',now+104*DAY).ok);assert(quota(u,'A','post',now+103*DAY).ok);assert.equal(bjDay(Date.UTC(2026,10,10,16)),'2026-11-11');
u=make();consume(u,quota(u,'B','post',now),'post',now);u.school='C';assert(!quota(u,'B','post',now+DAY).ok);
console.log('规则边界检查通过：跨校共用额度、滚动14天、北京时间日界、本校额度、复验期限、改校不重置');
