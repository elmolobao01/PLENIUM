import {test} from 'node:test';
import assert from 'node:assert/strict';
import {billingContext,resolveDay} from '../src/lib/commercial/billing-day.mjs';
const c={client_id:'a',status:'active',start_date:'2026-01-01',payment_due_day:12};
const days=rows=>billingContext(rows,'a','2026-12-26').days;
test('Vencimento herdado e isolado',()=>{
 const list=days([c,c,{...c,client_id:'b',payment_due_day:8},{...c,status:'suspended',payment_due_day:4},{...c,end_date:'2026-12-25',payment_due_day:3}]);
 assert.deepEqual(list,[12]);assert.equal(resolveDay(list,''),12);assert.throws(()=>resolveDay(list,14));
});
test('O primeiro contrato faturável mantém o vencimento em novos contratos',()=>{
 const earlier={...c,start_date:'2024-01-01',status:'ended',end_date:'2025-01-01',payment_due_day:7};
 const list=days([c,earlier,{...earlier,start_date:'2023-01-01',billing_exempt:true,payment_due_day:1}]);
 assert.deepEqual(list,[7]);assert.equal(resolveDay(list,''),7);assert.throws(()=>resolveDay(list,12));
 assert.equal(resolveDay([],''),null);assert.equal(resolveDay([],28),28);assert.throws(()=>resolveDay([],29));
});
