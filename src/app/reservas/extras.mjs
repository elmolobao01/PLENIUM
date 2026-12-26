// O café é definido pela modalidade tarifária na venda online.
export function isBreakfast({name}) {
 const key = String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/[\s-]+/g,' ');
 return /^(cafe (da )?manha|desjejum|breakfast)$/.test(key);
}
export function onlineExtras(services = []) {
 return services.filter(service => !isBreakfast(service));
}
export function cleanConfig(config, catalog) {
 const breakfast = new Set((catalog?.services || []).filter(isBreakfast).map(s => s.id));
 return {...config, services:(config?.services || []).filter(id => !breakfast.has(id))};
}
