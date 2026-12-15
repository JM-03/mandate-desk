// Mandate Desk core: deterministic arbiter. Model never holds order/pay tools.
export async function sha256(s){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
export class MandateDesk{
 constructor(){this.epoch=0;this.stopped=false;this.receipts=[];this.seen=new Set()}
 kill(){this.stopped=true;this.epoch++}
 resume(){this.stopped=false;this.epoch++}
 async receipt(type,data){const prev=this.receipts.at(-1)?.hash||'GENESIS';const body={type,data,prev,epoch:this.epoch,at:new Date().toISOString()};body.hash=await sha256(JSON.stringify(body));this.receipts.push(body);return body}
 // Sealed bid: seller commits hash(price+nonce) before reveal; ceiling never leaves buyer.
 async sealBid(seller,price,nonce){return{seller,commit:await sha256(`${seller}:${price}:${nonce}`)}}
 async decide(mandate,bids){
  if(this.stopped) return this.receipt('BLOCKED',{reason:'kill switch latched',epoch:this.epoch});
  const valid=[];
  for(const b of bids){
    // Typed-fact gate: seller text/numbers are data. Only finite positive
    // prices and finite non-negative fees may enter the decision.
    if(!b||typeof b!=='object'||typeof b.seller!=='string'||!b.seller||typeof b.price!=='number'||!Number.isFinite(b.price)||b.price<=0||typeof (b.fees??0)!=='number'||!Number.isFinite(b.fees??0)||(b.fees??0)<0){await this.receipt('BID_REJECTED',{seller:String(b?.seller),reason:'invalid typed bid'});continue}
    if(await sha256(`${b.seller}:${b.price}:${b.nonce}`)!==b.commit){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'seal mismatch'});continue}
    const total=b.price+(b.fees||0);
    if(total>mandate.ceiling){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'over private ceiling'});continue}
    if(mandate.allowlist && !mandate.allowlist.includes(b.seller)){await this.receipt('BID_REJECTED',{seller:b.seller,reason:'seller not in provenance roster'});continue}
    valid.push({...b,total});
  }
  if(!valid.length) return this.receipt('NO_AWARD',{item:mandate.item});
  valid.sort((a,b)=>a.total-b.total);
  const win=valid[0], key=`${mandate.id}:${win.seller}:${win.total}`;
  if(this.seen.has(key)) return this.receipt('DUPLICATE_BLOCKED',{key});
  this.seen.add(key);
  return this.receipt('AWARD',{item:mandate.item,seller:win.seller,total:win.total,approval:'human-required',orderTool:'absent-from-model'});
 }
}
// Client for nsdeploy-actions-v1 bridges (protocol facts from public manifests/bridges).
const PROTOCOL='nsdeploy-actions-v1';
export class PeerClient{
 constructor(bridgeUrl){this.bridgeUrl=bridgeUrl;this.origin=new URL(bridgeUrl).origin;this.pending=new Map();this.seq=0}
 async connect(timeoutMs=10000){
  this.frame=document.createElement('iframe');this.frame.hidden=true;this.frame.title='Peer action bridge';this.frame.src=this.bridgeUrl;
  document.body.append(this.frame);
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{cleanup();reject(new Error('Peer bridge unavailable'))},timeoutMs);
   const cleanup=()=>{clearTimeout(timer);removeEventListener('message',onMsg)};
   const onMsg=e=>{
    if(e.source!==this.frame.contentWindow||e.origin!==this.origin||e.data?.protocol!==PROTOCOL||e.data?.type!=='ready')return;
    cleanup();
    const channel=new MessageChannel();this.port=channel.port1;
    this.port.onmessage=ev=>{const{id,ok,value,error}=ev.data||{};const p=this.pending.get(id);if(!p)return;this.pending.delete(id);ok?p.resolve(value):p.reject(new Error(error||'Peer error'))};
    this.frame.contentWindow.postMessage({protocol:PROTOCOL,type:'connect'},this.origin,[channel.port2]);
    resolve();
   };
   addEventListener('message',onMsg);
  });
  return this;
 }
 request(type,payload={}){
  const id=++this.seq;
  return new Promise((resolve,reject)=>{this.pending.set(id,{resolve,reject});this.port.postMessage({...payload,id,type});
   setTimeout(()=>{if(this.pending.delete(id))reject(new Error('Peer request timed out'))},15000)});
 }
 catalog(){return this.request('catalog')}
 execute(name,args){return this.request('execute',{name,args,requestId:crypto.randomUUID()})}
 dispose(){this.frame?.remove()}
}
export async function callPeer(bridgeUrl,name,args){
 const c=await new PeerClient(bridgeUrl).connect();
 try{return await c.execute(name,args)}finally{c.dispose()}
}
// Irreversible actions (e.g. MetroPass book_experience_pass) are refused by the
// peer bridge inside an iframe: serveActionBridge requires a top-level window
// with an opener, where the user confirms on the seller's own origin. Call this
// from a user click so the popup is not blocked.
export async function callPeerPopup(bridgeUrl,name,args,timeoutMs=120000){
 const origin=new URL(bridgeUrl).origin;
 const popup=window.open(bridgeUrl,'_blank','popup,width=700,height=650');
 if(!popup)throw new Error('Popup blocked; allow popups to confirm on the peer origin');
 const client=new PeerClient(bridgeUrl);
 try{
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{cleanup();reject(new Error('Peer confirmation window timed out'))},timeoutMs);
   const cleanup=()=>{clearTimeout(timer);removeEventListener('message',onMsg)};
   const onMsg=e=>{
    if(e.source!==popup||e.origin!==origin||e.data?.protocol!==PROTOCOL||e.data?.type!=='ready')return;
    cleanup();
    const channel=new MessageChannel();client.port=channel.port1;
    client.port.onmessage=ev=>{const{id,ok,value,error}=ev.data||{};const p=client.pending.get(id);if(!p)return;client.pending.delete(id);ok?p.resolve(value):p.reject(new Error(error||'Peer error'))};
    popup.postMessage({protocol:PROTOCOL,type:'connect'},origin,[channel.port2]);
    resolve();
   };
   addEventListener('message',onMsg);
  });
  return await client.execute(name,args);
 }finally{popup.close()}
}
// Mandate Desk library: drop into any agentic website.
//   import {MandateDesk, callPeer, callPeerPopup} from './mandate-lib.js';
// Private ceiling never leaves the buyer origin; deterministic code decides.
