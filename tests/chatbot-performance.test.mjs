import test from 'node:test';import assert from 'node:assert/strict';import {duration,summary,csv,labels} from '../src/app/components/chatbot-performance.mjs';
test('tempos e ausência',()=>{assert.equal(duration(127),'00:02:07');assert.equal(duration(3661),'01:01:01');assert.equal(duration(null),'—');});
test('envios aceitos não somam tentativas',()=>{assert.equal(summary({volume:[{action:'send',n:2},{action:'accepted',n:2} ]})['Mensagens enviadas'],2);assert.notEqual(labels.send,labels.accepted);});
test('CSV protege fórmulas e aspas',()=>{assert.equal(csv([['=1','a"b']]),'\ufeff"\'=1";"a""b"');});
