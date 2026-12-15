import {MandateDesk} from './mandate-core.js';
const d=new MandateDesk();
async function bid(s,p,f){const n='n-'+s;const x=await d.sealBid(s,p,n,f,'keripik');return{...x,price:p,fees:f,nonce:n}}
let r=await d.decide({id:'m1',item:'keripik',ceiling:50000,allowlist:['a','b']},[await bid('a',42000,3000),await bid('b',48000,5000)]);
console.assert(r.type==='AWARD'&&r.data.total===45000,'award');
r=await d.decide({id:'m1',item:'keripik',ceiling:50000,allowlist:['a']},[await bid('a',42000,3000)]);
console.assert(r.type==='DUPLICATE_BLOCKED','dup');
d.kill();r=await d.decide({id:'m2',item:'x',ceiling:9},[]);
console.assert(r.type==='BLOCKED','kill');
console.log('PASS award+duplicate+kill, receipts',d.receipts.length);
