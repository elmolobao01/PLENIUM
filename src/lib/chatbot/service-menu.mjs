const topics={
 HOTELARIA:['Hospedagem','Consultar disponibilidade','Consultar uma reserva'],
 RESERVAS:['Reservas','Solicitar reserva','Alterar uma reserva'],
 RESTAURANTE:['Pedidos','Consultar cardápio','Acompanhar pedido'],
 SAUDE:['Consultas','Agendar consulta','Remarcar consulta'],
 EDUCACAO:['Secretaria','Informações sobre matrícula','Solicitar documentos'],
 JURIDICO:['Atendimento jurídico','Agendar atendimento','Falar sobre um processo'],
 IMOBILIARIO:['Imóveis','Consultar imóveis','Agendar visita'],
 VAREJO:['Compras','Consultar produtos','Acompanhar pedido'],
 PET:['Serviços para pets','Agendar serviço','Consultar horários'],
 PROFISSAO:['Serviços','Solicitar orçamento','Agendar atendimento'],
 ECOMMERCE:['Pedidos','Acompanhar entrega','Trocas e devoluções'],
 FINANCEIRO:['Financeiro','Consultar cobrança','Solicitar segunda via']
};
export function recommendedMenu(segment){
 const [label,a,b]=Object.hasOwn(topics,segment)?topics[segment]:['Serviços','Conhecer os serviços','Solicitar informações'];
 const human=label=>({label,type:'human',enabled:true});
 return [{label,type:'group',enabled:true,children:[human(a),human(b)]},
 {label:'Como funciona o atendimento?',enabled:true,type:'text',value:'Escolha o assunto pelo número indicado. Para retornar às opções iniciais, digite menu.'},human('Falar com a equipe')];
}
export function menuError(items,sub=false){
 if(!Array.isArray(items)||items.length>9)return 'Use até 9 opções em cada menu.';
 const names=new Set();
 for(const item of items){
  if(typeof item?.enabled!=='boolean'||typeof item.label!=='string'||!item.label.trim()||item.label.length>60||/[\r\n]/.test(item.label))return 'Informe um título de até 60 caracteres.';
  const key=item.label.trim().toLowerCase();
  if(names.has(key))return 'Há títulos repetidos no mesmo menu.';
  names.add(key);
  if(item.type==='group'&&!sub){
   const error=menuError(item.children,true);
   if(error)return error;
   if(item.enabled&&!item.children.some(c=>c.enabled))return 'Ative pelo menos uma opção em “'+item.label+'” ou desative o submenu.';
  }else if(item.type==='text'||item.type==='link'){
   if(typeof item.value!=='string'||!item.value.trim()||item.value.length>1500)return 'Preencha a resposta ou o link (até 1.500 caracteres).';
   if(item.type==='link'){
    try{
     const u=new URL(item.value);
     if(!/^https:\/\//i.test(item.value)||u.username||u.password||/\s/.test(item.value))throw Error();
    }catch{return 'Informe um link HTTPS válido, sem espaços ou credenciais.'}
   }
  }else if(item.type!=='human')return 'Tipo de opção inválido.';
 }
 return '';
}
export function cleanMenu(items){
 if(menuError(items))return null;
 return items.map(({label,type,enabled,children,value})=>({label:label.trim(),type,enabled,...(type==='group'?{children:cleanMenu(children)}:type==='human'?{}:{value:value.trim()})}));
}
function titleKey(text){
 return text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[.,!?;:]+/g,' ').replace(/\s+/g,' ').trim();
}
function menuCode(list,input){
 const raw=titleKey(input);
 const request=raw.replace(/^(oi|ola|bom dia|boa tarde|boa noite) /,'')
  .replace(/^por favor /,'').replace(/ por favor$/,'')
  .replace(/^(eu )?(quero|gostaria de|preciso de|preciso|poderia|desejo) /,'');
 const options=[];
 list.forEach((parent,i)=>{
  options.push([titleKey(parent.label),String(i+1)]);
  parent.children?.filter(c=>c.enabled).forEach((child,j)=>{
   options.push([titleKey(child.label),(i+1)+'.'+(j+1)]);
  });
 });
 for(const phrase of [raw,request,request==='disponibilidade'?'consultar disponibilidade':'']){
  if(!phrase||!/[a-z]/.test(phrase))continue;
  const matches=options.filter(([label])=>label===phrase);
  if(matches.length)return matches.length===1?matches[0][1]:null;
 }
 return null;
}

export function menuReply(config,input){
 if(!config?.active||!config.service_menu)return null;
 const list=cleanMenu(config.service_menu)?.filter(x=>x.enabled);
 if(!list?.length)return null;
 const key=String(input).trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const show=(items,prefix='')=>items.map((x,i)=>prefix+(i+1)+' · '+x.label).join('\n');
 const home='Digite o número da opção.\n'+show(list);
 if(/^(oi|ola|bom dia|boa tarde|boa noite|menu|inicio|0)[!.? ]*$/.test(key))
  return {type:'welcome',reply:(config.welcome_message||'Olá! Como posso ajudar?')+'\n\n'+home};
 const choice=/^[1-9](?:\.[1-9])?$/.test(key)?key:menuCode(list,key);
 const code=/^([1-9])(?:\.([1-9]))?$/.exec(choice);
 if(!code)return null;
 const parent=list[Number(code[1])-1];
 const item=code[2]?parent?.children?.filter(c=>c.enabled)[Number(code[2])-1]:parent;
 if(!item)return {type:'menu',reply:'Opção indisponível. '+home};
 const back='\n\n0 · Menu principal';
 if(item.type==='group')return {type:'menu',reply:item.label+'\n'+show(item.children.filter(x=>x.enabled),choice+'.')+back};
 if(item.type==='human')return {type:'human_requested',subject:parent===item?item.label:parent.label+' · '+item.label,reply:'Vou encaminhar sua solicitação à equipe de atendimento.'};
 return {type:'menu',reply:item.value+back};
}
