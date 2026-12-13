export async function teamAction(request, {base, headers, organizationId, actor}) {
 const reply=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
 const url=new URL(request.url);
 let cmd="list", data={};
 if(request.method==="POST"){
  if(request.headers.get("origin")!==url.origin)return reply({error:"Origem não autorizada."},403);
  try {
   const body=await request.text();
   if(body.length>20000)return reply({error:"Configuração muito extensa."},413);
   ({cmd,data={}}=JSON.parse(body));
  } catch {return reply({error:"Solicitação inválida."},400);}
 }
 if(!["list","presence","agent","team","policy","metrics"].includes(cmd))return reply({error:"Operação inválida."},400);
 try {
  const response=await fetch(base+"/rest/v1/rpc/nexus_chatbot_team_settings",{
   method:"POST",cache:"no-store",signal:AbortSignal.timeout(8000),headers:{...headers,"Content-Type":"application/json"},
   body:JSON.stringify({o:organizationId,a:actor,cmd,d:data}),
  });
  if(!response.ok)return reply({error:"Gestão de atendimento indisponível."},503);
  const result=await response.json();
  return reply(result,result.error?400:200);
 } catch {return reply({error:"Gestão de atendimento indisponível."},503);}
}
