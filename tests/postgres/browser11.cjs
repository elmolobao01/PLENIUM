const es=require('esbuild'),pw=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
module.exports=async function testScreen({run,u,r1,r2}){
 const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Sales from './hotel-sales';createRoot(document.querySelector('#app')).render(<Sales organization={{nomeFantasia:'Hotel'}} unit="${u}" invalidate={()=>{}}/>);`;
 const code=es.buildSync({stdin:{contents:src,resolveDir:process.cwd()+'/src/app/portal',loader:'jsx'},alias:{'@':process.cwd()+'/src'},loader:{'.css':'empty'},outfile:'bundle.js',jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
 const c=(await import(require.resolve('@sparticuz/chromium'))).default;
 const browser=await pw.chromium.launch({args:c.args,executablePath:await c.executablePath()});
 const p=await browser.newPage();p.setDefaultTimeout(4500);
 try{
 p.on('pageerror',console.error);
 await p.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),kind=url.searchParams.get('kind');
  if(url.pathname.endsWith('.png'))return route.fulfill({path:'public/branding/plenium-symbol.png'});
  if(!kind)return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
  if(kind==='operations')return route.fulfill({json:req.method()==='GET'?{rooms:[r1,r2].map((id,i)=>({id,name:'Quarto '+i,capacity:3})),reservations:[],services:[]}:{options:[{id:'a',name:'Teste',nights:[],total:140}]}});
  if(req.method()==='GET')return route.fulfill({json:{unit:u,units:[{id:u,name:'Hotel'}],manageCatalog:true}});
  try{return route.fulfill({json:await run(req.postDataJSON())})}catch(e){console.error(e);return route.fulfill({status:400,json:{message:e.message}})}
 });
 await p.goto('https://mock.test');await p.addScriptTag({content:code});
 for(const file of fs.readdirSync('.next/static/css').filter(f=>f.endsWith('.css')))await p.addStyleTag({path:'.next/static/css/'+file});
 const btn=name=>p.getByRole('button',{name,exact:true});
 await btn('Novo orçamento').click();
 for(const [name,value] of [['Cliente ou potencial hóspede','Marina'],['Entrada','2099-01-01'],['Saída','2099-01-02'],['Validade','2098-12-30T12:00'],['Condições de pagamento','PIX'],['Política de cancelamento','48 horas'],['Endereço e contatos','Rua 1']])
 await p.getByLabel(name).fill(value);
 await p.getByLabel('Acomodação · tipo').selectOption(r1);
 await p.getByLabel('Modalidade e tarifa').selectOption('a');
 await btn('Calcular e salvar rascunho').click();
 await btn('Aguardando resposta').click();
 await p.getByLabel('Alternativa aprovada',{exact:true}).selectOption('0');
 await btn('Registrar aprovação').click();
 await btn('Converter alternativa aprovada em reserva').waitFor();
 const download=p.waitForEvent('download');await btn('Baixar PDF').click();
 const pdf=fs.readFileSync(await (await download).path());
 assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.includes('Marina'));
 await p.setViewportSize({width:390,height:820});
 assert.ok(await p.locator('.sheet').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
 console.log('OK · Chromium, rascunho, aprovação, PDF e visualização a 390 px');
 }catch(e){console.log((await p.locator('body').innerText()).slice(-500));throw e}
 finally{await browser.close()}
};
