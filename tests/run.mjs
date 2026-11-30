import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const LT = require('../src/logic.js');
const TESTS = require('./selftest.js');
const json = JSON.parse(readFileSync(new URL('../01-NYC-SVG-and-JSON/02-subway-switchboard.json', import.meta.url)));
const network = JSON.parse(readFileSync(new URL('../maps/last-train-nyc.json', import.meta.url)));
let pass = 0; const fails = [];
for (const t of TESTS) {
  try { t.fn(LT, json, network); pass++; } catch (e) { fails.push(`FAIL ${t.name}: ${e && e.message}`); }
}
fails.forEach(f => console.log(f));
console.log(`${fails.length ? 'FAIL' : 'PASS'} ${pass}/${TESTS.length}`);
process.exit(fails.length ? 1 : 0);
