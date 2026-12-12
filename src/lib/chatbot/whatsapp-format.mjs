// Only format outgoing automatic copy, leaving manual text and interactive rows intact.
const listItem=/^\s*(?:[•✓✔▪‣→–-]\s+|\d{1,2}[.)]\s+)/u;
const valueLine=/^\*?(?:investimento|total|mensalidade|valor(?:es)?|preço|economia|acréscimo|redução|orçamento)\b.*R\$/iu;
const signature=/^\*?_?Seja Plenium[.!]/i;
const heading=/^\*[^*\n]+\*(?:\s+[—–-]\s+[^*\n]+)?$/u;
const section=/^[^*\n]{2,65}:$/u;
const webAddress=/^(?:https?:\/\/|www\.)\S+$/iu;

export function formatWhatsAppAutomatic(value){
 if(typeof value!=='string')return '';
 const output=[];
 let previous=null;
 let separator=false;
 const blocks=value.replace(/\r\n?/g,'\n')
  .replace(/^(\*\*[^*\n]+\*\*)(?=\S)/u,'$1\n\n')
  .replace(/(\*\*(?:Principais recursos|Investimento mensal|Valor mensal|Total mensal):[^*\n]*\*\*)/giu,'\n\n$1\n\n')
  .replace(/([^\n])(?=\*Seja Plenium[.!][^*\n]*\*(?:\n|$))/giu,'$1\n\n');
 for(const raw of blocks.split('\n')){
  if(!raw.trim()){separator=true;continue;}
  // Convert standalone Markdown headings to the WhatsApp emphasis syntax.
  const line=raw.replace(/^\s*\*\*([^*\n]+)\*\*\s*$/u,'*$1*');
  const text=line.trim();
  const item=listItem.test(text);
  const title=heading.test(text)||section.test(text);
  const isolated=title||valueLine.test(text)||signature.test(text)||(/\?$/.test(text)&&!webAddress.test(text)&&!item);
  if(previous&&!(previous.item&&item)&&(separator||previous.item||item||isolated||previous.isolated))output.push('');
  output.push(line);
  previous={item,isolated};
  separator=false;
 }
 return output.join('\n');
}

export function buildWhatsAppAutomaticPayload(reply,options,institutional){
 const formatted=formatWhatsAppAutomatic(reply);
 const text=formatted.length<=4096?formatted:reply;
 const menuBody=text.length<=1024?text:reply;
 const canShowMenu=institutional&&Array.isArray(options)&&options.length>0&&options.length<=10&&menuBody.length<=1024
  &&options.every(row=>typeof row.id==='string'&&row.id.startsWith('pl:')&&row.id.length<=200&&typeof row.title==='string'&&row.title.length<=24);
 if(canShowMenu)return {type:'interactive',interactive:{type:'list',body:{text:menuBody},
  action:{button:'Selecionar opção',sections:[{title:'PLENIUM',rows:options}]}}};
 const navigation=Array.isArray(options)&&options.length?'\n\nDigite “menu principal” ou “atendimento humano” para continuar.':'';
 return {type:'text',text:{body:text.length+navigation.length<=4096?text+navigation:text,preview_url:false}};
}
