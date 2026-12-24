const es=require('esbuild'),pw=require('playwright-core'),assert=require('node:assert/strict'),fs=require('fs');
module.exports=async function testScreen({run,u,r1,r2,direct,identity,businessInput,pending}){
 const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Business from './hotel-business.jsx';import Sales from './hotel-sales.jsx';createRoot(document.querySelector('#app')).render(location.pathname==='/identity'?<Business product="Hotelaria · ECO" onBusiness={()=>{}}/>:<Sales resume={location.pathname==='/advance'?'${pending}':null} resumed={()=>{}} settings={location.pathname==="/settings"} organization={{nomeFantasia:'Hotel'}} unit="${u}" invalidate={()=>{}}/>);`;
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
  if(kind==='business')return route.fulfill({json:{...await identity(null,await businessInput(req.postDataJSON())),units:[]}});
  if(kind==='operations'&&req.method()==='POST'&&req.postDataJSON().action==='quote')return route.fulfill({json:{total:140}});
  if(kind==='operations')return route.fulfill({json:req.method()==='GET'?{rooms:[r1,r2].map((id,i)=>({id,name:'Quarto '+i,capacity:3})),reservations:[{id:direct,status:'occupied',room_id:r1,arrival:'2025-01-01',departure:'2025-01-02'}],services:[]}:{options:[{id:'a',name:'Teste',nights:[],total:140}]}});
  if(req.method()==='GET')return route.fulfill({json:{unit:u,units:[{id:u,name:'Hotel'}],manageCatalog:true}});
  try{
   const input=req.postDataJSON(),result=await run(input);
   if(loseResponse&&input.op==='save'){loseResponse=false;return route.fulfill({status:503,json:{message:'Resposta interrompida'}})}
   return route.fulfill({json:result});
  }catch(e){console.error(e);return route.fulfill({status:400,json:{message:e.message}})}
 });
 await p.goto('https://mock.test/identity');await p.addScriptTag({content:code});
 await p.getByLabel('Bairro').fill('Centro');
 await p.locator('input[type=file]').setInputFiles('public/branding/plenium-symbol.png');
 await p.getByText('Salvar dados').click();
 await p.getByText('Dados salvos com sucesso.').waitFor();
 assert.equal((await identity(null)).business.district,'Centro');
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
 await btn('Abrir').first().click();await btn('Editar rascunho').click();assert.equal(await p.getByLabel('Cliente ou potencial').inputValue(),'Marina');await p.getByText('Total da alternativa',{exact:false}).waitFor();await btn('Calcular e salvar rascunho').click();await btn('Abrir').first().click();await btn('Atualizar dados do rascunho').click();
 await p.getByText('Versão registrada.').waitFor();
 const preview=p.waitForEvent('download');await btn('Baixar PDF').click();
 const paper=fs.readFileSync(await (await preview).path());
 assert.ok(paper.includes('RASCUNHO'));assert.ok(paper.includes('Powered by PLENIUM'));
 await btn('Emitir orçamento').click();
 await p.getByLabel('Alternativa aprovada',{exact:true}).selectOption('0');
 await btn('Registrar aprovação').click();
 await btn('Converter alternativa aprovada em reserva').waitFor();
 const download=p.waitForEvent('download');await btn('Baixar PDF').click();
 const pdf=fs.readFileSync(await (await download).path());
 assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(pdf.includes('Marina'));assert.ok(!pdf.includes('RASCUNHO'));assert.ok(pdf.includes('Hotel Azul'));
 await p.setViewportSize({width:390,height:820});
 assert.ok(await p.locator('.sheet').evaluate(x=>x.scrollWidth<=x.clientWidth+1));
 await btn('Vouchers').click();
 await p.getByLabel('Reserva',{exact:true}).selectOption(direct);
 const file=p.waitForEvent('download');await btn('Baixar PDF').click();
 const ticket=fs.readFileSync(await (await file).path());
 for(const item of ['VCH-','RES-','35,00','105,00','Powered by PLENIUM'])assert.ok(ticket.includes(item),item);
 assert.ok(!ticket.includes(direct));assert.deepEqual(errors,[]);
 if(pending){
  await p.goto('https://mock.test/advance');await p.addScriptTag({content:code});
  const convert=btn('Converter alternativa aprovada em reserva');
  await convert.click();
  const submit=btn('Efetivar reserva');
  assert.ok(await submit.isDisabled());
  await btn('Cancelar operação').click();
  await convert.click();
  await p.locator('dialog select').selectOption('pix');
  await p.getByLabel('Valor recebido (R$)').fill('42');
  await p.getByLabel('Confirmo o recebimento').check();
  await btn('Registrar recebimento').click();
  await p.getByText(/Adiantamento registrado/).waitFor();
  await convert.click();await submit.click();
  await btn('Consultar voucher da reserva').waitFor();
  assert.deepEqual(errors,[]);
  console.log('OK · Chromium, cancelar, registrar Pix e efetivar com sinal de 30%');
 }
 console.log('OK · Chromium, rascunho, aprovação, PDF e visualização a 390 px');
 }catch(e){console.log((await p.locator('body').innerText()).slice(-1700));throw e}
 finally{await browser.close()}
};
