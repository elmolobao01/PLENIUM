import test from 'node:test';
import assert from 'node:assert/strict';
import {commands,freezeSource,sequence} from '../src/app/portal/hotel-copy.mjs';
import {copyOperation} from '../src/app/api/portal/hotelaria/copy.mjs';

test('Numeração automática admite prefixo, zeros e transição de dígitos',()=>{
 assert.deepEqual(sequence({prefix:'UH ',start:99,width:3,count:2}),['UH 099','UH 100']);
 assert.deepEqual(sequence({start:1,width:1,count:1}),['1']);
 for(const count of [0,-2,1.5,101])assert.throws(()=>sequence({start:1,width:1,count}));
});
test('CORE e recursos avançados do INTEGRA bloqueados antes da leitura',async()=>{
 const options={kind:'rooms',area:'rooms',action:'options'};
 await assert.rejects(copyOperation(options,'CORE',15),/Licença/);
 for(const item of [{sequence:{}},{model:'a'},{area:'rates',kind:'structure'},{action:'save'}])
  await assert.rejects(copyOperation({...options,...item},'ECO',40),/INTEGRA/);
});
test('Modelo de limpeza ignora histórico, execução e critérios sem vínculo ativo',()=>{
 const type={id:'c',name:'Diária',area:'cleaning',orders:['x'],config:{criteria:['a'],inspection:true,minutes:40,checklist:[{label:'Cama',result:'done',actor:'operador'}]}};
 const d={catalog:[{id:'a',kind:'inspection',name:'Cama'}],items:[],types:[type]};
 const saved=freezeSource('cleaning',type,d);
 type.config.minutes=10;
 assert.equal(saved.types[0].config.minutes,40);
 assert.doesNotMatch(JSON.stringify(saved),/orders|result|operador/);
 assert.throws(()=>commands('cleaning',saved.types[0],saved,{...d,catalog:[]},{names:['B']}),/vínculo/);
});
test('Equipamento exige categoria válida e remapeia a acomodação',()=>{
 const item={id:'e',kind:'equipment',name:'Ar',parent_id:'cat',config:{room_id:'a'}};
 const snap=freezeSource('equipment',item,{catalog:[{kind:'maintenance_category',id:'cat',name:'Clima'}],items:[{id:'a',name:'01'}]});
 const to={catalog:[{kind:'maintenance_category',id:'cat2',name:'Clima'}],types:[],items:[{id:'b',name:'01'}]};
 const [row]=commands('equipment',snap.catalog[0],snap,to,{names:['Ar 2']});
 assert.equal(row.body.parent_id,'cat2');assert.equal(row.body.config.room_id,'b');
});
test('Estrutura recusa serviço não selecionado e não grava IDs da origem nos vínculos',()=>{
 const x={id:'x',name:'Base'},from={plans:[x],settings:[{id:'d',plan_id:'x',kind:'period',config:{priority:'low'}},
 {id:'p',kind:'package',name:'Pacote',plan_id:'x',config:{service_ids:['s']}}],services:[{id:'s',name:'Café',config:{basis:'stay'}}]};
 const opts={names:['Nova']};
 assert.throws(()=>commands('structure',x,freezeSource('structure',x,from,['p','d']),from,opts),/vínculo/);
 const rows=commands('structure',x,freezeSource('structure',x,from),from,opts);
 assert.deepEqual(rows.at(-1).body.config.service_ids,[rows.find(r=>r.type==='service').key]);
 assert.equal(rows.at(-1).body.plan_id,rows[0].key);
});
test('Revisão de lote recusa identificação repetida antes da transação',()=>{
 const x={id:'x',name:'Café',config:{basis:'stay'}};
 assert.throws(()=>commands('service',x,{services:[x]},{services:[]},{names:['Água',' água ']}),/distintos/);
});
