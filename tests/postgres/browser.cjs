const es=require('esbuild'),pw=require('playwright-core'),assert=require('node:assert/strict');
const src=`import React from 'react';import {createRoot} from 'react-dom/client';import Hotel from './hotelaria';createRoot(document.querySelector('#app')).render(<Hotel kind='rooms'/>);`;
const code=es.buildSync({stdin:{contents:src,resolveDir:process.cwd()+'/src/app/portal',loader:'jsx'},alias:{'@':process.cwd()+'/src'},loader:{'.css':'empty'},outfile:'bundle.js',jsx:'automatic',bundle:true,write:false,define:{'process.env.NODE_ENV':'"development"'}}).outputFiles[0].text;
(async()=>{
 assert.equal(process.env.PGHOST,'127.0.0.1');
 const c=(await import(require.resolve('@sparticuz/chromium'))).default;
 const browser=await pw.chromium.launch({args:c.args,executablePath:await c.executablePath()});
 const {Client}=require('pg'),db=new Client(),{randomUUID:id}=require('node:crypto'),fs=require('fs');
 const api=await import(process.cwd()+'/src/app/api/portal/hotelaria/copy.mjs');
 const [u,v,org,a,b,room]=Array.from({length:6},()=>id());
 const units=[{id:u,name:'Sul'},{id:v,name:'Norte'}],ctx={units,role:'MANAGER',products:[{code:'HOTELARIA_INTEGRA'}],organization_id:org};
 await db.connect();
 try{
 await db.query(fs.readFileSync('tests/postgres/schema.fixture','utf8'));
 await db.query(fs.readFileSync('supabase/migrations/PLENIUM-10.5.1.sql','utf8'));
 await db.query('insert into mock_scope values($1,$2),($3,$2)',[a,ctx,b]);
 await db.query('insert into nexus_organization_units values($1,$2),($1,$3)',[org,u,v]);
 await db.query("insert into nexus_hotel_rooms values($1,$2,$3,'101','Luxo',2,'1','Duplo','Apto','[]',true)",[room,org,u]);
 const errors=[];
 async function page(user){
  const p=await browser.newPage();p.setDefaultTimeout(3500);p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const r=route.request(),url=new URL(r.url()),unit=url.searchParams.get('unit');
   if(!url.pathname.includes('hotelaria'))return route.fulfill({contentType:'text/html',body:'<div id="app"></div>'});
   if(r.method()==='POST'){
    const x=r.postDataJSON();
    try{
     const result=await api.copyOperation(x,'INTEGRA',100,async args=>(await db.query('select nexus_hotel_copy($1,$2,$3,$4,$5) d',[org,x.dest,user,unit,args])).rows[0].d);
     return route.fulfill({json:result});
    }catch(e){console.log(e.message);return route.fulfill({status:400,json:{message:e.message}})}
   }
   return route.fulfill({json:{units,manageCatalog:true,writable:true,copyTier:'INTEGRA',items:[],classifications:[],featureItems:[]}})
  });
  await p.goto('https://mock.test');await p.addScriptTag({content:code});
  await p.locator('select').first().selectOption(u);await p.getByText(/Duplicar cadastro/).click();
  return p;
 }
 const p=await page(a);
 await p.getByLabel('Origem').selectOption(room);
 await p.getByLabel('Nome do modelo').fill('Suíte');
 await p.getByText('Salvar como modelo').click();await p.getByText('Modelos atualizados.').waitFor();
 await p.close();
 await db.query('delete from nexus_hotel_rooms');
 const other=await page(b);
 await other.getByLabel('Modelo salvo').selectOption({label:'Suíte'});
 await other.getByLabel('Unidade de destino').selectOption(v);
 await other.getByLabel('Numeração automática').check();
 await other.getByLabel('Prefixo opcional').fill('UH ');
 await other.getByLabel('Quantidade',{exact:true}).fill('3');
 await other.getByText('Revisar cópia').click();
 await other.getByText('Confirmar cópia').waitFor();
 assert.equal((await db.query('select * from nexus_hotel_rooms')).rowCount,0);
 await other.getByText('Confirmar cópia').click();await other.getByText(/Cópia concluída/).waitFor();
 assert.deepEqual((await db.query('select name from nexus_hotel_rooms where unit_id=$1 order by name',[v])).rows.map(x=>x.name),['UH 01','UH 02','UH 03']);
 assert.deepEqual(errors,[]);console.log('OK Chromium, duas sessões e PostgreSQL');
 }finally{await db.end();await browser.close()}
})();
