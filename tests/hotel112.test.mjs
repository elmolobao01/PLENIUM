import test from 'node:test';
import assert from 'node:assert/strict';
import {lines,depositInfo} from '../src/app/portal/hotel-sales.mjs';
import {businessInput} from '../src/app/api/portal/hotelaria/business.mjs';
import sharp from 'sharp';
import {commercialScope} from '../src/lib/operational/scope.mjs';
const save={op:'save',fields:{name:'Hotel'},version:'2'};
test('Cadastro recusa alteração de CPF e campos contratuais',async()=>{
 for(const key of ['document_number','segment','legal_name','products','logo'])await assert.rejects(businessInput({...save,fields:{[key]:'123'}}));
});
test('Logos são reprocessadas, substituídas e validadas no servidor',async()=>{
 const make=async color=>businessInput({...save,image:'data:image/png;base64,'+(await sharp({create:{width:400,height:350,channels:3,background:color}}).png().toBuffer()).toString('base64')});
 const a=await make('red'),b=await make('blue');
 assert.notEqual(a.fields.logo,b.fields.logo);assert.match(a.fields.logo,/^data:image\/jpeg/);
 for(const image of ['data:image/png;base64,AAAA','data:image/svg+xml;base64,AAAA','data:image/png;base64,'+Buffer.alloc(1048577).toString('base64')])await assert.rejects(businessInput({...save,image}));
});
test('Produtos independentes do segmento cadastral',()=>{
 const plan=commercialScope([{code:'EDUCACAO_CORE'},{code:'HOTELARIA_ECO'}]);
 assert.equal(plan.find(p=>p.family==='HOTELARIA').plan,'ECO');
 assert.equal(commercialScope([{code:'HOTELARIA_CORE'}])[0].limits.unidades,1);
});
test('Sinal por alternativa calculado em centavos',()=>{
 assert.deepEqual(depositInfo({deposit:'percent',depositAmount:25},100.10),{amount:25.03,balance:75.07,percent:25});
 assert.equal(depositInfo({deposit:'fixed',depositAmount:'50'},200).percent,25);
});
test('Voucher identifica reserva e separa previsão de recebimento',()=>{
 const txt=lines({status:'reserved',number:'10000000-1234-1234-1234-123456789abc',code:'VCH-1',bookingCode:'RES-1',name:'Ana',room:{},amount:200,deposit:'percent',depositAmount:50,paid:30,balance:170}).flat().join(' ');
 for(const term of ['VCH-1','RES-1','100,00','30,00','170,00'])assert.ok(txt.includes(term));
 assert.ok(!txt.includes('123456789abc'));
});
