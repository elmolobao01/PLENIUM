import {after} from "next/server";
import {drainHandoffAcks} from "./handoff-ack.mjs";
import {resolveWhatsAppToken} from './human-transport.mjs';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const channelId=/^[0-9]{5,30}$/;
const recipientId=/^[0-9]{5,24}$/;
const mediaTypes={
 'image/jpeg':'image','image/png':'image','application/pdf':'document',
 'audio/mpeg':'audio','audio/aac':'audio','audio/mp4':'audio','audio/ogg':'audio',
};
const respond=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const apiVersion=()=>process.env.META_GRAPH_API_VERSION || 'v26.0';
const headersFor=token=>({Authorization:'Bearer '+token});
const fail=(message,status)=>respond({message},status);

async function rpc(ctx,name,body){
 const res=await fetch(`${ctx.base}/rest/v1/rpc/${name}`,{
  method:'POST',headers:{...ctx.headers,'Content-Type':'application/json'},body:JSON.stringify(body),
  cache:'no-store',signal:AbortSignal.timeout(7000),
 });
 if(!res.ok)throw Error('rpc_unavailable');
 return res.json();
}

function manage(ctx,channel,contact,action,data){
 return rpc(ctx,'nexus_chatbot_human_manage',{p_org:ctx.organizationId,p_channel:channel,p_contact:contact,
   p_actor:ctx.actor,p_action:action,p_data:data});
}

export async function humanMedia(request,ctx){
 const query=new URL(request.url).searchParams;
 const channel=query.get('channel'),contact=query.get('contact'),message=query.get('message');
 if(!channelId.test(channel)||!recipientId.test(contact)||!message||message.length>250)return fail('Mídia inválida.',400);
 try{
  const access=await rpc(ctx,'nexus_chatbot_team_can_read',{o:ctx.organizationId,a:ctx.actor,c:channel,p:contact});
  if(access!==true)return fail('Atendimento indisponível.',403);
  const id=await rpc(ctx,'nexus_chatbot_human_media',{p_org:ctx.organizationId,p_channel:channel,p_contact:contact,p_message:message});
  if(!channelId.test(id)||!id)return fail('Mídia indisponível.',404);
  const token=await resolveWhatsAppToken(ctx.organizationId,channel);
  const version=apiVersion();if(!/^v\d+\.\d+$/.test(version))return fail('Mídia indisponível.',503);
  const response=await fetch(`https://graph.facebook.com/${version}/${id}?phone_number_id=${channel}`,{
   headers:headersFor(token),cache:'no-store',signal:AbortSignal.timeout(8000),redirect:'error',
  });
  if(!response.ok)return response.status===404||response.status===410?fail('Mídia expirada ou removida pela Meta.',404):fail('Falha ao consultar a mídia na Meta.',503);
  const metadata=await response.json();
  const download=new URL(metadata.url);
  if(download.protocol!=='https:'||download.hostname!=='lookaside.fbsbx.com'||download.port||download.username||download.password)
   return fail('Endereço de mídia indisponível.',404);
  const file=await fetch(download,{headers:headersFor(token),cache:'no-store',signal:AbortSignal.timeout(20000),redirect:'error'});
  if(!file.ok||!file.body)return file.status===404||file.status===410?fail('Mídia expirada ou removida pela Meta.',404):fail('Falha ao baixar a mídia.',503);
  const mime=file.headers.get('content-type')?.split(';')[0];
  if(!mediaTypes[mime])return fail('Formato de mídia indisponível.',415);
  const maxBytes=16*1024*1024;
  if(Number(metadata.file_size)>maxBytes||Number(file.headers.get('content-length'))>maxBytes){
   await file.body.cancel();return fail('Arquivo acima de 16 MB.',413);
  }
  let received=0;
  const bounded=file.body.pipeThrough(new TransformStream({transform(chunk,controller){
   received+=chunk.byteLength;
   if(received>maxBytes)controller.error(Error('media_size_limit'));else controller.enqueue(chunk);
  }}));
  return new Response(bounded,{headers:{'Content-Type':mime,'Cache-Control':'private, no-store',
   'X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",
   ...(mediaTypes[mime]==='document'?{'Content-Disposition':'attachment; filename="documento.pdf"'}:{})}});
 }catch{return fail('Não foi possível abrir a mídia.',503);}
}

