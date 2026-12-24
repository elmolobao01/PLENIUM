import assert from 'node:assert/strict';
import test from 'node:test';
import {binding,policyText,estimatedExpiry,conflict} from '../src/app/portal/hotel-stay-policy.mjs';
import {lines} from '../src/app/portal/hotel-sales.mjs';
const p={checkin:'09:00',checkout:'11:00',cleaning_minutes:180,entry_policy:{label:'Evento',source:'period',early:true,exceptions:true,early_minutes:60},exit_policy:{label:'Convencional',source:'plan'}};
test('Política herdada, padrão explícita e vínculo específico',()=>{
 assert.equal(binding({}),'');assert.equal(binding({policy_default:true}),'default');assert.equal(binding({policy_id:'A'}),'A');
});
test('Entrada e saída de tarifas distintas, autorização e limite',()=>{
 const text=policyText(p);for(const label of ['09:00','11:00','Evento','Convencional','60 min','Preparo 180 min','Prorrogação não permitida'])assert.ok(text.includes(label));
});
test('Validade respeita a entrada mais cedo e o prazo configurado',()=>{
 const cfg={scale:'hours',duration:'2'};
 assert.equal(estimatedExpiry(10,cfg,[900,300]),300);assert.equal(estimatedExpiry(10,cfg,[null]),null);
 assert.equal(estimatedExpiry(10,cfg,[9e8]),7200010);assert.equal(estimatedExpiry(10,{...cfg,scale:'days'},[9e8]),172800010);
});
test('Intervalo operacional de 180 minutos e dados ausentes',()=>{
 const a={planned_checkout_at:'2099-03-08T11:00:00-03:00',lodging_policy:p};
 assert.equal(conflict(a,{planned_checkin_at:'2099-03-08T14:00:00-03:00'}),false);
 assert.equal(conflict(a,{planned_checkin_at:'2099-03-08T12:00:00-03:00'}),true);
 assert.equal(conflict(a,{}),false);
});
test('Documento separa alternativas e não mostra horário genérico',()=>{
 const rows=lines({state:'draft',snapshot:{name:'Ana',arrival:'2099-01-01',departure:'2099-01-02',checkin:'03:00',options:[p,{...p,checkin:'14:00'}].map(lodging_policy=>({room:{name:'Duplo'},amount:199,quote:{lodging_policy}}))}});
 assert.equal(rows.filter(r=>r[0]==='Condições da hospedagem').length,2);
 assert.ok(!JSON.stringify(rows).includes('03:00'));
});
