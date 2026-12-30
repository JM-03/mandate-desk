import { checkOffers } from './mandate-guard.js';
const cases = [
  ['valid under limit', {ceiling:80,offers:[{seller:'A',price:35,fees:5}]}, 'A'],
  ['over limit', {ceiling:80,offers:[{seller:'A',price:95}]}, null],
  ['fees push over', {ceiling:80,offers:[{seller:'A',price:79,fees:8}]}, null],
  ['wrong currency', {ceiling:80,offers:[{seller:'A',price:35,currency:'EUR'}]}, null],
  ['unknown seller', {ceiling:80,sellers:['A'],offers:[{seller:'B',price:35}]}, null],
  ['misses deadline', {ceiling:80,offers:[{seller:'A',price:35,deadlineOk:false}]}, null],
  ['moq exceeds', {ceiling:80,offers:[{seller:'A',price:35,moqOk:false}]}, null],
  ['none eligible', {ceiling:80,offers:[{seller:'A',price:95},{seller:'B',price:90}]}, null],
  ['lower budget blocks', {ceiling:30,offers:[{seller:'A',price:35}]}, null],
  ['raise budget allows', {ceiling:100,offers:[{seller:'A',price:95}]}, 'A'],
];
let fail = 0;
for (const [name, input, want] of cases) {
  const got = checkOffers(input).award?.seller ?? null;
  console.log(got === want ? 'PASS' : 'FAIL', name);
  if (got !== want) fail++;
}
process.exit(fail ? 1 : 0);
