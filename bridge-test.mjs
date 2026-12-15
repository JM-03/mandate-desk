// Our bridge must speak the same nsdeploy-actions-v1 protocol PeerClient uses.
import {handleRequest, catalogOf} from './serve-bridge.js';
import {actions as deskActions} from './site-actions.js';
import {actions as storeActions} from './store/site-actions.js';
let pass=0, fail=0;
const check=(name,cond)=>{cond?pass++:fail++;console.log((cond?'PASS ':'FAIL ')+name)};
const iframe={origin:'https://buyer.example',topLevel:false,hasOpener:false};
const popup={origin:'https://buyer.example',topLevel:true,hasOpener:true};

const cat=await handleRequest(deskActions,{id:1,type:'catalog'},iframe);
check('catalog ok, 5 desk tools', cat.ok && cat.value.length===5);
check('catalog hides execute', cat.value.every(a=>!('execute' in a) && a.name && a.effect));
const m=await handleRequest(deskActions,{id:2,type:'execute',name:'website_create_mandate',args:{item:'museum pass'}},iframe);
check('execute create_mandate, ceiling stays private', m.ok && m.value.mandate.ceiling==='private');
const bad=await handleRequest(deskActions,{id:3,type:'execute',name:'nope',args:{}},iframe);
check('unknown action rejected', !bad.ok);
const quote=await handleRequest(storeActions,{id:4,type:'execute',name:'quote_order',args:{product_id:'MD-LIB-01'}},iframe);
check('store quote_order via bridge', quote.ok && quote.value.total_usd===9);
const blocked=await handleRequest(storeActions,{id:5,type:'execute',name:'place_order',args:{product_id:'MD-LIB-01'}},iframe);
check('irreversible place_order refused inside iframe', !blocked.ok);
const allowed=await handleRequest(storeActions,{id:6,type:'execute',name:'place_order',args:{product_id:'MD-LIB-01'}},popup);
check('irreversible place_order runs in confirmation window', allowed.ok && allowed.value.status==='awaiting_payment_account');
console.log(`${pass} pass, ${fail} fail`);
process.exit(fail?1:0);
