import test from 'node:test';import assert from 'node:assert/strict';
import {calendarCell} from '../src/app/portal/hotel-calendar-model.mjs';
import {historyLabel,mergeHistory} from '../src/app/portal/hotel-history.mjs';
const day='2026-12-18',zone='America/Bahia',room={state:'available',work:{}};
test('reservation occupies nights, not departure',()=>{const b={status:'reserved',arrival:day,departure:'2026-12-19'};assert.equal(calendarCell(room,[b],day,day,zone).state,'reserved');assert.equal(calendarCell(room,[b],b.departure,day,zone).state,'available');});
test('maintenance and cleaning prevent current availability',()=>{assert.equal(calendarCell({...room,work:{blocked:true}},[],day,day,zone).state,'maintenance');assert.equal(calendarCell({...room,work:{inspection:true}},[],day,day,zone).state,'cleaning');});
test('history merges independent sources in chronological order',()=>{assert.equal(mergeHistory([{created_at:'2026-12-08'}],[{created_at:'2026-12-09',action:'create'}])[0].source,'work');assert.equal(historyLabel('create'),'Abertura de atividade');assert.match(historyLabel('custom_action'),/custom_action/);});
