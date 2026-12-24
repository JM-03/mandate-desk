#!/usr/bin/env node
// Mandate Desk MCP server (stdio, JSON-RPC 2.0, no dependencies).
// Lets any MCP client run a private-ceiling sealed-bid auction locally:
// the ceiling is an argument to this local process only and is never
// included in receipts, bids, or tool results returned to sellers.
// Run: node mcp-server.mjs
import {createInterface} from 'node:readline';
import {MandateDesk} from './mandate-lib.js';

const tools = [
  {name:'sealed_bid_auction', description:'Run a sealed-bid auction under a private ceiling. Deterministic code decides; over-ceiling bids are rejected with one generic reason; receipts never contain the ceiling.',
   inputSchema:{type:'object', required:['item','ceiling','roster','bids'], properties:{
     item:{type:'string'}, ceiling:{type:'number'}, mandateId:{type:'string'},
     roster:{type:'array', items:{type:'string'}},
     bids:{type:'array', items:{type:'object', required:['seller','price'], properties:{
       seller:{type:'string'}, price:{type:'number'}, fees:{type:'number'}}}}}}},
  {name:'verify_receipts', description:'Verify a Mandate Desk receipt chain (hash-linked).',
   inputSchema:{type:'object', required:['receipts'], properties:{receipts:{type:'array'}}}},
];

const desk = new MandateDesk(); // persistent: exactly-once survives across calls (GS-15)
async function callTool(name, args) {
  if (name === 'sealed_bid_auction') {
    const mandate = {id:args.mandateId||('mcp-'+Date.now()), item:args.item, ceiling:args.ceiling, allowlist:args.roster};
    const bids = [];
    for (const b of args.bids) {
      const nonce='n-'+b.seller+'-'+b.price;
      const sealed = await desk.sealBid(b.seller, b.price, nonce, b.fees||0, args.item);
      bids.push({...sealed, price:b.price, fees:b.fees||0, nonce});
    }
    const result = await desk.decide(mandate, bids);
    return {result:result.type, award:result.type==='AWARD'?result.data:null,
            receipts:desk.receipts, chainValid:await desk.verifyChain()};
  }
  if (name === 'verify_receipts') {
    const desk = new MandateDesk();
    desk.receipts = args.receipts;
    return {chainValid: await desk.verifyChain(), count: args.receipts.length};
  }
  throw new Error('unknown tool: '+name);
}

const rl = createInterface({input:process.stdin});
rl.on('line', async line => {
  if (!line.trim()) return;
  let msg; try { msg = JSON.parse(line); } catch { return; }
  const reply = result => process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:msg.id, result})+'\n');
  try {
    if (msg.method === 'initialize') reply({protocolVersion:'2024-11-05', capabilities:{tools:{}}, serverInfo:{name:'mandate-desk', version:'1.1.0'}});
    else if (msg.method === 'tools/list') reply({tools});
    else if (msg.method === 'tools/call') {
      const out = await callTool(msg.params.name, msg.params.arguments||{});
      reply({content:[{type:'text', text:JSON.stringify(out)}]});
    }
    else if (msg.id !== undefined) reply({});
  } catch (e) {
    process.stdout.write(JSON.stringify({jsonrpc:'2.0', id:msg.id, error:{code:-32603, message:String(e.message||e)}})+'\n');
  }
});
