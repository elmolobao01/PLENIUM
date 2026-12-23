import test from 'node:test';
import assert from 'node:assert/strict';
import {individual,naturalRooms} from '../src/app/api/portal/hotelaria/individual.mjs';
import {copyOperation} from '../src/app/api/portal/hotelaria/copy.mjs';
const x={id:'id',name:'Base',active:true};
const scope={plans:[x],settings:[],services:[],items:[]};
test('Ordenação natural de quartos preserva a entrada',()=>{
 const a=['UH 10','02','UH 2','10','11','01','09','UH 1'].map(name=>({name}));
 assert.deepEqual(naturalRooms(a).map(i=>i.name),['01','02','09','10','11','UH 1','UH 2','UH 10']);
 assert.equal(a[0].name,'UH 10');
});
test('ECO tarifa remove IDs dos períodos e mantém a origem',()=>{
 const data={name:'Nova',periods:[{id:'old',label:'Novo',priority:'high',recurrence:'daily'}]};
 const [r]=individual('plan',x,scope,data);
 assert.deepEqual(r.body.periods,[{label:'Novo',priority:'high',recurrence:'daily'}]);
 assert.equal(data.periods[0].id,'old');
 assert.throws(()=>individual('plan',x,scope,{...data,name:'base'}));
});
test('ECO limpa históricos, configurações de ordens e identifica a categoria selecionada',()=>{
 for(const kind of ['equipment','procedure','material','inspection','linen','maintenance_category']){
  const cat={id:'cat',kind:'maintenance_category',name:'A'};
  const d={...scope,catalog:[cat],types:[],schedules:[]};
  const [r]=individual(kind,{...x,kind},d,{name:'Nova',parent_id:kind==='equipment'?'cat':null,config:{description:'Nova',events:[1],history:['A']}});
  assert.equal(r.type,kind);assert.equal(r.body.config.events,undefined);
  assert.equal(r.body.config.history,undefined);
 }
});
test('ECO clona período exclusivamente na tarifa de origem',()=>{
 const row={...x,kind:'period',plan_id:'id',config:{recurrence:'daily',label:'Base',priority:'low'}};
 const [r]=individual('period',row,{...scope,settings:[row]},{name:'Novo',plan_id:'outra',config:{priority:'high',recurrence:'daily'}});
 assert.equal(r.body.plan_id,'id');assert.equal(r.body.config.priority,'high');
});
test('ECO mantém tipo e serviço e ignora comandos do navegador',async()=>{
 const a={area:'rates',kind:'service',action:'preview',source:'id',draft:{name:'Novo',config:{basis:'stay',value:15}},commands:[{}]};
 const d={...scope,services:[{...x,config:{basis:'stay'}}]};
 const rpc=async body=>body.op==='read'?{source:d,dest:d}:body.op==='status'?{}:body;
 await assert.rejects(copyOperation(a,'CORE',15,rpc));
 const {proof}=await copyOperation(a,'ECO',40,rpc);
 const b={...a,action:'copy',proof,request:crypto.randomUUID()};
 const result=await copyOperation(b,'ECO',40,rpc);
 assert.equal(result.commands.length,1);assert.equal(result.commands[0].body.config.value,15);
 await assert.rejects(copyOperation({...b,proof:'x'},'ECO',40,rpc));
 await assert.rejects(copyOperation({...a,names:['a','b']},'ECO',40,rpc));
});
test('ECO protege diária, serviço, pacote, modalidade e regra tarifária',()=>{
 const d={...scope,settings:[{id:'m',kind:'modality',name:'A'}],classifications:[{id:'c',kind:'category',name:'Luxo'},{id:'u',kind:'occupancy',name:'Duplo'}]};
 for(const kind of ['modality','price','package','product','rule']){
 const [cmd]=individual(kind,{...x,kind},d,{name:'Novo',plan_id:'id',config:{item_kind:'product',value:79,modality_id:'m',category:'Luxo',occupancy:'Duplo'}});
 assert.equal(cmd.type,kind==='product'?'service':kind);assert.equal(cmd.body.id,undefined);
 }
});
test('Tipos, checklist e preventiva preservam vínculos sem copiar execução',()=>{
 const d={catalog:[{...x,kind:'procedure'}],types:[],schedules:[],items:[x]};
 for(const area of ['maintenance','cleaning']){
  const [r]=individual(area,{...x,area},d,{name:'Novo',config:{minutes:14,checklist:[{catalog_id:x.id,label:'A',done:true}]}});
  assert.deepEqual(r.body.config.checklist,[{catalog_id:x.id,label:'A'}]);
  assert.equal(r.body.area,area);
 }
 const [s]=individual('schedule',{...x,title:'Original'},d,{title:'Novo',room:x.id,planned_at:'2030-01-01T10:00',assignee:'A',last_at:'2020'});
 assert.equal(s.body.room,x.id);assert.equal(s.body.assignee,undefined);assert.equal(s.body.last_at,undefined);
});
test('Acomodação conserva itens e bloqueia excesso contratual',async()=>{
 const item={...x,category:'Luxo',floor:'1',occupancy_type:'Duplo',accommodation_type:'Apto',capacity:2,room_features:[{id:'f',quantity:2}]};
 const d={items:[item],featureItems:[{id:'f',name:'Mesa'}],classifications:['category','floor','occupancy','type'].map((kind,i)=>({kind,name:['Luxo','1','Duplo','Apto'][i]}))};
 const input={area:'rooms',kind:'rooms',source:x.id,draft:{...item,name:'02'},action:'preview'};
 const rpc=async body=>body.op==='read'?{source:d,dest:d}:body.op==='status'?{}:body;
 const {proof}=await copyOperation(input,'ECO',1,rpc);
 const b={...input,action:'copy',proof,request:crypto.randomUUID()};
 await assert.rejects(copyOperation(b,'ECO',1,rpc),/Limite contratual/);
 assert.deepEqual((await copyOperation(b,'ECO',40,rpc)).commands[0].body.room_features,item.room_features);
});
