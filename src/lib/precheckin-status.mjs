const labels=Object.freeze({none:'Não iniciado',pending:'Aguardando',submitted:'Recebido — conferir',reviewed:'Conferido',revoked:'Revogado',invalid:'Inválido',expired:'Expirado'});
export function precheckinLabel(state){return Object.hasOwn(labels,state)?labels[state]:null;}
