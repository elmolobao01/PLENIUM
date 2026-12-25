const assert=require('node:assert/strict'),es=require('esbuild'),pw=require('playwright-core');
module.exports=async({manage,u,plan})=>{
 const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Policy from './hotel-policy.jsx';import Rates from './hotel-rates.jsx';
 createRoot(document.querySelector('#app')).render(location.pathname==='/rates'?<Rates/>:<Policy unit="${u}" onSaved={()=>{}}/>);`;
 const code=es.buildSync({stdin:{contents:src,resolveDir:process.cwd()+'/src/app/portal',loader:'jsx'},alias:{'@':process.cwd()+'/src'},loader:{'.css':'empty'},outfile:'bundle.js',jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
 const c=(await import(require.resolve('@sparticuz/chromium'))).default;
 const browser=await pw.chromium.launch({args:c.args,executablePath:await c.executablePath()});
 const p=await browser.newPage();p.setDefaultTimeout(4000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 try{
 await p.route('**/*',async route=>{
 const req=route.request(),kind=new URL(req.url()).searchParams.get('kind');
 if(!kind)return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
 try{
 const list=await manage(req.method()==='POST'?req.postDataJSON():{});
 const units=[{id:u,name:'Hotel'}];
 return route.fulfill({json:kind==='policy'?{...list,units,persisted:true}:{profiles:list.profiles,units,items:[],plans:[{name:'Alta',id:plan,active:true}],settings:[],manageCatalog:true,writable:true,copyTier:'ECO'}});
 }catch(e){return route.fulfill({status:400,json:{message:e.message}})}
 });
 const btn=name=>p.getByRole('button',{name,exact:true});
 await p.goto('https://mock.test/policy');await p.addScriptTag({content:code});
 await p.setViewportSize({width:375,height:690});
 await btn('Nova política').click();
 const name=p.getByLabel('Nome',{exact:true});
 await name.fill('Teste descarte');
 const early=p.getByLabel('Permitir check-in antecipado');
 await early.uncheck();assert.equal(await p.getByLabel('Antecipação máxima',{exact:false}).count(),0);
 await early.check();await p.getByLabel('Modalidade de cobrança').first().selectOption('hour');
 await p.getByLabel('Valor (R$)').first().fill('60');
 p.once('dialog',d=>d.dismiss());await btn('Cancelar').click();assert.equal(await name.inputValue(),'Teste descarte');
 p.once('dialog',d=>d.accept());await btn('Cancelar').click();
 assert.equal(await p.locator('dialog').count(),0);
 await p.setViewportSize({width:1200,height:800});
 await btn('Duplicar e editar').first().click();await p.getByLabel('Nome',{exact:true}).fill('Cópia teste');
 await btn('Salvar política').click();await p.getByText('Política salva.').waitFor();
 assert((await manage()).profiles.some(x=>x.name==='Cópia teste'));
 await p.goto('https://mock.test/rates');await p.addScriptTag({content:code});
 await btn('Tarifas').click();await btn('Editar').first().click();
 const pick=p.locator('dialog label').filter({hasText:'Política de Hospedagem'}).locator('select');
 await pick.first().waitFor();assert.equal(await pick.count(),2);
 await pick.first().selectOption({label:'Evento'});
 await p.locator('dialog').getByText(/Entrada 10:00/).first().waitFor();
 assert.deepEqual(errors,[]);console.log('OK · Chromium, duplicação, política por tarifa e período');
 }catch(e){console.log(errors,(await p.locator('body').innerText()).slice(-700));throw e}finally{await browser.close()}
};
