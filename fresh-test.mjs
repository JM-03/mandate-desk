import {collusionRadar,mandateCredit} from './fresh.mjs';
const rot=['a','b','c','a','b','c'].map(s=>({type:'AWARD',data:{seller:s,total:35}}));
console.assert(collusionRadar(rot).flag===true,'rotation flagged');
const honest=['a','a','a','a','b','c'].map((s,i)=>({type:'AWARD',data:{seller:s,total:30+i*3}}));
console.assert(collusionRadar(honest).flag===false,'honest spread not flagged');
const cr=mandateCredit([{type:'ESCROW_RELEASED',data:{buyer:'u',amount:100}},{type:'ESCROW_REFUNDED',data:{buyer:'u',amount:20}}],'u');
console.assert(cr.autoApprovalLimit===40,'credit from settled history');
console.log('fresh-test PASS');