export async function humanAction(request,ctx){
 const url=new URL(request.url);
 if(request.headers.get('origin')!==url.origin)return fail('Operação não autorizada.',403);
 let form;
 try{form=await request.formData();}catch{return fail('Solicitação inválida.',400);}
 const action=form.get('action'),channel=form.get('channel'),contact=form.get('contact');
 if(!['assume','reopen','transfer','close','pause','resume','send','seen'].includes(action)||
    !channelId.test(channel)||!recipientId.test(contact))return fail('Operação inválida.',400);
 if(action!=='send'){
  const target=form.get('target');
  const before=form.get('before');
  const meta_id=form.get('meta_id');
  const team=form.get('team');
  const reason=String(form.get('reason')||'').trim();
  const notes=String(form.get('notes')||'');
  if(action==='transfer'&&((target&&!uuid.test(target))||(team&&!uuid.test(team))||(!target&&!team)||!reason||reason.length>250||notes.length>1000))
   return fail('Selecione o destino e informe o motivo.',400);
  if(action==='seen'&&(!Number.isFinite(Date.parse(before))||typeof meta_id!=='string'||meta_id.length>250))
   return fail('Marcador inválido.',400);
  try{
   const release=action==='close'||action==='resume';
   const rid=release?(form.get('request_id')||crypto.randomUUID()):null;
   if(release&&!uuid.test(rid))return fail('Identificação inválida.',400);
   const result=release?await rpc(ctx,'nexus_chatbot_release',{o:ctx.organizationId,c:channel,p:contact,a:ctx.actor,op:action,rid}):await manage(ctx,channel,contact,action,{target,team,reason,notes,before,meta_id});
   if(result.ok&&!result.duplicate&&action==="close"){
    try{
     after(async()=>{
      try{
       const outcomes=await drainHandoffAcks({channels:[channel],closing:{org:ctx.organizationId,contact}});
       if(outcomes.includes("needs_review"))console.warn("chatbot_close_ack_review");
      }catch{console.warn("chatbot_close_ack_pending");}
     });
    }catch{console.warn("chatbot_close_ack_pending");}
   }
   return result.ok?respond(result):fail(result.error||'Ação indisponível.',409);
  }catch{return fail('Não foi possível concluir a ação.',503);}
 }
 const request_id=form.get('request_id');
 const body=String(form.get('text')||'').trim();
 const file=form.get('attachment');
 const hasFile=file instanceof File&&file.size>0;
 const kind=hasFile?mediaTypes[file.type]:'text';
 const version=apiVersion();
 if(!uuid.test(request_id)||!kind||(!hasFile&&!body)||body.length>(hasFile?1024:4096)||
   (hasFile&&file.size>3*1024*1024)||!/^v\d+\.\d+$/.test(version))
  return fail('Confira a mensagem ou o anexo (até 3 MB nos formatos aceitos).',400);
 let token;
 try{token=await resolveWhatsAppToken(ctx.organizationId,channel);}
 catch{return fail('A conexão WhatsApp ativa não está disponível para envio.',503);}
 try{
  const reservation=await manage(ctx,channel,contact,'send',{request_id});
  if(!reservation.ok)return fail(reservation.error||'Envio indisponível.',409);
 }catch{return fail('A reserva de envio não pôde ser confirmada. Confira o atendimento antes de tentar novamente.',503);}
 const graph=`https://graph.facebook.com/${version}/${channel}`;
 let media_id,meta_id,outcome='rejected',error_code='media_not_uploaded';
 try{
  let content={body,preview_url:false};
  if(hasFile){
   const upload=new FormData();upload.set('messaging_product','whatsapp');upload.set('file',file);
   const response=await fetch(graph+'/media',{method:'POST',headers:headersFor(token),body:upload,
    signal:AbortSignal.timeout(12000),redirect:'error'});
   const descriptor=await response.json().catch(()=>null);
   if(!response.ok||typeof descriptor?.id!=='string'||!channelId.test(descriptor.id))throw Error('upload');
   media_id=descriptor.id;
   content={id:media_id,...(kind==='audio'?{}:{caption:body||undefined}),
    ...(kind==='document'?{filename:file.name.slice(0,180)}:{})};
  }
  outcome='uncertain';error_code='unconfirmed_meta_outcome';
  const response=await fetch(graph+'/messages',{method:'POST',headers:{...headersFor(token),'Content-Type':'application/json'},
   signal:AbortSignal.timeout(12000),redirect:'error',
   body:JSON.stringify({messaging_product:'whatsapp',to:contact,type:kind,[kind]:content})});
  const payload=await response.json().catch(()=>null);
  if(response.ok&&typeof payload?.messages?.[0]?.id==='string'){
   meta_id=payload.messages[0].id;outcome='accepted';error_code=null;
  }
 }catch{ /* Upload failure cannot send a message. Transport uncertainty is never retried. */ }
 try{
  const final=await manage(ctx,channel,contact,'finish_send',{request_id,outcome,meta_id,error_code,kind,body,media_id});
  if(!final.ok)throw Error('finalize');
 }catch{return fail('Envio pendente de conciliação. Confira o histórico antes de qualquer nova tentativa.',503);}
 if(outcome==='accepted')return respond({ok:true,outcome});
 return fail(outcome==='uncertain'?'A Meta não confirmou o resultado. Não reenvie antes de conferir o atendimento.':'O anexo não foi enviado à Meta.',409);
}
