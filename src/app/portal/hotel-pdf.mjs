// PDF 1.4, texto pesquisável em WinAnsi e logomarca incorporada uma única vez.
const ansi={'€':128,'“':147,'”':148,'‘':145,'’':146,'–':150,'—':151,'•':149,'…':133};
const literal=value=>'('+Array.from(String(value).normalize('NFC'),c=>{
 const n=ansi[c]??c.codePointAt(0);
 return n<32?' ':n>255?'?':n>126?'\\'+n.toString(8).padStart(3,'0'):'()\\'.includes(c)?'\\'+c:c
}).join('')+')';
const binary=s=>Uint8Array.from(s,c=>c.charCodeAt(0));
const stream=(s,dict='')=>`<<${dict} /Length ${s.length}>>\nstream\n${s}\nendstream`;
async function logo(src){
 const image=new Image();image.crossOrigin='anonymous';image.src=src||'/branding/plenium-symbol.png';await image.decode();
 const c=document.createElement('canvas');c.width=c.height=160;
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,160,160);
 const ratio=160/Math.max(image.width,image.height),w=image.width*ratio,h=image.height*ratio;
 g.drawImage(image,(160-w)/2,(160-h)/2,w,h);
 return atob(c.toDataURL('image/jpeg',.94).split(',')[1]);
}
export async function hotelPDF({commercial=false,draft=false,title,company,meta,filters='',columns,rows,logoUrl,download=true,totals=[],name='PLENIUM-Hotelaria'}){
 const wide=columns.length>6,large=columns.length>11;
 const [W,H]=large?[1191,842]:wide?[842,595]:[595,842],margin=27,width=W-54;
 const img=await logo(logoUrl).catch(()=>logo()),ctx=document.createElement('canvas').getContext('2d');
 const pages=[],stamp=new Date().toLocaleString('pt-BR',{timeZone:'America/Bahia'});
 let s='',y=0;
 const ink='.07 .14 .23',orange='.72 .22 .055';
 function rect(x,top,w,h,color){s+=`${color} rg ${x} ${H-top-h} ${w} ${h} re f\n`}
 function text(v,x,top,size=9,bold=false,color=ink){s+=`BT /${bold?'B':'R'} ${size} Tf ${color} rg ${x} ${H-top} Td ${literal(v)} Tj ET\n`}
 function wrap(value,limit,size,bold=false){
  ctx.font=(bold?'bold ':'')+size+'px Arial';
  const a=[];let line='';
  for(const word of String(value).replace(/\s+/g,' ').trim().split(' ')){
   if(line&&ctx.measureText(line+' '+word).width>limit*.95){a.push(line);line=''}
   if(line)line+=' ';
   for(const c of word){if(ctx.measureText(line+c).width>limit*.95){a.push(line);line=''}line+=c}
  }
  return a.concat(line);
 }
 const weights=columns.map(([,l,t])=>t==='money'?1.2:t==='time'?1.25:t==='number'?.85:/Detalhes|Serviços|Hóspede|Atividade|Materiais/.test(l)?1.55:1);
 const widths=weights.map(v=>v*width/weights.reduce((a,b)=>a+b));
 function band(cells,isHead=false,shade=false){
  const daily=commercial&&cells.length===5;
  const sizes=daily?[.14,.28,.15,.28,.15].map(x=>x*width):commercial?[width*.30,width*.70]:widths;
  const strong=commercial&&/^(Total|Saldo pendente|Hospedagem contratada)/.test(cells[0]);
  const heading=commercial&&/^(Alternativa|Acomodação|Pagamento$|Cancelamento$)/.test(cells[0]);
  if(daily&&cells[0]==='Data')isHead=true;
  if(commercial&&(isHead||heading)&&y+40>H-41)start();
  const lines=cells.map((v,i)=>wrap(v,sizes[i]-9,8,isHead||strong||heading));
  let remaining=Math.max(...lines.map(l=>l.length));
  while(remaining){
   if(y+18>H-41)start();
   const count=Math.min(remaining,Math.floor((H-41-y-7)/10)),height=count*10+7;
   rect(margin,y,width,height,isHead?ink:strong?'1 .92 .82':heading?'.86 .92 .96':shade?'.94 .96 .98':'1 1 1');
   let x=margin;
   lines.forEach((cell,i)=>{
    cell.splice(0,count).forEach((v,j)=>text(v,x+4,y+11+j*10,8,isHead||heading||strong,isHead?'1 1 1':strong?orange:ink));x+=sizes[i];
   });
   y+=height;remaining-=count;
  }
 }
 function start(){
  if(s)pages.push(s);
  s='';rect(0,0,W,4,orange);
  s+=`q 36 0 0 36 27 ${H-58} cm /Logo Do Q\n`;
  text(commercial?'H O S P E D A G E M':'PLENIUM   /   HOTELARIA',72,30,9,true,orange);
  y=48;
  for(const v of wrap(company||'PLENIUM',width-55,13,true)){text(v,72,y,13,true);y+=15}
  y+=9;text(title,margin,y,14,true);y+=16;
  for(const line of wrap([meta,filters].filter(Boolean).join('   |   '),width,9)){text(line,margin,y);y+=12}
  y+=4;
  if(!commercial)band(columns.map(c=>c[1]),true);else{rect(margin,y,width,1,orange);y+=6}
 }
 start();
 rows.forEach((row,i)=>band(row,false,i%2===0));
 if(!rows.length){y+=19;text('Nenhum registro no filtro.',margin,y)}
 if(totals.length){
  const lines=wrap(totals.join('    •    '),width-18,9,true);
  if(y+lines.length*13+36>H-41)start();
  y+=10;rect(margin,y,width,lines.length*13+24,'1 .95 .91');
  text('TOTAIS DO RECORTE',margin+8,y+12,8,true,orange);
  lines.forEach((v,i)=>text(v,margin+8,y+27+13*i,9,true));
 }
 pages.push(s);
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','',...['Helvetica','Helvetica-Bold'].map(f=>`<< /Type /Font /Subtype /Type1 /BaseFont /${f} /Encoding /WinAnsiEncoding >>`),stream(img,' /Type /XObject /Subtype /Image /Width 160 /Height 160 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode')];
 const refs=[];
 pages.forEach((content,i)=>{
  s=content;
  if(commercial&&draft)s+='q /Fade gs BT /B 68 Tf .16 .22 .32 rg .82 .57 -.57 .82 110 295 Tm (RASCUNHO) Tj ET Q\n';
  rect(margin,H-32,width,1,orange);text(commercial?'Powered by PLENIUM':'PLENIUM Hotelaria   •   Emitido em '+stamp+' (Bahia)',margin,H-17,8);text(`Página ${i+1} de ${pages.length}`,W-116,H-17,8,true);
  objects.push(stream(s));refs.push((objects.length+1)+' 0 R');
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /ExtGState << /Fade << /Type /ExtGState /ca 0.13 >> >> /Font << /R 3 0 R /B 4 0 R >> /XObject << /Logo 5 0 R >> >> /Contents ${objects.length} 0 R >>`);
 });
 objects[1]=`<< /Type /Pages /Kids [${refs.join(' ')}] /Count ${pages.length} >>`;
 const parts=['%PDF-1.4\n%âãÏÓ\n'];let bytes=parts[0].length,xref='0000000000 65535 f \n';
 objects.forEach((obj,i)=>{xref+=String(bytes).padStart(10,'0')+' 00000 n \n';const block=`${i+1} 0 obj\n${obj}\nendobj\n`;parts.push(block);bytes+=block.length});
 parts.push(`xref\n0 ${objects.length+1}\n${xref}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${bytes}\n%%EOF`);
 const blob=new Blob(parts.map(binary),{type:'application/pdf'}),a=document.createElement('a');
 if(!download)return blob; a.href=URL.createObjectURL(blob);a.download=name+'.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 return blob;
}
