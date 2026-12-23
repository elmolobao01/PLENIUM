import test from 'node:test';
import assert from 'node:assert/strict';
import {summary,lines,revise,status} from '../src/app/portal/hotel-sales.mjs';
import {portfolio,requestedFeatures,recommend} from '../src/lib/commercial/portfolio.js';
import {copyOperation} from '../src/app/api/portal/hotelaria/copy.mjs';
const now=Date.parse('2031-01-01'),future='2031-01-02',past='2030-12-12';
const option={input:{room:'r',service_items:[{service_id:'c',quantity:1}]},variantId:'m',room:{name:'UH 02'},amount:125,quote:{nights:[{date:future,amount:100,services:[{name:'Café'}]}],service_lines:[{name:'Passeio',total:25,quantity:1}]}};
const draft={number:'1',rev:1,state:'waiting',expires:'2099-01-01',snapshot:{name:'Maria',options:[option,{...option,amount:180}],payment:'PIX',cancel:'Até 24 h',adults:2,children:0}};
test('Alternativas e condições constam do orçamento sem promessa de reserva',()=>{
 const txt=lines(draft).flat().join(' ');
 for(const term of ['Café','Passeio','Alternativa 2','125,00','180,00','PIX','Até 24 h','não confirma reserva'])assert.ok(txt.includes(term));
});
test('Revisão devolve insumos sem impor o preço da versão anterior',()=>{
 const f=revise(draft.snapshot);assert.equal(f.options.length,2);assert.equal(f.options[0].daily_variant,'m');assert.equal(f.options[0].amount,undefined);
});
test('Indicadores separam estimativas, conversões e vencimento',()=>{
 const rows=[{state:'approved',expires:future,value:125},{state:'waiting',expires:past,value:90},{state:'converted',value:170},{state:'cancelled',value:200}];
 const x=summary(rows,now);assert.equal(x.soon,1);assert.equal(x.rate,25);assert.equal(x.booked,170);assert.equal(x.potential,125);assert.equal(x.counts.expired,1);
 assert.equal(status(rows[2],now),'converted');assert.equal(summary([],now).rate,0);
});
test('Voucher exibe a posição líquida do financeiro, sem validar cancelamento',()=>{
 const v={status:'reserved',name:'Ana',number:'A',room:{},amount:125,paid:40,balance:85,total:125,payments:[{date:future,amount:10,kind:'reverse'}]};
 const txt=lines(v).flat().join(' ');assert.match(txt,/Estorno/);assert.match(txt,/85,00/);assert.match(txt,/40,00/);
 assert.throws(()=>lines({...v,status:'cancelled'}));
});
test('Matriz de preços não é exposta pelo fluxo de cópia individual nem pelo avançado',async()=>{
 for(const tier of ['CORE','ECO','INTEGRA'])await assert.rejects(copyOperation({area:'rates',kind:'price',action:'options'},tier,40,()=>assert.fail('RPC indevida')),/inválida|Licença/);
});
test('Catálogo distingue o Comercial ECO de funcionalidades futuras',()=>{
 const h=portfolio.find(p=>p.id==='HOTELARIA'),qty={quartos:5,usuarios:2,unidades:1};
 assert.deepEqual(h.prices,[89.9,179.9,329.9]);
 for(const text of ['Orçamento de hospedagem','voucher de hospedagem','Conversão de orçamento em reserva'])assert.equal(recommend(h,qty,requestedFeatures(h,text)),1);
 assert.equal(recommend(h,qty,requestedFeatures(h,'duplicar diárias')),-1);
 assert.equal(recommend(h,qty,requestedFeatures(h,'Reservas de grupos')),-1);
});
