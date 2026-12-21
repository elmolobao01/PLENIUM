import test from 'node:test';
import assert from 'node:assert/strict';
import {commercialMemory} from '../src/lib/chatbot/commercial-memory.js';
import {institutionalCatalogReply,INSTITUTIONAL_ORG} from '../src/lib/chatbot/institutional-catalog.js';
import {offers} from '../src/lib/commercial/portfolio.js';
import {prepare} from '../src/app/portal/hotel-copy.mjs';
const products=offers.map(o=>({...o,monthly_price:o.price,active:true}));
const previous={codes:['HOTELARIA_ECO'],revision:5,profile:{family:'HOTELARIA',quantities:{unidades:1,quartos:10,usuarios:3},needs:['Lista de espera']}};
const args=(message,state={codes:[],revision:0},catalog=products)=>({message,job:{},base:'https://example.test',fetchImpl:async url=>Response.json(url.includes('nexus_products')?catalog:[state])});
const ask=(...a)=>commercialMemory(args(...a));
const a='Tenho uma pousada com 10 quartos e três usuários. Preciso controlar reservas, hospedagens, caixa e fluxo de caixa operacional. Qual plano vocês recomendam?';
test('A | CORE e caixa operacional com e sem memória',async()=>{
 for(const r of [(await ask(a)).result,(await ask(a,previous)).result,await institutionalCatalogReply({...args(a),organizationId:INSTITUTIONAL_ORG,planCode:'CHATBOT_AI',config:{active:true}})]){
  assert.match(r.reply,/Hotelaria CORE.*89,90/);assert.match(r.reply,/estornos/);assert.doesNotMatch(r.reply,/Gestão|painel dedicado|precisa de confirmação/i);
 }
});
test('B | pré-check-in planejado e somente a informação ausente',async()=>{
 const first=await ask('Tenho uma pousada com 10 quartos e preciso de um sistema que permita pré-check-in digital. Qual plano vocês oferecem?');
 assert.match(first.result.reply,/planejamento para ECO e INTEGRA.*Pré-check-in digital/);
 assert.match(first.result.reply,/recepção/);assert.match(first.result.reply,/apenas a quantidade de pessoas/);
 const second=await ask('três',{codes:[],profile:first.profile});
 assert.equal(second.profile.quantities.usuarios,3);assert.doesNotMatch(second.result.reply,/informe apenas/);
});
test('C | consulta preserva proposta e usa preços ativos',async()=>{
 for(const m of ['pl:offers','Consultar ofertas']){
  const r=await ask(m,previous,products.map(x=>x.code==='HOTELARIA_CORE'?{...x,monthly_price:91}:x));
  assert.equal(r.result.proposalCodes,undefined);assert.match(r.result.reply,/Hotelaria CORE.*91,00/);assert.match(r.result.reply,/Hotelaria ECO/);
  assert.deepEqual(r.state,previous);
 }
 assert.doesNotMatch((await ask(a,previous,[])).result.reply,/89,90/);
});
test('D | atualização de capacidade conserva usuários',async()=>{
 const r=await ask('Agora tenho 16 acomodações',previous);
 assert.match(r.result.reply,/Hotelaria ECO.*179,90/);assert.match(r.result.reply,/planejado/);
 assert.equal(r.profile.quantities.usuarios,3);assert.deepEqual(r.result.proposalCodes,previous.codes);
});
test('E | Gestão não é caixa da recepção',async()=>{
 const r=await ask('Preciso de contas a pagar, despesas, fornecedores e fluxo de caixa empresarial.',previous);
 assert.match(r.result.reply,/Gestão.*planejamento/);assert.equal(r.result.proposalCodes,undefined);
});
test('Outros segmentos com e sem limite quantitativo',async()=>{
 assert.match((await ask('Tenho uma escola com 100 alunos')).result.reply,/Educação/);
 assert.match((await ask('Tenho um restaurante. Qual plano recomendam?')).result.reply,/Restaurante/);
});
const item={id:'x',name:'01',capacity:2,category:'Luxo',floor:'1',accommodation_type:'Chalé',occupancy_type:'Duplo',room_features:[{id:'f',quantity:2}],reservations:[1],unit_id:'A',history:['old']};
const from={featureItems:[{id:'f',name:'TV'}],items:[item]};
const to={items:[],featureItems:[{id:'g',name:'TV'}],classifications:['category','floor','type','occupancy'].map((kind,i)=>({kind,name:['Luxo','1','Chalé','Duplo'][i]}))};
test('Lote sem histórico, remapeamento e recusa de vínculo ambíguo',()=>{
 const options={names:['02','03']};
 const result=prepare('rooms',item,from,to,options);
 assert.equal(result.length,2);assert.equal(result[0].room_features[0].id,'g');
 for(const k of ['id','unit_id','reservations','history'])assert.ok(!(k in result[0]));
 assert.throws(()=>prepare('rooms',item,from,{...to,featureItems:[]},options));
 assert.throws(()=>prepare('rooms',item,from,{...to,featureItems:[...to.featureItems,...to.featureItems]},options));
 assert.throws(()=>prepare('rooms',item,from,to,{names:['a','A']}));
});
test('Tarifa, período, regra, pacote e diária preservam valores sem reaproveitar chaves',()=>{
 const plans=[{id:'t',name:'Verão'}],settings=[{id:'p',kind:'period',plan_id:'t',config:{label:'Base',priority:'low',recurrence:'daily'}},{kind:'modality',id:'m'}];
 const d={...to,plans,settings,services:[{id:'f',name:'Café'}]};
 const options={names:['Novo'],plan:'t'};
 assert.equal(prepare('plan',plans[0],d,d,options)[0].periods[0].id,undefined);
 assert.throws(()=>prepare('period',settings[0],d,d,options));
 const periods=prepare('period',settings[0],d,d,{...options,windows:[{priority:'high',id:'p'}]})[0].periods;
 assert.equal(periods[0].id,'p');assert.equal(periods[1].id,undefined);
 for(const kind of ['rule','package','price']){
  const row=prepare(kind,{id:'old',config:{value:123,service_ids:['f']}},d,{...d,services:[{id:'other',name:'Café'}]},{...options,category:['Luxo'],occupancy:'Duplo',modality:'m'})[0];
  assert.equal(row.config.value,123);assert.deepEqual(row.config.service_ids,['other']);assert.equal(row.id,undefined);
 }
});
