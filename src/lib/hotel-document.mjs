export function documentKey({cpf='',passport='',issuer='',doc_kind='passport'}={}){
 const raw=String(cpf||'').trim();
 if(raw){
  if(!/^[0-9. -]+$/.test(raw))return null;
  const d=raw.replace(/\D/g,'');
  if(!/^\d{11}$/.test(d)||/^(\d)\1+$/.test(d))return null;
  for(const n of [9,10]){
   let sum=0;
   for(let i=0;i<n;i++)sum+=Number(d[i])*(n+1-i);
   if(sum*10%11%10!==Number(d[n]))return null;
  }
  return 'CPF:'+d;
 }
 const number=String(passport||'').replace(/[ ./-]/g,'').toUpperCase(),code=String(issuer||'').toUpperCase();
 return ['passport','foreign'].includes(doc_kind)&&/^[A-Z]{2}$/.test(code)&&/^[A-Z0-9]{5,25}$/.test(number)?doc_kind+':'+code+':'+number:null;
}
