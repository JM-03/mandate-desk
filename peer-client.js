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
