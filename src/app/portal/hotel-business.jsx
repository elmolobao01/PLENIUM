"use client";
import {mask} from './hotel-profile.mjs';
import {useEffect,useState,useRef} from 'react';
import './hotel-profile.css';
const groups=[
 ['Identificação comercial',[['name','Nome fantasia'],['phone','Telefone','tel'],['whatsapp','WhatsApp','tel'],['email','E-mail','email'],['website','Website','url']]],
 ['Endereço',[['cep','CEP'],['street','Logradouro'],['house','Número'],['extra','Complemento'],['district','Bairro'],['city','Município'],['uf','UF']]]
];
async function request(unit,body){
 const res=await fetch('/api/portal/hotelaria?kind=business&unit='+encodeURIComponent(unit||''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
 const result=await res.json();if(!res.ok)throw Error(result.message);return result;
}
export default function Business({unit,onUnitChange,unitsMode,product,onBusiness}){
 const [data,D]=useState(null),[busy,B]=useState(false),[message,M]=useState(''),[form,F]=useState({}),[inherit,I]=useState(false),[image,L]=useState('');
 const search=useRef(null);
 useEffect(()=>()=>search.current?.abort(),[unit,unitsMode,inherit]);
 async function change(key,value){
  search.current?.abort();
  const next={...form,[key]:mask(key,value)};
  F(next);M('');
  if(key!=='cep'||next.cep.length!==9)return;
  const controller=new AbortController();search.current=controller;
  M('Consultando CEP…');
  const timeout=setTimeout(()=>controller.abort('timeout'),7000);
  try{
   const res=await fetch('https://viacep.com.br/ws/'+next.cep.replace('-','')+'/json/',{signal:controller.signal});
   if(!res.ok)throw Error();
   const addr=await res.json();
   if(controller.signal.aborted)return;
   if(addr.erro)return M('CEP não localizado. Confira ou preencha o endereço manualmente.');
   const changes=Object.entries({street:addr.logradouro,district:addr.bairro,city:addr.localidade,uf:addr.uf}).filter(([k,v])=>v&&v!==next[k]);
   if(changes.some(([k])=>next[k])&&!window.confirm('Substituir os campos preenchidos pelo endereço do CEP consultado?'))return M('Endereço anterior mantido.');
   F({...next,...Object.fromEntries(changes)});M('Confira o endereço e informe o número ou S/N.');
  }catch{if(!controller.signal.aborted||controller.signal.reason==='timeout')M('Consulta indisponível. Preencha o endereço manualmente.')}
  finally{clearTimeout(timeout)}
 }
 const target=unitsMode?unit:'';
 function load(d){D(d);F(unitsMode?d.own:d.business);I(unitsMode&&d.inherit);L('')}
 useEffect(()=>{
  let live=true;D(null);M('');
  request(target,{op:'read'}).then(d=>{if(live){load(d);if(unitsMode&&!target&&d.units.length===1)onUnitChange(d.units[0].id)}}).catch(e=>live&&M(e.message));
  return()=>{live=false}
 },[target,unitsMode]);
 async function run(fn){B(true);M('');try{await fn()}catch(e){M(e.message)}finally{B(false)}}
 async function upload(file){
  if(!file)return;
  L('');
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>1048576)throw Error('Escolha PNG, JPEG ou WebP de até 1 MB.');
  const url=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Falha na leitura.'));reader.readAsDataURL(file)});
  const img=new Image();img.src=url;await img.decode();L(url);
 }
 function save(e){
  e.preventDefault();search.current?.abort();
  run(async()=>{
   const fields=Object.fromEntries(Object.entries(form).filter(([k,v])=>k!=='logo'&&(!unitsMode||v.trim())));
   const d=await request(target,{op:'save',version:data.version,inherit,fields:inherit?{}:fields,image:inherit?'':image});
   load(d);onBusiness(d.business);M('Dados salvos com sucesso.');
  });
 }
 const values=inherit?data?.business:form;
 const logo=(!inherit&&image)||values?.logo||data?.business?.logo;
 return <section className="client-panel hotel-profile">
 {message&&<p role="status">{message}</p>}
 {data&&<>
 {unitsMode?<><label>Unidade<select disabled={busy} value={target} onChange={e=>onUnitChange(e.target.value)}><option value="">Selecione</option>{data.units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
 <p>Limite contratado · {data.limit} unidade(s)</p></>:<fieldset><legend>Cadastro contratual · somente leitura</legend>
 <div className="profile-grid">{[['Razão social',data.legal],['CPF/CNPJ',mask('document',data.document)],['Segmento cadastral',data.organizationSegment||data.segment],['Segmento do cliente',data.segment],['Produtos contratados',data.products.map(p=>p.replaceAll('_',' ')).join(' · ')],['Produto em uso',product]].map(([k,v])=><div key={k}><strong>{k}</strong><br/>{v||'Não informado'}</div>)}</div>
 <small>Para corrigir dados contratuais, solicite a atualização ao administrador do PLENIUM.</small></fieldset>}
 {(!unitsMode||target)&&<form onSubmit={save}>
 {unitsMode&&<label><span><input type="checkbox" checked={inherit} disabled={busy} onChange={e=>I(e.target.checked)}/> Usar dados da organização</span>
 <small>{inherit?'Ao salvar, os dados próprios serão substituídos pela referência à organização.':'Preencha apenas os campos diferentes. Os demais acompanham a organização.'}</small></label>}
 {groups.map(([title,fields])=><fieldset key={title} disabled={busy||inherit}><legend>{title}</legend>
 <div className="profile-grid">{fields.map(([key,label,type])=><label key={key}>{label}
 <input type={type||'text'} required={key==='name'&&!unitsMode} maxLength={key==='uf'?2:180} value={mask(key,values?.[key]||'')} placeholder={(unitsMode&&data.business[key])||(type==='url'?'https://':'')} onChange={e=>change(key,e.target.value)}/></label>)}</div></fieldset>)}
 <fieldset disabled={busy||inherit}><legend>Identidade visual</legend>
 {logo&&<img src={logo} alt="Prévia da logomarca" width="120" height="84" style={{objectFit:'contain'}}/>}
 <label>{logo?'Substituir logomarca':'Enviar logomarca'}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>{const f=e.target.files[0];e.target.value='';run(()=>upload(f))}}/></label>
 <small>PNG, JPEG ou WebP estático · até 1 MB e 12 megapixels</small></fieldset>
 <button className="primary-button" disabled={busy}>{busy?'Processando…':'Salvar dados'}</button>
 </form>}</>}</section>
}
