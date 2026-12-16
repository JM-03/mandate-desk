// Spec-minimum conformance check for this site's published artifacts.
// Checks the MVP spec's minimum public files and network content:
// manifest networks (name/front_man/hocon), front agent defined in the
// network, unique agent names, function+instructions per agent, peer
// references resolvable in links.json (spec shape), router metadata.
// Run: node conformance-check.mjs
import {readFileSync} from 'node:fs';
const read = f => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
let pass = 0, fail = 0;
const check = (name, ok) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); ok ? pass++ : fail++; };

const manifest = read('./agent-manifest.json');
check('manifest has networks[]', Array.isArray(manifest.networks) && manifest.networks.length > 0);
check('manifest has llm_router.base_url', !!manifest.llm_router?.base_url);
check('manifest declares peer_policy', !!manifest.peer_policy?.mode);

const links = read('./links.json');
check('links.json spec shape {version,networks}', links.version === 1 && typeof links.networks === 'object');

for (const entry of manifest.networks) {
  check(`network ${entry.name}: name/front_man/hocon`, !!(entry.name && entry.front_man && entry.hocon));
  const net = read(entry.hocon.replace(/^\.\//, './'));
  const agents = net.tools ?? [];
  check(`${entry.name}: agent definitions present`, agents.length >= 2);
  const names = agents.map(a => a.name);
  check(`${entry.name}: agent names unique`, new Set(names).size === names.length);
  check(`${entry.name}: front_man ${entry.front_man} defined`, names.includes(entry.front_man));
  check(`${entry.name}: every agent has function.description`, agents.every(a => a.function?.description));
  check(`${entry.name}: every agent has instructions`, agents.every(a => typeof a.instructions === 'string' && a.instructions.length > 0));
  check(`${entry.name}: metadata.description present`, !!net.metadata?.description);
  const bindings = links.networks?.[entry.name] ?? {};
  const peerRefs = agents.flatMap(a => a.tools ?? []).filter(t => typeof t === 'string' && t.startsWith('http'));
  check(`${entry.name}: peer refs are network URLs`, peerRefs.every(u => Object.values(bindings).includes(u)));
  check(`${entry.name}: no ceiling/order/payment tool in model toolbox`,
    !names.some(n => /order|pay|checkout|ceiling/i.test(n)));
}
console.log(`\n${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
