const strings={eventDate:10,eventTime:5,eventPlace:100,eventPeople:2,deadlineDate:10,deadlineTime:5,itemName:80,itemDate:10,itemTime:5,itemPlace:100,handover:200,hiddenClue:500,postContact:80};
const picks={kind:2,expiry:4,buddyType:5,lostMode:2};
function clean(value={}){const result={};for(const [key,max] of Object.entries(strings))result[key]=typeof value[key]==='string'&&value[key].length<=max?value[key]:'';for(const [key,count] of Object.entries(picks))result[key]=Number.isInteger(value[key])&&value[key]>=0&&value[key]<count?value[key]:0;return result}
function payload(d){
 const result={expiryDays:[0,3,7,30][d.expiry]};
 if(d.category===1)result.structured={type:'buddy',activity:d.buddyTypes[d.buddyType],date:d.eventDate,time:d.eventTime,place:d.eventPlace.trim(),people:/^\d+$/.test(d.eventPeople)?Number(d.eventPeople):NaN,deadline:Date.parse(d.deadlineDate+'T'+d.deadlineTime+':00+08:00'),location:d.mapPins.eventPlace||null};
 else if(d.category===2&&d.kind===1){result.structured={type:'lost',mode:d.lostMode===0?'found':'missing',item:d.itemName.trim(),date:d.itemDate,time:d.itemTime,place:d.itemPlace.trim(),handover:d.handover.trim(),location:d.mapPins.itemPlace||null};result.privateLost={clue:d.hiddenClue.trim(),contact:d.postContact.trim()}}
 return result;
}
module.exports={clean,payload,strings,picks};
