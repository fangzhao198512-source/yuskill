const crypto=require('node:crypto'),media=require('./media'),special=require('./structured');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
function text(v,n){if(typeof v!=='string'||!v.trim()||v.trim().length>n)throw new Error('INVALID');return v.trim().normalize('NFKC')}
function store(e){if(typeof e.price!=='number'||!Number.isFinite(e.price)||e.price<=0||Math.round(e.price*100)<1||e.price>10000)throw new Error('INVALID');return {school:text(e.school,100),name:text(e.name,100),area:text(e.area,100),address:text(e.address,200),priceCents:Math.round(e.price*100),location:special.location(e.location)}}
function review(e){if(!Number.isInteger(e.score)||e.score<1||e.score>5)throw new Error('INVALID');return {score:e.score,text:text(e.text,500),anonymous:e.anonymous===true,imageRefs:media.refs(e.images)}}
const storeContent=s=>JSON.stringify({school:s.school,name:s.name,area:s.area,address:s.address,priceCents:s.priceCents,location:s.location||null});
const reviewContent=r=>JSON.stringify({score:r.score,text:r.text,anonymous:r.anonymous});
function safe(value,content){return !!value&&['pass','review'].includes(value.suggest)&&value.contentHash===hash(content)&&Number.isFinite(value.checkedAt)}
function reviewSafe(r){return safe(r.safety,reviewContent(r))&&(!r.images.length||r.safety.imagesHash===media.fingerprint(r.images))}
const storeId=s=>hash('food-store:'+JSON.stringify([s.school,s.name.toLocaleLowerCase(),s.address.toLocaleLowerCase()]));
const reviewId=(uid,id)=>hash('food-review:'+uid+':'+id);
const publicStore=s=>({id:s._id,school:s.school,name:s.name,area:s.area,address:s.address,price:s.priceCents/100,location:s.location||null,rating:s.ratingCount?(s.ratingTenth/10).toFixed(1):null,reviewCount:s.ratingCount||0,status:s.status,publicationRevision:s.revision});
const publicReview=(r,uid)=>({id:r._id,storeId:r.storeId,owner:r.authorId===uid,name:r.published.name,authorSchool:r.published.authorSchool,score:r.published.score,publicationRevision:r.published.revision,text:r.published.text,time:r.publishedAt,imageRefs:r.published.images.map(x=>x.ref)});
function ownReview(r){return {id:r._id,storeId:r.storeId,status:r.status,revision:r.revision,moderationRevision:r.moderationRevision||0,lastRequestId:r.lastRequestId,reviewReason:r.reviewReason||'',hasPublished:!!r.hasPublished,publicationRevision:r.published?.revision||0,canAppealPublication:!!(!r.hasPublished&&r.published&&r.status!=='deleted'),pending:r.pending?{score:r.pending.score,text:r.pending.text,anonymous:r.pending.anonymous,imageRefs:r.pending.images.map(x=>x.ref)}:null}}
async function adjust(tx,s,oldScore,newScore){const sum=(s.ratingSum||0)-(oldScore||0)+(newScore||0),count=(s.ratingCount||0)-(oldScore?1:0)+(newScore?1:0);if(!Number.isSafeInteger(sum)||!Number.isSafeInteger(count)||count<0||sum<0||sum>count*5||sum<count)throw new Error('SERVICE_UNAVAILABLE');await tx.collection('foodStores').doc(s._id).update({data:{ratingSum:sum,ratingCount:count,ratingTenth:count?Math.round(sum*10/count):0}})}
module.exports={hash,text,store,review,storeContent,reviewContent,safe,reviewSafe,storeId,reviewId,publicStore,publicReview,ownReview,adjust};
