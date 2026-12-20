import test from 'node:test';
import assert from 'node:assert/strict';
import {durationLabel} from '../src/app/portal/hotel-report-presentation.mjs';
import {coverageStart} from '../src/app/portal/hotel-coverage.mjs';
import {elapsed} from '../src/app/portal/hotel-audit.mjs';

test('Duração preserva precisão até a exibição e distingue zero de ausência',()=>{
 assert.deepEqual([617.2,599.8,17.3,1,0,null,' ',undefined,-1].map(durationLabel),
 ['10h 17min 12s','9h 59min 48s','17min 18s','1min','0s','—','—','—','—']);
 assert.equal(durationLabel(elapsed('2025-01-01T01:00:00Z','2025-01-01T01:00:00.501Z')),'1s');
});
const options={stamp:'2025-03-10T18:37:00Z',zone:'America/Bahia',now:Date.parse('2025-03-12T02:59:59Z'),from:'2025-03-01',to:'2025-03-31'};
const day={day:'2025-03-11',complete:true,rooms:2,missing:0,conflicts:0,occupied:1,unavailable:1};
test('Só após o encerramento local, sem refazer a consulta do intervalo',async()=>{
 const o={...options,days:[day]};
 assert.deepEqual(await coverageStart(o),{first:null,potential:day.day});
 assert.equal((await coverageStart({...o,now:o.now+1000})).first,day.day);
 assert.equal((await coverageStart({...o,stamp:null})).potential,null);
});
test('Categoria filtrada não define cobertura da unidade. Lacunas e conflitos não contam',async()=>{
 const r=await coverageStart({...options,category:'A',days:[day],now:Date.parse('2025-03-14T03:00Z'),read:async(a,b)=>{
 assert.equal(a,day.day);assert.equal(b,'2025-03-13');
 return [{...day,missing:1},{...day,day:'2025-03-12',conflicts:1},{...day,day:b}];
 }});
 assert.equal(r.first,'2025-03-13');
});
test('Busca fora da janela e início à meia-noite',async()=>{
 const r=await coverageStart({...options,stamp:'2025-03-10T03:00Z',from:'2025-04-01',to:'2025-04-02',read:async(a,b)=>[{...day,day:a}]});
 assert.equal(r.first,'2025-03-10');
});
