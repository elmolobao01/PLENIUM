-- Amplia apenas a lista de tipos encaminhados ao catálogo existente.
begin;
set local lock_timeout='5s';
do $patch$
declare
 fn regprocedure:='public.nexus_hotel_copy(uuid,uuid,uuid,uuid,jsonb)'::regprocedure;
 src text:=pg_get_functiondef(fn);
 before_text text:=$a$elsif typ in ('equipment','procedure','inspection','material','linen') then$a$;
 after_text text:=$a$elsif typ in ('equipment','procedure','inspection','material','linen','maintenance_category') then$a$;
begin
 if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
 or not has_function_privilege('service_role',fn,'execute') then raise exception 'Revisar permissões da versão 10.5.1.';end if;
 if position(after_text in src)>0 then return;end if;
 if array_length(string_to_array(src,before_text),1)<>2 or position('nexus_hotel_work_catalog_manage' in src)=0
 then raise exception 'Função de duplicação divergente. Nenhuma mudança aplicada.';end if;
 execute replace(src,before_text,after_text);
end $patch$;
notify pgrst,'reload schema';
commit;
