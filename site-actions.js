import {MandateDesk} from './mandate-core.js';
const desk=new MandateDesk();
export const actions={
 website_create_mandate:async({item,ceiling})=>({ok:true,mandate:{id:crypto.randomUUID(),item,ceiling:'private'}}),
 website_request_sealed_bids:async()=>({ok:false,reason:'consent card required before peer contact'}),
 website_arbiter_decide:async({mandate,bids})=>desk.decide(mandate,bids),
 website_kill_switch:async()=>{desk.kill();return{ok:true,stopped:true,epoch:desk.epoch}},
 website_get_receipts:async()=>({ok:true,receipts:desk.receipts})
};
