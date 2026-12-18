import {walletApi} from "@/lib/chatbot/wallet-api.mjs";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export function GET(request){return walletApi(request,false)}
export function POST(request){return walletApi(request,false)}
