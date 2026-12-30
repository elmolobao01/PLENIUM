export const mediaLabels = Object.freeze({audio:'áudio',image:'imagem',document:'documento',video:'vídeo',sticker:'figurinha'});
export function mediaReply(type, settings={}) {
  if (!Object.hasOwn(mediaLabels,type)) return null;
  return (typeof settings?.[type]==='string' && settings[type].trim()) || `Recebemos sua mensagem de ${mediaLabels[type]}. Para agilizar seu atendimento, envie sua solicitação em texto. Se preferir, digite atendente.`;
}
export function cleanMediaMessages(value) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw Error('Configuração de mídias inválida.');
  const result={};
  for(const key of Object.keys(mediaLabels)) {
    if(!Object.hasOwn(value,key)) continue;
    if(typeof value[key]!=='string'||value[key].length>1500) throw Error('Mensagem de mídia inválida (máximo de 1500 caracteres).');
    if(value[key].trim()) result[key]=value[key].trim();
  }
  return result;
}
