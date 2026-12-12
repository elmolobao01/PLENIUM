"use client";

import {useEffect,useState} from "react";

export function useChatbotQueue(endpoint,enabled=true){
 const [counts,setCounts]=useState(null);
 useEffect(()=>{
  if(!enabled){setCounts(null);return;}
  const controller=new AbortController();
  let reading=false;
  async function refresh(){
   if(reading||document.hidden)return;
   reading=true;
   try{
    const response=await fetch(endpoint+"?view=counts",{cache:"no-store",signal:controller.signal});
    const data=response.ok?await response.json():null;
    if(!controller.signal.aborted)setCounts(data);
   }catch{if(!controller.signal.aborted)setCounts(null);}
   finally{reading=false;}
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
