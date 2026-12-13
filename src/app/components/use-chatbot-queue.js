"use client";

import {useEffect,useState} from "react";

export function useChatbotQueue(endpoint,enabled=true){
 const [counts,setCounts]=useState(null);
 useEffect(()=>{
  if(!enabled){setCounts(null);return;}
  const controller=new AbortController();
  let reading=false;
  let refreshPending=false;
  async function refresh(){
   if(document.hidden||controller.signal.aborted)return;
   if(reading){refreshPending=true;return;}
   reading=true;
   try{
    const response=await fetch(endpoint+"?view=counts",{cache:"no-store",signal:controller.signal});
    if(response.ok){
     const data=await response.json();
     if(!controller.signal.aborted)setCounts(data);
    }else if([401,403].includes(response.status)&&!controller.signal.aborted)setCounts(null);
   }catch{/* Keep the last confirmed count during a temporary outage. */}
   finally{
    reading=false;
    if(refreshPending){refreshPending=false;refresh();}
   }
  }
  refresh();
  const timer=setInterval(refresh,30000);
  document.addEventListener("visibilitychange",refresh);
  window.addEventListener("plenium:chatbot-queue",refresh);
  return()=>{
   controller.abort();clearInterval(timer);
   document.removeEventListener("visibilitychange",refresh);
   window.removeEventListener("plenium:chatbot-queue",refresh);
  };
 },[endpoint,enabled]);
 return counts;
}
