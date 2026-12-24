import sharp from 'sharp';
export async function businessInput(body){
 const {op,version,inherit}=body;
 if(op==='read')return {op};
 if(op!=='save'||!body.fields||typeof version!=='string')throw Error('Confira o cadastro.');
 const fields={};
 for(const [key,val] of Object.entries(body.fields)){
  if(!['name','phone','whatsapp','email','website','cep','street','house','extra','district','city','uf'].includes(key)||typeof val!=='string'||val.length>180)throw Error('Campo inválido ou protegido.');
  fields[key]=val.trim();
 }
 if(fields.email&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(fields.email))throw Error('E-mail inválido.');
 if(fields.website&&!/^https?:\/\/[^\s/]+\.[^\s]+$/i.test(fields.website))throw Error('Informe o website com https://');
 if(fields.website){
  try{const u=new URL(fields.website);if(u.username||u.password||!u.hostname.includes('.'))throw Error()}
  catch{throw Error('Website inválido.')}
 }
 if(fields.cep&&!/^\d{5}-?\d{3}$/.test(fields.cep))throw Error('CEP inválido.');
 if(fields.uf&&!/^[a-z]{2}$/i.test(fields.uf))throw Error('Informe a sigla da UF.');
 if(fields.uf)fields.uf=fields.uf.toUpperCase();
 for(const key of ['phone','whatsapp'])if(fields[key]&&(!/^[+ ().\d-]+$/.test(fields[key])||!/^\d{8,15}$/.test(fields[key].replace(/\D/g,''))))throw Error('Confira telefone e WhatsApp.');
 if(body.image){
  try{
   const [,type,encoded]=/^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+=*)$/.exec(body.image);
   const bytes=Buffer.from(encoded,'base64');
   if(bytes.length>1048576)throw Error();
   const source=sharp(bytes,{limitInputPixels:12000000,failOn:'warning'});
   const info=await source.metadata();
   if(info.format!==type||(info.pages||1)!==1)throw Error();
   const logo=await source.rotate().resize(320,320,{fit:'inside',withoutEnlargement:true}).flatten({background:'white'}).jpeg({quality:84}).toBuffer();
   if(logo.length>74000)throw Error();
   fields.logo='data:image/jpeg;base64,'+logo.toString('base64');
  }catch{throw Error('Logomarca inválida. Use PNG, JPEG ou WebP estático de até 1 MB e 12 megapixels.')}
 }
 return {op,fields,inherit:inherit===true,version};
}
