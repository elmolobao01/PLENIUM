const es=require('esbuild'),pw=require('playwright-core'),assert=require('node:assert/strict');
const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Hotel from './hotelaria';import Rates from './hotel-rates';createRoot(document.querySelector('#app')).render(location.pathname==='/rates'?<Rates/>:<Hotel kind='rooms'/>);`;
const code=es.buildSync({stdin:{contents:src,resolveDir:process.cwd()+'/src/app/portal',loader:'jsx'},alias:{'@':process.cwd()+'/src'},loader:{'.css':'empty'},outfile:'bundle.js',jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"development"'}}).outputFiles[0].text;
(async()=>{
 assert.equal(process.env.PGHOST,'127.0.0.1');
 const c=(await import(require.resolve('@sparticuz/chromium'))).default;
 const browser=await pw.chromium.launch({args:c.args,executablePath:await c.executablePath()});
 const {Client}=require('pg'),db=new Client(),{randomUUID:id}=require('node:crypto'),fs=require('fs');
 const api=await import(process.cwd()+'/src/app/api/portal/hotelaria/copy.mjs');
 const [u,v,org,a,b,room]=Array.from({length:6},()=>id());
 const units=[{id:u,name:'Sul'},{id:v,name:'Norte'}],ctx={units,role:'MANAGER',products:[{code:'HOTELARIA_ECO'}],organization_id:org};
 await db.connect();
 try{
 await db.query(fs.readFileSync('tests/postgres/schema.fixture','utf8'));
 await db.query(fs.readFileSync(process.env.PLENIUM_1051_SQL||'supabase/migrations/PLENIUM-10.5.1.sql','utf8'));
 await db.query('insert into mock_scope values($1,$2),($3,$2)',[a,ctx,b]);
 await db.query('insert into nexus_organization_units values($1,$2),($1,$3)',[org,u,v]);
 await db.query("insert into nexus_hotel_rooms values($1,$2,$3,'101','Luxo',2,'1','Duplo','Apto','[]',true)",[room,org,u]);
 const patch=fs.readFileSync('supabase/migrations/PLENIUM-10.5.2.sql','utf8');
 await db.query(patch);await db.query(patch);
 const cat=id();
 await db.query("insert into mock_catalog values($1,$2,$3,'maintenance_category','Clima','{}',null,true)",[cat,org,u]);
 const rpc=async args=>(await db.query('select nexus_hotel_copy($1,$2,$3,$2,$4) d',[org,u,a,args])).rows[0].d;
 const run=x=>api.copyOperation(x,'ECO',40,rpc);
 const x={kind:'maintenance_category',area:'maintenance',dest:u,action:'preview',source:cat,draft:{name:'Clima B',config:{}}};
 const {proof}=await run(x);
 await run({...x,action:'copy',request:id(),proof});
 assert.equal((await db.query("select * from mock_catalog where name='Clima B'")).rowCount,1);
 let writes=0,posts=0;
 const p=await browser.newPage();p.setDefaultTimeout(3000);p.on('pageerror',console.error);
 await p.route('**/*',async route=>{
 const r=route.request();
 if(!r.url().includes('hotelaria'))return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
 if(r.method()==='POST'){
 posts++;
 const body=r.postDataJSON();
 if(body.action==='copy'){writes++;await new Promise(done=>setTimeout(done,200))}
 try{return route.fulfill({json:await run(body)})}catch(e){console.log(e.message);return route.fulfill({status:400,json:{message:e.message}})}
 }
 const d=(await db.query("select nexus_hotel_copy_view($1,$2,$3,$4) d",[org,u,a,new URL(r.url()).searchParams.get('kind')])).rows[0].d;
 return route.fulfill({json:{...d,units,manageCatalog:true,writable:true,copyTier:p.url().endsWith('/core')?null:'ECO',classifications:d.classifications.map(y=>({...y,id:y.kind,active:true}))}});
 });
 await p.goto('https://mock.test');await p.addScriptTag({content:code});
 await p.locator('select').first().selectOption(u);
 const btn=name=>p.getByRole('button',{name,exact:true});
 const dialog=p.locator('dialog');
 const field=dialog.getByLabel('Número ou identificação');
 try{
 await btn('Duplicar 101').click();
 assert.equal(await field.inputValue(),'101');
 const css='.next/static/css';
 if(fs.existsSync(css)){
  for(const file of fs.readdirSync(css).filter(f=>f.endsWith('.css')))await p.addStyleTag({path:css+'/'+file});
  for(const width of [390,1280]){
   await p.setViewportSize({width,height:800});
   assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().width<=innerWidth));
  }
 }
 await dialog.getByText('Cancelar',{exact:true}).click();assert.equal(posts,0);
 await btn('Duplicar 101').click();
 await btn('Confirmar duplicação').click();
 await dialog.getByText(/Informe uma nova identificação/).waitFor();
 assert.equal(await field.inputValue(),'101');
 await field.fill('102');
 await dialog.locator('form').evaluate(f=>{f.requestSubmit();f.requestSubmit()});
 await btn('Duplicando…').waitFor();
 assert.ok(await btn('Duplicando…').isDisabled());
 await btn('Duplicar 102').waitFor();
 assert.equal(await dialog.count(),0);assert.equal(writes,1);
 assert.equal((await db.query('select * from nexus_hotel_rooms')).rowCount,2);
 await p.getByText(/Duplicação concluída/).waitFor();
 await db.query("insert into rates values(default,$1,$2,'modality','Completa','{}',null,true)",[org,u]);
 await p.goto('https://mock.test/rates');await p.addScriptTag({content:code});
 await p.locator('select').first().selectOption(u);
 await btn('Modalidades').click();await btn('Duplicar Completa').click();
 await dialog.getByLabel('Nome da modalidade').fill('Parcial');
 await btn('Confirmar duplicação').click();await btn('Duplicar Parcial').waitFor();
 assert.equal(await btn('Modalidades').getAttribute('aria-pressed'),'true');
 await p.goto('https://mock.test/core');await p.addScriptTag({content:code});
 await p.locator('select').first().selectOption(u);
 await btn('Editar').first().waitFor();
 assert.equal(await p.getByRole('button',{name:/Duplicar/}).count(),0);
 console.log('ECO OK');
 }catch(e){console.log((await p.locator('body').innerText()).slice(-750));throw e}
 }finally{await db.end();await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
