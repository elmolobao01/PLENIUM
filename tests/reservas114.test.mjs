import test from 'node:test';
import assert from 'node:assert/strict';
import {priced,currentPlans} from '../src/lib/commercial/consortium.mjs';
import {offers} from '../src/lib/commercial/portfolio.js';
import {commercialScope} from '../src/lib/operational/scope.mjs';
import {pix,pixKey,validLink} from '../src/lib/direct-payment.mjs';
const choose=(...codes)=>codes.map(code=>offers.find(x=>x.code===code));
test('Reservas avulso e consorciado sem conceder Hotelaria',()=>{
 for(const [tier,price] of [['CORE',89.9],['ECO',179.9],['INTEGRA',329.9]]){
 const item=choose('RESERVAS_'+tier);
 assert.equal(priced(item)[0].price,price);
 assert.equal(priced(item,choose('HOTELARIA_CORE'))[0].price,49.9);
 assert.deepEqual(commercialScope(item).map(x=>x.family),['RESERVAS']);
 }
 assert.equal(commercialScope(choose('HOTELARIA_ECO')).some(x=>x.family==='RESERVAS'),false);
 assert.deepEqual(priced(choose('HOTELARIA_ECO','WEBSITE_PRO','RESERVAS_ECO')).map(x=>x.price),[179.9,49.9,49.9]);
 assert.equal(currentPlans([{status:'suspended',client_id:'x',start_date:'2026-01-01'}],'x','2026-12-26').length,0)
});
test('Pix, CRC, restrição de links e valor em centavos',()=>{
 assert.equal(pixKey('cpf','529.982.247-25'),'52998224725');
 assert.equal(pixKey('cnpj','11.222.333/0001-81'),'11222333000181');
 assert.equal(pixKey('cpf','52998224724'),'');
 assert.equal(pixKey('celular','71 99999-9999'),'+5571999999999');
 assert.equal(validLink('https://asaas.com.example.com/1'),false);
 assert.ok(validLink('https://www.asaas.com/i/exemplo'));
 const payload=pix({keyType:'email',keyValue:'teste@example.org',city:'São Paulo',beneficiary:'Pousada Azul'},80,'A114');
 assert.ok(payload.includes('540580.00'));assert.ok(payload.includes('SAO PAULO'));
 let crc=65535;for(const byte of Buffer.from(payload.slice(0,-4)))for(let mask=128;mask;mask>>=1){const xor=!!(crc&32768)!==!!(byte&mask);crc=((crc<<1)^(xor?0x1021:0))&65535}
 assert.equal(crc,parseInt(payload.slice(-4),16));
});
