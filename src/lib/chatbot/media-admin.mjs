export function validateMediaPolicy(value){
 if(!value||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(value.org||'')||typeof value.enabled!=='boolean'||!Number.isInteger(value.limit)||value.limit<1||value.limit>2000||typeof value.rate!=='number'||!Number.isFinite(value.rate)||value.rate<0||value.rate>10)return null;
 return {org:value.org,enabled:value.enabled,limit:value.limit,rate:value.rate};
}
