import test from 'node:test';
import assert from 'node:assert/strict';
import {indicators} from '../src/app/portal/hotel-indicators-model.mjs';
import {calendarCell} from '../src/app/portal/hotel-calendar-model.mjs';
const day='2026-12-21',to='2026-12-22',zone='America/Bahia';
const snapshot={day,complete:true,rooms:3,room_ids:[1,2,3],blocked_ids:[3],occupied:1,maintenance:1,unavailable:1,missing:0,conflicts:0};
const calc=(s,extra={})=>indicators({rooms:[{id:1},{id:2},{id:3}],reservations:[{room_id:1,status:'checkout',arrival:day,departure:to,tariff_nights:[{date:day,amount:100}]}],orders:[],inventory:[{...snapshot,...s}],from:day,to:day,...extra});
test('Cobertura parcial não permite calcular indicadores com receita de dias descobertos',()=>{
 for(const m of [calc({complete:false}),calc({missing:1}),calc({conflicts:1}),calc({},{to})]){
 assert.equal(m.revpar,null);assert.equal(m.trevpar,null);assert.equal(m.occupancy,null)}
});
test('Ocupação e receita usam os mesmos quartos e noites',()=>{
 const m=calc({});assert.deepEqual([m.occupancy,m.free,m.blocked,m.commercial,m.revpar],[.5,1,1,.5,50]);
 assert.equal(calc({blocked_ids:[1]}).revpar,null);
 assert.equal(calc({room_ids:[2,3,4]}).commercial,null);
 assert.equal(calc({occupied:0},{reservations:[]}).revpar,0);
 assert(!('room_ids' in m.inventory[0]));
});
test('Bloqueio vencido aberto, agendamento e reserva existente',()=>{
 const room={state:'available',work:{blocks:[{from:'2026-12-16T09:00Z',until:'2026-12-18T12:00Z'}]}};
 assert.equal(calendarCell(room,[],to,day,zone).state,'maintenance');
 const cell=calendarCell(room,[{status:'reserved',arrival:day,departure:to}],day,day,zone);
 assert(cell.blocked);assert.equal(cell.state,'reserved');
 room.work.blocks=[{from:'2026-12-22T09:00Z',until:'2026-12-23T12:00Z'}];
 assert.equal(calendarCell(room,[],day,day,zone).state,'available');
 assert.equal(calendarCell(room,[],to,day,zone).state,'maintenance');
});
