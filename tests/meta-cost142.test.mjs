import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRates} from '../src/lib/chatbot/meta-cost142.mjs';
const base={category:'utility',market:'BR',currency:'BRL',cost:'0.12345678',from:'2027-01-01T00:00:00-03:00',source:'https://developers.facebook.com/test'};
test('142 mantém precisão e normaliza fuso',()=>{const [r]=parseRates([base]);assert.equal(r.cost,base.cost);assert.equal(r.from,'2027-01-01T03:00:00.000Z')});
test('142 rejeita entradas ambíguas',()=>{for(const d of [{cost:0},{cost:'0'},{cost:'0.000000001'},{source:'https://facebook.com.invalid/rates'},{from:'2027-01-01'},{from:'2027-02-30T00:00Z'},{currency:''},{market:''},{tiers:[{start:1,cost:'0.01'}]},{tiers:[{start:2,cost:'0.22'}]}])assert.throws(()=>parseRates([{...base,...d}]))});
test('142 proíbe faixas em service e marketing',()=>{for(const category of ['service','marketing']){assert.equal(parseRates([{...base,category}]).length,1);assert.throws(()=>parseRates([{...base,category,tiers:[{start:1001,cost:'0.01'}]}]))}});
test('142 rejeita duplicata e sobreposição no mesmo lote',()=>{assert.throws(()=>parseRates([base,base]));assert.throws(()=>parseRates([{...base,until:'2027-03-01T00:00Z'},{...base,from:'2027-02-01T00:00Z'}]))});
