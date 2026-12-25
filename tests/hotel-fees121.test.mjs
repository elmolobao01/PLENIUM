import test from 'node:test';
import assert from 'node:assert/strict';
import {guestPolicy} from '../src/app/portal/hotel-stay-policy.mjs';
import {lines,revise} from '../src/app/portal/hotel-sales.mjs';
test('Condições do hóspede preservam horários e omitem metadados',()=>{
 const text=guestPolicy({checkin:'09:00',checkout:'11:00',cleaning_minutes:180,entry_policy:{label:'Interno',early:true,early_mode:'percent',early_value:25,early_minutes:60,exceptions:true}});
 assert.match(text,/25% da primeira/);assert.doesNotMatch(text,/Interno|180|Preparo/);
});
test('Inclusão por noite não infere serviços da modalidade',()=>{
 const d={name:'Ana',arrival:'2099-01-01',departure:'2099-01-03',options:[{input:{early_at:'08:00'},variant:'Com café',room:{name:'Duplo'},amount:130,quote:{nights:[{date:'2099-01-01',amount:60},{date:'2099-01-02',amount:70,package_services:[{name:'Jantar'}]}]}}]};
 const rows=lines({state:'draft',snapshot:d}).filter(r=>r[0]==='Incluídos');
 assert.equal(rows.length,1);assert.match(rows[0][1],/Jantar.*02.01.2099/);assert.equal(revise(d).options[0].early_at,'08:00');
});
