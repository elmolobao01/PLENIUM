import test from 'node:test';
import assert from 'node:assert/strict';
import {attachOnline,attachOrigins,validContact} from '../src/lib/hotel-cycle.mjs';
const hold={arrival:'2030-01-02',departure:'2030-01-04',until_at:'2030-01-01T15:00Z'};
const request={...hold,expires:'2030-01-01T12:00-03:00',state:'pending',manual:'true',room:'a',registration_state:'pre',guest:'Teste'};
function label(requests,now=0){
 const rooms=[{id:'a',holds:[{...hold}]}];
 attachOnline(rooms,requests,now);
 assert.equal(rooms[0].holds.length,1);
 return rooms[0].holds[0].online;
}
test('Retenção online por horário equivalente e pré-cadastro',()=>{
 assert.equal(label([request]).pre,true);
 assert.equal(label([request]).guest,'Teste');
 assert.equal(label([{...request,state:'holding'}]).guest,undefined);
});
test('Não identifica retenção ambígua, expirada, de outro quarto ou cancelada',()=>{
 assert.equal(label([request,request]),undefined);
 assert.equal(label([request],Date.parse(hold.until_at)),undefined);
 for(const data of [{room:'b'},{state:'cancelled'},{manual:false},{arrival:'2030-01-01'}])assert.equal(label([{...request,...data}]),undefined);
});
test('Origem por vínculo da reserva',()=>{
 const stays=[1,2,3].map(id=>({id}));
 attachOrigins(stays,[{reservation:2}],[{reservation:3}]);
 assert.deepEqual(stays.map(s=>s.originLabel),['Interna','Online','Comercial']);
});
test('Contato sem email exige nome e telefone',()=>{
 assert.ok(validContact('Teste','(71) 99999-9999'));
 for(const args of [[' ','71999999999'],['Teste',''],['Teste','123']])assert.equal(validContact(...args),false);
});
