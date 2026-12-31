import test from 'node:test'
import assert from 'node:assert/strict'
import {documentKey} from '../src/lib/hotel-document.mjs'
import {readFileSync} from 'node:fs'
test('CPF com pontuação e zeros iniciais',()=>{
 assert.equal(documentKey({cpf:'529.982.247-25'}),'CPF:52998224725')
 assert.equal(documentKey({cpf:'012.345.678-90'}),'CPF:01234567890')
})
test('CPF adulterado, ausente ou repetido',()=>{
 for(const cpf of ['','11111111111','52998224726','abc52998224725','0123456789'])assert.equal(documentKey({cpf}),null)
})
test('tipo e emissor separam documentos estrangeiros',()=>{
 const d={passport:'AB-12 345',issuer:'pt'}
 assert.equal(documentKey(d),'passport:PT:AB12345')
 assert.notEqual(documentKey(d),documentKey({...d,issuer:'ES'}))
 assert.notEqual(documentKey(d),documentKey({...d,doc_kind:'foreign'}))
 assert.equal(documentKey({...d,issuer:''}),null)
})
test('alertas de cadastro presentes nos dois mapas, reserva e pré-check-in',()=>{
 for(const f of ['hotel-map-board','hotel-map','hotel-calendar','hotel-online','hotelaria','hotel-precheckin'])assert.match(readFileSync('src/app/portal/'+f+'.jsx','utf8'),/<mark[ >]/)
})
test('canal público sem acesso à tabela ou pesquisa por CPF',()=>{
 const s=readFileSync('src/app/api/reservas/[slug]/route.js','utf8')
 assert.doesNotMatch(s,/nexus_hotel_guests|p21_save|registration_state|identity_root/)
 assert.match(s,/documentKey/)
})
test('pré-reserva pública aceita e-mail opcional e oculta os dados internos',async t=>{
 const {POST}=await import('../src/app/api/reservas/[slug]/route.js')
 const prev={...process.env}
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://db.invalid'
 process.env.SUPABASE_SERVICE_ROLE_KEY='local-only'
 t.after(()=>{for(const key of ['NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'])if(prev[key]===undefined)delete process.env[key];else process.env[key]=prev[key]})
 let calls=0
 t.mock.method(globalThis,'fetch',async(_,init)=>{
  calls++
  const body=JSON.parse(init.body)
  assert.equal(body.p_data.person.email,'')
  return Response.json({state:'pending',person:{name:'SEGREDO'},guestId:'SEGREDO',terms:{},quote:{},registration_state:'pre'})
 })
 const run=person=>POST(new Request('https://local.invalid/api/reservas/teste',{method:'POST',headers:{host:'local.invalid',origin:'https://local.invalid','content-type':'application/json'},body:JSON.stringify({op:'submit',person:{name:'Teste Local',phone:'71999999999',...person},accepted:true,token:crypto.randomUUID()})}),{params:{slug:'teste'}})
 for(const x of [{cpf:'52998224725'},{passport:'AA23456',issuer:'PT'}]){
  const r=await run(x)
  assert.equal(r.status,200)
  assert.doesNotMatch(await r.text(),/SEGREDO|registration_state/)
 }
 assert.equal((await run({cpf:'12345678900'})).status,400)
 assert.equal(calls,2)
})
