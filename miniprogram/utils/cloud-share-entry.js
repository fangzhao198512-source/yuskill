let pending=null;
exports.receive=function(options){const q=options&&options.query;if(q&&q.backend==='cloud'&&typeof q.invite==='string'&&/^[a-f0-9]{64}$/.test(q.invite)){pending={backend:'cloud',invite:q.invite};return}if(q&&q.backend==='cloud'&&typeof q.post==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(q.post))pending={backend:'cloud',post:q.post,source:typeof q.source==='string'?q.source:''}};
exports.peek=()=>pending;
exports.take=function(){const value=pending;pending=null;return value};
exports.ack=function(options){if(pending&&((pending.invite&&pending.invite===options.invite)||(!pending.invite&&pending.post===options.post&&pending.source===(options.source||''))))pending=null};
