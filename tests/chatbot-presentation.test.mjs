import test from 'node:test';
import assert from 'node:assert/strict';
import {home} from '../src/lib/chatbot/institutional-catalog.js';
import {buildWhatsAppAutomaticPayload} from '../src/lib/chatbot/whatsapp-format.mjs';
import {displayPhone,whatsappSegments,whatsappPreview} from '../src/app/components/whatsapp-presentation.mjs';

test('mensagem inicial mantém cada parágrafo e as opções no payload interativo',()=>{
 const expected=[
  'Olá! Seja bem-vindo à *PLENIUM*.',
  'Somos um ecossistema de soluções inteligentes para a gestão do seu negócio.',
  'Conheça nossos produtos ou informe seu segmento de atuação e conte o que precisa.',
  'Vamos apresentar as soluções mais adequadas, com possibilidade de personalização.',
  '*Como podemos ajudar você hoje?*',
 ].join('\n\n');
 const greeting=home();
 const payload=buildWhatsAppAutomaticPayload(greeting.reply,greeting.options,true);
 assert.equal(payload.type,'interactive');
 assert.equal(payload.interactive.body.text,expected);
 assert.equal(payload.interactive.action.button,'Selecionar opção');
 assert.deepEqual(payload.interactive.action.sections[0].rows.map(row=>row.id),[
  'pl:segments','pl:ideal','pl:GESTAO','pl:WEBSITE','pl:CHATBOT','pl:IA','pl:ecosystem','pl:offers','pl:support','pl:human',
 ]);
});

test('telefone completo preserva todos os dígitos locais e os números internacionais',()=>{
 assert.equal(displayPhone('5571999999999'),'(71) 99999-9999');
 assert.equal(displayPhone('+557133333333'),'(71) 3333-3333');
 assert.equal(displayPhone("557199994123"),"(71) 9999-4123");
 assert.equal(displayPhone("5571888888888"),"5571888888888");
 for(const value of ['+351912345678','14155552671','5571999','71999999999','55719999999999']){
  assert.equal(displayPhone(value),value);
 }
});

test('prévia limpa marcação reconhecida e histórico diferencia formatação de URLs e texto literal',()=>{
 const source='Olá, *PLENIUM*!\n\n_Atendimento_ ~encerrado~.\nCódigo `a_b` e ```x*y```.\nAcesse https://example.com/a*b*c?q=x_y_z, ou leia A_B e 2*3.';
 assert.deepEqual(whatsappSegments(source).filter(part=>part.kind!=='text'),[
  {kind:'strong',text:'PLENIUM'},{kind:'em',text:'Atendimento'},{kind:'s',text:'encerrado'},
  {kind:'code',text:'a_b'},{kind:'code',text:'x*y'},
 ]);
 assert.equal(whatsappPreview(source),'Olá, PLENIUM!\n\nAtendimento encerrado.\nCódigo a_b e x*y.\nAcesse https://example.com/a*b*c?q=x_y_z, ou leia A_B e 2*3.');
 assert.equal(whatsappPreview('*incompleto\n_do produto'),'*incompleto\n_do produto');
});
