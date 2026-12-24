import test from 'node:test';
import assert from 'node:assert/strict';
import {central,group,status,summary,lines,localDate} from '../src/app/portal/hotel-sales.mjs';
const now=Date.parse('2026-12-23T02:00Z');
const old={code:'ORC-2024-000123',created:'2024-05-15',state:'draft',name:'João',phone:'(71) 98765-4321',email:'j@example.com',expires:'2025-01-01',value:145};
test('Rascunho antigo permanece na central e não vence',()=>{
 assert.equal(central([old],now).rows.length,1);
 assert.equal(summary([old],now).soon,0);
 assert.equal(status(old,now),'draft');
});
test('Classificação preserva encerramentos e marca vencidos sem abrir',()=>{
 const items=['waiting','negotiating','approved','converted','cancelled','declined','draft'].map(state=>({...old,state}));
 assert.deepEqual(central(items,now).counts,{Ativos:1,Vencidos:3,Encerrados:3,Todos:7});
 assert.equal(summary(items,now).counts.expired,3);
 assert.equal(group({...old,state:'approved',expires:new Date(now).toISOString()},now),'Vencidos');
});
test('Busca sem datas por código, nome, contato e reserva',()=>{
 for(const query of ['orc-2024','joao','7198765','J@EXAMPLE','res-1'])assert.equal(central([{...old,reservation:'RES-12'}],now,{query}).rows.length,1);
});
test('Data local e número simplificado no documento',()=>{
 assert.equal(localDate(now,'America/Bahia'),'2026-12-22');
 const text=lines({...old,number:'privado',rev:1,snapshot:{...old,options:[]}}).flat().join(' ');
 assert.ok(text.includes(old.code)&&!text.includes('privado')&&!text.includes('01/01/2025'));
});
test('Ordenação de prazos e filtro por situação',()=>{
 const rows=[{...old,expires:null},{...old,state:'waiting',expires:'2027-02-01'},{...old,state:'approved',expires:'2027-01-01'}];
 assert.equal(central(rows,now,{sort:'expires'}).rows[0].state,'approved');
 assert.equal(central(rows,now,{filter:'waiting'}).rows.length,1);
});
