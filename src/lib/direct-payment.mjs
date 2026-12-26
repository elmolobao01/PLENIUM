const ascii=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 ]/g,'').trim();
export function pixKey(type,input){
 const raw=String(input||'').trim(),digits=raw.replace(/\D/g,'');
 if(type==='email'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)&&raw.length<=77&&/^[!-~]+$/.test(raw))return raw.toLowerCase();
 if(type==='aleatoria'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(raw))return raw.toLowerCase();
 if(!/^[+\d() .\/-]+$/.test(raw))return '';
 if(type==='celular'&&/^(55)?[1-9]\d9\d{8}$/.test(digits))return '+55'+digits.slice(-11);
 const n=type==='cpf'?11:type==='cnpj'?14:0;
 if(!n||digits.length!==n||/^(\d)\1+$/.test(digits))return '';
 for(let j=n-2;j<n;j++){
 let sum=0;for(let i=0;i<j;i++)sum+=+digits[i]*(n===11?j+1-i:(j-i-1)%8+2);
 if((sum*10%11)%10!==+digits[j])return '';
 }
 return digits;
}
export function pix({keyType,keyValue,beneficiary,city},amount,ref){
 const key=pixKey(keyType,keyValue),name=ascii(beneficiary).slice(0,25),town=ascii(city).slice(0,15);
 const field=(id,v)=>id+String(v.length).padStart(2,'0')+v;
 if(!key||!name||!town||!(Number(amount)>0)||!Number.isFinite(+amount)||!(/^[a-zA-Z0-9]{1,25}$/.test(ref)))throw Error('Confira chave Pix, beneficiário, cidade e valor.');
 const body='000201'+field('26','0014br.gov.bcb.pix'+field('01',key))+'520400005303986'+field('54',Number(amount).toFixed(2))+'5802BR'+field('59',name)+field('60',town)+field('62',field('05',ref))+'6304';
 let crc=65535;for(const c of body){crc^=c.charCodeAt(0)<<8;for(let i=0;i<8;i++)crc=((crc<<1)^(crc&32768?4129:0))&65535}
 return body+crc.toString(16).padStart(4,'0').toUpperCase();
}
export function validLink(s){
 try{const u=new URL(s);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&['www.asaas.com','asaas.com','mpago.la','www.mercadopago.com.br','pag.ae','pagamento.pagseguro.uol.com.br','pay.sumup.com','link.stone.com.br','cielolink.com.br'].includes(u.hostname)&&u.pathname.length>1}catch{return false}
}
