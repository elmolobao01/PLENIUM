import test from 'node:test';import assert from 'node:assert/strict';import {validateMediaPolicy} from '../src/lib/chatbot/media-admin.mjs';
const valid={org:'12345678-1234-1234-1234-123456789abc',enabled:true,limit:100,rate:0.01};
test('valid policy',()=>assert.deepEqual(validateMediaPolicy(valid),valid));
for(const change of [{org:'bad'},{enabled:'true'},{limit:0},{limit:2001},{limit:1.5},{rate:-1},{rate:Infinity},{rate:'0'}])test('reject '+JSON.stringify(change),()=>assert.equal(validateMediaPolicy({...valid,...change}),null));
