const es=require('esbuild'),pw=require('playwright-core'),assert=require('node:assert/strict');
const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Hotel from './hotelaria';import Rates from './hotel-rates';createRoot(document.querySelector('#app')).render(location.pathname==='/rates'?<Rates/>:<Hotel kind='rooms'/>);`;
const code=es.buildSync({stdin:{contents:src,resolveDir:process.cwd()+'/src/app/portal',loader:'jsx'},alias:{'@':process.cwd()+'/src'},loader:{'.css':'empty'},outfile:'bundle.js',jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"development"'}}).outputFiles[0].text;
(async()=>{
 const c=(await import(require.resolve('@sparticuz/chromium'))).default;
 const browser=await pw.chromium.launch({args:c.args,executablePath:await c.executablePath()});
 const fs=require('fs');
 try{
 const p=await browser.newPage();p.setDefaultTimeout(3500);
 const rooms=['01','16'].map(name=>({name,id:crypto.randomUUID(),active:true,capacity:2,category:'Luxo',occupancy_type:'Duplo',floor:'Térreo',accommodation_type:'Casa',room_features:[{id:'tv',quantity:2}]}));
 const classes=['category','occupancy','floor','type'].map((kind,i)=>({kind,id:kind,name:['Luxo','Duplo','Térreo','Casa'][i],active:true}));
 const settings=[{id:'m',kind:'modality',name:'Simples',active:true},{id:'p',name:'Diária',kind:'price',plan_id:'a',active:true,config:{category_id:'category',occupancy_id:'occupancy',modality_id:'m',value:170}}];
 let sent=0;
 await p.route('**/*',async route=>{
  const r=route.request();
  if(!r.url().includes('hotelaria'))return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
  if(r.method()==='PATCH'){
   const body=r.postDataJSON();Object.assign(rooms.find(x=>x.id===body.id),body);
   return route.fulfill({json:{ok:true}});
  }
  if(r.method()==='POST'){
   sent++;
   if(sent===1)return route.fulfill({status:400,json:{message:'Falha simulada'}});
   const body=r.postDataJSON();
   assert.equal(body.cells[0].value,'201');
   settings.push({...settings[1],id:'new',plan_id:'b',config:{...settings[1].config,value:201}});
   return route.fulfill({json:{ok:true,updated:1}});
  }
  return route.fulfill({json:{units:[{id:'u',name:'Sul'}],manageCatalog:true,writable:true,copyTier:p.url().endsWith('core')?null:'ECO',items:rooms,featureItems:[{name:'TV',id:'tv'}],classifications:classes,plans:['a','b'].map(id=>({id,name:id,active:true})),settings}});
 });
 const open=async path=>{
  await p.goto('https://mock.test/'+path);await p.addScriptTag({content:code});
  for(const file of fs.readdirSync('.next/static/css').filter(f=>f.endsWith('.css')))await p.addStyleTag({path:'.next/static/css/'+file});
 };
 const btn=name=>p.getByRole('button',{name,exact:true}),dialog=p.locator('dialog');
 for(const [i,path] of ['core','eco'].entries()){
  await open(path);await btn('Editar').nth(i).click();
  assert.equal(await dialog.getByLabel('Número ou identificação').inputValue(),rooms[i].name);
  await dialog.locator('summary').click();
  await dialog.getByLabel('Quantidade de TV').fill('3');
  await dialog.getByLabel('Número ou identificação').fill('UH '+i);
  await btn('Salvar edição').click();await p.getByText(/Cadastro salvo/).waitFor();await p.getByText('UH '+i).first().waitFor();
  assert.equal(rooms[i].room_features[0].quantity,3);
 }
 await open('rates');await btn('Duplicar diárias').click();
 await dialog.getByRole('group',{name:'Destino',exact:true}).getByLabel('Tarifa').selectOption('b');
 await dialog.getByLabel('Copiar valor').check();
 await dialog.getByLabel('Novo valor').fill('201');
 await btn('Confirmar duplicação').click();
 await dialog.getByText('Falha simulada').waitFor();
 assert.equal(await dialog.getByLabel('Novo valor').inputValue(),'201');
 await btn('Confirmar duplicação').click();await p.getByText(/diária\(s\) duplicada/).waitFor();
 assert.equal(await dialog.count(),0);assert.equal(sent,2);
 assert.equal(await p.locator('.hotel-rate-matrix select').first().inputValue(),'a');
 console.log('OK · janelas CORE/ECO e matriz');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
