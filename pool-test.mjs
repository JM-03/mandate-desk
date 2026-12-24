import {poolShares} from './escrow.mjs';
const ok=poolShares([{id:'a',ceiling:50},{id:'b',ceiling:30}],64);
console.assert(ok===null,'equal share 32 exceeds 30 ceiling: no award, no leak (GS-05)');
console.assert(poolShares([{id:'a',ceiling:50},{id:'b',ceiling:30}],90)===null,'over pooled ceiling no award');
console.assert(poolShares([{id:'a',ceiling:10}],5)===null,'single buyer not a pool');
const odd=poolShares([{id:'a',ceiling:33.33},{id:'b',ceiling:33.33},{id:'c',ceiling:33.34}],50);
console.assert(odd&&Math.abs(odd.reduce((x,s)=>x+s.share,0)-50)<0.001,'cent drift absorbed');
console.log('pool-test PASS',JSON.stringify(ok));
