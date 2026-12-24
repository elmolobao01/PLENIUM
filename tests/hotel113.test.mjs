import test from 'node:test';
import assert from 'node:assert/strict';
import {mask,preparation} from '../src/app/portal/hotel-profile.mjs';
import {calendarCell} from '../src/app/portal/hotel-calendar-model.mjs';
import {status,summary,depositInfo} from '../src/app/portal/hotel-sales.mjs';

test('Máscaras brasileiras e dados legados',()=>{
 for(const [k,value,expected] of [['phone','71999990000','(71) 99999-0000'],['whatsapp','5571999990000','+55 (71) 99999-0000'],['cep','40000000','40000-000'],['document','01234567890','012.345.678-90'],['document','12345678000100','12.345.678/0001-00']]){
  assert.equal(mask(k,value),expected);assert.equal(mask(k,expected),expected);
 }
});
test('Intervalo entre saída e entrada, inclusive virada do dia',()=>{
 for(const [checkout,checkin,n] of [['12:00','14:00',120],['12:00','13:59',119],['12:00','14:01',121],['23:00:00','01:00:00',120]])assert.equal(preparation({checkin,checkout}),n);
});
test('Pré-reserva expira na Central e painel sem alterar o convertido',()=>{
 const row={state:'approved',pendingUntil:'2027-01-01T12:00:00Z',expires:'2027-01-02T12:00:00Z',value:170};
 const now=Date.parse(row.pendingUntil);
 assert.equal(status(row,now-1),'approved');assert.equal(summary([row],now).counts.expired,1);
 assert.equal(status({...row,state:'converted'},now),'converted');
});
test('Bloqueio válido na noite da entrada e liberação no vencimento',()=>{
 const arrival='2099-01-01',departure='2099-01-02',room={holds:[{arrival,departure,until_at:'2098-12-31'}]};
 const cell=d=>calendarCell(room,[],d,'2026-01-01','America/Bahia').state;
 assert.equal(cell(arrival),'pending');assert.equal(cell(departure),'available');
 room.holds[0].until_at='2000-01-01';assert.equal(cell(arrival),'available');
});
test('Percentual, centavos, sinal fixo e sem sinal',()=>{
 for(const pct of [20,30,50,100])assert.equal(depositInfo({deposit:'percent',depositAmount:pct},140).amount,140*pct/100);
 assert.equal(depositInfo({deposit:'percent',depositAmount:50},10.01).amount,5.01);
 assert.equal(depositInfo({deposit:'fixed',depositAmount:5},90).balance,85);
 assert.equal(depositInfo({deposit:'none'},140),null);
});
