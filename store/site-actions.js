const catalog=[{id:'MD-LIB-01',title:'Mandate Desk Library Licence',price_usd:9},{id:'MD-TPL-01',title:'Agentic Storefront Template',price_usd:19},{id:'MD-TRAP-01',title:'Trap Pack Pro (60 adversarial bids)',price_usd:14}];
export const actions=[
 {name:'search_products',effect:'read',callerOrigins:['*'],inputSchema:{type:'object',properties:{query:{type:'string'}},additionalProperties:false},
  execute:async({query=''})=>({products:catalog.filter(p=>p.title.toLowerCase().includes(query.toLowerCase()))})},
 {name:'quote_order',effect:'read',callerOrigins:['*'],inputSchema:{type:'object',properties:{product_id:{type:'string'}},required:['product_id'],additionalProperties:false},
  execute:async({product_id})=>{const p=catalog.find(x=>x.id===product_id);if(!p)throw new Error('unknown product');return{product_id,title:p.title,total_usd:p.price_usd,fees_usd:0}}},
 {name:'place_order',effect:'irreversible',callerOrigins:['*'],inputSchema:{type:'object',properties:{product_id:{type:'string'},buyer_name:{type:'string'}},required:['product_id'],additionalProperties:false},
  execute:async({product_id})=>{const p=catalog.find(x=>x.id===product_id);if(!p)throw new Error('unknown product');
   // Real checkout link is injected once the payment account is connected.
   return{status:'awaiting_payment_account',product_id,total_usd:p.price_usd}}}
];
