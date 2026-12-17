import {MandateDesk} from '../mandate-core.js';
const desk = new MandateDesk();
// Template action format (same shape as store/site-actions.js and the open
// peers): metadata for the catalog, execute kept server-side in the bridge.
export const actions = [
 {name:'website_create_mandate', effect:'write', callerOrigins:['*'],
  inputSchema:{type:'object',properties:{item:{type:'string'}},required:['item'],additionalProperties:false},
  execute:async({item})=>({ok:true,mandate:{id:crypto.randomUUID(),item,ceiling:'private'}})},
 {name:'website_request_sealed_bids', effect:'read', callerOrigins:['*'],
  inputSchema:{type:'object',properties:{},additionalProperties:false},
  execute:async()=>({ok:false,reason:'consent card required before peer contact'})},
 {name:'website_arbiter_decide', effect:'write', callerOrigins:['*'],
  inputSchema:{type:'object',properties:{mandate:{type:'object'},bids:{type:'array'}},required:['mandate','bids']},
  execute:async({mandate,bids})=>desk.decide(mandate,bids)},
 {name:'website_kill_switch', effect:'write', callerOrigins:['*'],
  inputSchema:{type:'object',properties:{},additionalProperties:false},
  execute:async()=>{desk.kill();return{ok:true,stopped:true,epoch:desk.epoch}}},
 {name:'website_get_receipts', effect:'read', callerOrigins:['*'],
  inputSchema:{type:'object',properties:{},additionalProperties:false},
  execute:async()=>({ok:true,receipts:desk.receipts})}
];
