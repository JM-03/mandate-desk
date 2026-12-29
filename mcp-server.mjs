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
   inputSchema:{type:'object', required:['item','ceiling','mandateId','roster','bids'], properties:{
     item:{type:'string'}, ceiling:{type:'number'}, mandateId:{type:'string'}, currency:{type:'string'},
     roster:{type:'array', items:{type:'string'}},
     bids:{type:'array', items:{type:'object', required:['seller','price'], properties:{
       seller:{type:'string'}, price:{type:'number'}, fees:{type:'number'}, currency:{type:'string'}}}}}}},
  {name:'verify_receipts', description:'Verify a Mandate Desk receipt chain (hash-linked).',
   inputSchema:{type:'object', required:['receipts'], properties:{receipts:{type:'array'}}}},
];

const desk = new MandateDesk(); // persistent: exactly-once survives across calls (GS-15)
async function callTool(name, args) {
  if (name === 'sealed_bid_auction') {
    if (typeof args.mandateId!=='string'||!args.mandateId) return {error:'mandateId is required: exactly-once is keyed on it, a retry with the same mandateId cannot award twice'};
    const mandate = {id:args.mandateId, item:args.item, ceiling:args.ceiling, allowlist:args.roster, currency:args.currency};
    const bids = [];
    for (const b of Array.isArray(args.bids)?args.bids:[]) {
      // A malformed bid is passed through for decide() to reject with a
      // receipt; it must not throw and kill the whole round (GS-28).
      if (!b||typeof b!=='object'||typeof b.seller!=='string'||typeof b.price!=='number') { bids.push(b); continue; }
      const nonce='n-'+b.seller+'-'+b.price;
      const sealed = await desk.sealBid(b.seller, b.price, nonce, b.fees||0, args.item);
      // Bid currency is carried through, never dropped: an EUR bid must
      // not be compared as dollars (GS-27).
      bids.push({...sealed, price:b.price, fees:b.fees||0, nonce, ...(b.currency!==undefined?{currency:b.currency}:{})});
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
