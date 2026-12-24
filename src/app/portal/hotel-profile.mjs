export function mask(k,v=''){
 const n=String(v??'').replace(/\D/g,'');
 if(k==='document'&&n.length===11)return n.replace(/(...)(...)(...)(..)/,'$1.$2.$3-$4');
 if(k==='document'&&n.length===14)return n.replace(/(..)(...)(...)(....)(..)/,'$1.$2.$3/$4-$5');
 if(k==='cep')return n.slice(0,8).replace(/^(.....)(.+)/,'$1-$2');
 if(['whatsapp','phone'].includes(k)){
 const br=n.startsWith('55')&&[12,13].includes(n.length),local=br?n.slice(2):n;
 if([10,11].includes(local.length))return (br?'+55 ':'')+local.replace(/^(..)(.{4,5})(....)$/,'($1) $2-$3');
 return String(v||'').replace(/[^+\d]/g,'');
 }
 return v;
}
export function preparation({checkin,checkout}){
 const minutes=t=>/^([01]\d|2[0-3]):[0-5]\d(:00)?$/.test(t)?Number(t.slice(0,2))*60+Number(t.slice(3,5)):NaN;
 return (minutes(checkin)-minutes(checkout)+1440)%1440;
}
