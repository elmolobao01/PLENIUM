import test from 'node:test';
import assert from 'node:assert/strict';
import {portfolio,offers,eligible,recommend,requestedFeatures,hotelScopeNote} from '../src/lib/commercial/portfolio.js';
import {commercialScope} from '../src/lib/operational/scope.mjs';
import {planSummary} from '../src/lib/chatbot/institutional-catalog.js';
const hotel=portfolio.find(p=>p.id==='HOTELARIA');
const scope=(...codes)=>commercialScope(codes.map(code=>({code})));
const qty={unidades:1,quartos:15,usuarios:3};
test('10.5 | escopo cumulativo, preços e capacidade sem ampliação de licença',()=>{
 assert.deepEqual(hotel.prices,[89.9,179.9,329.9]);
 for(const [i,level] of hotel.levels.entries()){
  const code='HOTELARIA_'+level;
  const [p]=scope(code);
  assert.deepEqual(p.features,hotel.features.slice(0,i+1).flat());
  assert.equal(new Set(p.features).size,p.features.length);
  assert.deepEqual(p.limits,{quartos:[15,40,100][i],usuarios:[3,10,null][i],unidades:[1,1,3][i]});
  assert.equal(offers.find(o=>o.code===code).price,hotel.prices[i]);
  if(i)assert.match(planSummary(hotel,offers.find(o=>o.code===code)),/ainda indisponíveis/);
 }
 for(const feature of ['Tarifas sazonais','Pacotes promocionais','RevPAR','Controle de limpeza','Inspeção de acomodações','Manutenção preventiva recorrente','Planos periódicos por equipamento','Caixa da recepção'])
  assert.equal(recommend(hotel,qty,[feature]),0);
 assert.equal(recommend(hotel,{...qty,quartos:16},[]),1);
 assert.equal(recommend(hotel,{...qty,quartos:41},[]),-1);
 assert.equal(recommend(hotel,{...qty,usuarios:11},[]),-1);
});
test('10.5 | demandas futuras permanecem fora das ofertas e do portal',()=>{
 for(const f of Object.values(hotel.planned).flat()){
  const needs=requestedFeatures(hotel,f);
  assert.ok(needs.includes(f),f);
  assert.equal(recommend(hotel,qty,needs),-1,f);
  assert(!scope('HOTELARIA_INTEGRA')[0].features.includes(f));
 }
});
test('10.5 | produtos opcionais, planos simultâneos e dependências',()=>{
 for(const level of hotel.levels){
  const code='HOTELARIA_'+level;
  assert.deepEqual(scope(code,'IA_AGREGADO_CORE','ECOMMERCE_AGREGADO_CORE','DELIVERY_AGREGADO_CORE').map(p=>p.family),['HOTELARIA']);
  assert.deepEqual(scope(code,'GESTAO_CORE').map(p=>p.family),['HOTELARIA','GESTAO']);
  assert(!eligible(offers.find(o=>o.code==='WEBSITE_INTEGRADO'),scope(code)));
 }
 assert.equal(scope('HOTELARIA_INTEGRA','HOTELARIA_CORE')[0].plan,'INTEGRA');
 assert.deepEqual(scope('HOTELARIA','HOTELARIA_AGREGADO_CORE','HOTELARIA_TESTE'),[]);
 assert.equal(scope('GESTAO_CORE','IA_AGREGADO_CORE').length,2);
 assert.equal(scope('VAREJO_CORE','ECOMMERCE_AGREGADO_CORE').length,2);
 assert.equal(scope('RESTAURANTE_CORE','DELIVERY_AGREGADO_CORE').length,2);
});
test('10.5 | demais segmentos preservam o catálogo',()=>{
 for(const p of portfolio.filter(x=>x.id!=='HOTELARIA')){
  assert.equal(hotelScopeNote(p,0),'');
  assert.equal(p.planned,undefined);
  for(const f of p.features.flat().filter(Boolean))assert.ok(requestedFeatures(p,f).includes(f),f);
 }
});
import {profileTurn} from '../src/lib/chatbot/commercial-profile.js';
test('10.5 | fluxo operacional não adiciona Gestão à proposta',()=>{
 const ask=term=>profileTurn('Tenho uma pousada com 8 quartos, 1 unidade e 2 usuários e preciso de '+term);
 assert.deepEqual(ask('fluxo de caixa operacional').extras,[]);
 assert.deepEqual(ask('fluxo de caixa empresarial').extras,['GESTAO_CORE']);
 assert.equal(recommend(hotel,qty,ask('painel dedicado de fluxo de caixa operacional').needs),-1);
});
