function state(user){return user?.accountState||'active'}
function assertActive(user){if(!user||typeof user!=='object')throw Error('FORBIDDEN');const value=state(user);if(value==='closing')throw Error('ACCOUNT_CLOSING');if(value==='closed')throw Error('ACCOUNT_CLOSED');if(value!=='active')throw Error('ACCOUNT_UNAVAILABLE')}
const publication={
 users:{owner:'_id',test:()=>true},
 admins:{owner:'_id',test:d=>d.role==='moderator'},
 posts:{owner:'authorId',test:d=>d.status==='published'},
 comments:{owner:'authorId',test:d=>d.status==='published'},
 jobs:{owner:'authorId',test:d=>d.status==='published'},
 foodStores:{owner:'authorId',test:d=>d.status==='published'},
 foodReviews:{owner:'authorId',test:d=>d.hasPublished===true||d.status==='published'},
 recruiters:{owner:'userId',test:d=>d.status==='approved'},
 classMemberships:{owner:'userId',test:d=>d.status==='active'},
 lostClaims:{owner:'claimantId',test:d=>d.status==='approved'},
 shareLinks:{owner:'inviterId',test:d=>d.active===true}
};
function transaction(tx){
 return {collection(name){const collection=tx.collection(name),rule=publication[name];if(!rule)return collection;return {doc(id){const doc=collection.doc(id);
  async function check(data,replace){if(!rule.test(data))return;const row=replace?data:(await doc.get()).data,owner=rule.owner==='_id'?id:row[rule.owner];if(typeof owner!=='string'||!owner)throw Error('FORBIDDEN');let user;try{user=(await tx.collection('users').doc(owner).get()).data}catch(e){if(['DOCUMENT_NOT_FOUND','DATABASE_DOCUMENT_NOT_EXIST'].includes(e.code)||/document[^\n]*(not exist|not found)/i.test(e.message||e.errMsg||''))throw Error('FORBIDDEN');throw e}assertActive(user)}
  return {get:doc.get.bind(doc),async set(args){await check(args.data,true);return doc.set(args)},async update(args){await check(args.data,false);return doc.update(args)},remove(...args){return doc.remove(...args)}};
 }}}};
}
function database(raw,uid){
 return {command:raw.command,collection:raw.collection.bind(raw),runTransaction:work=>raw.runTransaction(async tx=>{
  // The read must be inside the same transaction as business writes. A concurrent
  // closure lock changes this document and forces a retry before commit.
  const user=(await tx.collection('users').doc(uid).get()).data;assertActive(user);return work(transaction(tx));
 })};
}
exports.state=state;exports.assertActive=assertActive;exports.database=database;
