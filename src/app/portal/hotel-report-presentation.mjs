export function durationLabel(value){
 if(value==null||String(value).trim()===''||!Number.isFinite(Number(value))||Number(value)<0)return '—';
 const seconds=Math.round(Number(value)*60),h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;
 return [h&&`${h}h`,m&&`${m}min`,s&&`${s}s`].filter(Boolean).join(' ')||'0s';
}
export function priorityLabel(value){return ({1:'Baixa',2:'Normal',3:'Alta',4:'Urgente'})[value]||'Não informada';}

export const reportGroups=['Central de Relatórios','Hospedagem','Reservas','Financeiro','Caixa','Hóspedes','Acomodações','Limpeza e Governança','Manutenção','Ocorrências'];
