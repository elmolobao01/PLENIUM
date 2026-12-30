import test from 'node:test';
import assert from 'node:assert/strict';
import {mediaReply,cleanMediaMessages} from '../src/lib/chatbot/media-messages.mjs';
test('default and custom media messages',()=>{assert.match(mediaReply('audio'),/texto/);assert.equal(mediaReply('audio',{audio:'  Envie texto  '}),'Envie texto');assert.equal(mediaReply('text'),null);assert.match(mediaReply('image',{image:''}),/imagem/)});
test('validate settings and discard unknown keys',()=>{assert.deepEqual(cleanMediaMessages({audio:'  Teste ',image:' ',other:'x'}),{audio:'Teste'});assert.throws(()=>cleanMediaMessages({audio:3}));assert.throws(()=>cleanMediaMessages({audio:'a'.repeat(1501)}));});
