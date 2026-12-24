const es=require('esbuild'),pw=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
module.exports=async function testScreen({run,u,r1,r2}){
 const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Sales from './hotel-sales.jsx';createRoot(document.querySelector('#app')).render(<Sales settings={location.pathname==="/settings"} organization={{nomeFantasia:'Hotel'}} unit="${u}" invalidate={()=>{}}/>);`;
 const code=es.buildSync({stdin:{contents:src,resolveDir:process.cwd()+'/src/app/portal',loader:'jsx'},alias:{'@':process.cwd()+'/src'},loader:{'.css':'empty'},outfile:'bundle.js',jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
 const c=(await import(require.resolve('@sparticuz/chromium'))).default;
 const browser=await pw.chromium.launch({args:c.args,executablePath:await c.executablePath()});
 const p=await browser.newPage();p.setDefaultTimeout(4500);
 try{
 const errors=[];p.on('pageerror',e=>errors.push(e.message));let loseResponse=true;
 await p.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),kind=url.searchParams.get('kind');
  if(url.pathname.endsWith('.png'))return route.fulfill({path:'public/branding/plenium-symbol.png'});
  if(!kind)return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
  if(kind==='operations'&&req.method()==='POST'&&req.postDataJSON().action==='quote')return route.fulfill({json:{total:140}});
  if(kind==='operations')return route.fulfill({json:req.method()==='GET'?{rooms:[r1,r2].map((id,i)=>({id,name:'Quarto '+i,capacity:3})),reservations:[],services:[]}:{options:[{id:'a',name:'Teste',nights:[],total:140}]}});
  if(req.method()==='GET')return route.fulfill({json:{unit:u,units:[{id:u,name:'Hotel'}],manageCatalog:true}});
  try{
   const input=req.postDataJSON(),result=await run(input);
   if(loseResponse&&input.op==='save'){loseResponse=false;return route.fulfill({status:503,json:{message:'Resposta interrompida'}})}
   return route.fulfill({json:result});
  }catch(e){console.error(e);return route.fulfill({status:400,json:{message:e.message}})}
 });
 await p.goto('https://mock.test/settings');await p.addScriptTag({content:code});
 await p.getByLabel('Prazo após emissão').fill('4');
 await p.getByText('Salvar configurações comerciais').click();
 await p.getByText('Configurações salvas.').waitFor();
 assert.equal((await run({op:'settings'})).config.duration,'4');
 await p.goto('https://mock.test');await p.addScriptTag({content:code});
 for(const file of fs.readdirSync('.next/static/css').filter(f=>f.endsWith('.css')))await p.addStyleTag({path:'.next/static/css/'+file});
 const btn=name=>p.getByRole('button',{name,exact:true});
 await btn('Novo orçamento').click();
 for(const [name,value] of [['Cliente ou potencial hóspede','Marina'],['Entrada','2099-01-01'],['Saída','2099-01-02']])
 await p.getByLabel(name).fill(value);
 await p.getByLabel('Acomodação · tipo').selectOption(r1);
 await p.getByLabel('Modalidade e tarifa').selectOption('a');
 await btn('Calcular e salvar rascunho').click();
 await p.getByText('Resposta interrompida').waitFor();
 assert.equal(await p.getByLabel('Cliente ou potencial').inputValue(),'Marina');
 await btn('Calcular e salvar rascunho').click();
 await p.getByText('Rascunho salvo',{exact:false}).waitFor();assert.equal((await run({op:'list'})).items.filter(x=>x.name==='Marina').length,1);
 await btn('Abrir').first().click();await btn('Editar rascunho').click();assert.equal(await p.getByLabel('Cliente ou potencial').inputValue(),'Marina');await p.getByText('Total da alternativa',{exact:false}).waitFor();await btn('Calcular e salvar rascunho').click();await btn('Abrir').first().click();await btn('Emitir orçamento').click();
 await p.getByLabel('Alternativa aprovada',{exact:true}).selectOption('0');
 await btn('Registrar aprovação').click();
 await btn('Converter alternativa aprovada em reserva').waitFor();
 const download=p.waitForEvent('download');await btn('Baixar PDF').click();
 const pdf=fs.readFileSync(await (await download).path());
 assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.includes('Marina'));
 await p.setViewportSize({width:390,height:820});
 assert.ok(await p.locator('.sheet').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
 assert.deepEqual(errors,[]);
 console.log('OK · Chromium, rascunho, aprovação, PDF e visualização a 390 px');
 }catch(e){console.log((await p.locator('body').innerText()).slice(-1700));throw e}
 finally{await browser.close()}
};
