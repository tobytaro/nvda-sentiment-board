#!/usr/bin/env node
/**
 * Pack NVDA daily bars with the site's own packRows() and score with compute().
 * Usage:
 *   node scripts/pack-and-score.mjs [--yahoo /tmp/nvda-dash/yahoo.json]
 * Writes data/nvda.json and prints a score snapshot to stdout.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function sliceBetween(src, startRe, endRe) {
  const a = src.search(startRe);
  const b = src.search(endRe);
  if (a < 0 || b < 0 || b <= a) throw new Error('could not slice ' + startRe);
  return src.slice(a, b);
}

const core = sliceBetween(html, /\/\/ ==== CORE START ====/, /\/\/ ==== CORE END ====/);
const parseYahoo = sliceBetween(html, /function yahooSym\b/, /function parseAny\b/);
const packBlock = sliceBetween(html, /const b36 = /, /function unpackRows\b/)
  + sliceBetween(html, /function unpackRows\b/, /\/\*\* 数据里有没有成交量/);

const src = [
  core,
  'const DAYMS = 86400000;\n',
  parseYahoo,
  packBlock,
  'export { DEFAULT_CFG, compute, TIERS, packRows, unpackRows, parseYahooJSON, fmtDate };\n',
].join('\n');

const tmp = path.join(root, 'scripts', '._core.mjs');
fs.writeFileSync(tmp, src);
const { DEFAULT_CFG, compute, TIERS, packRows, unpackRows, parseYahooJSON } = await import(pathToFileURL(tmp).href);
fs.unlinkSync(tmp);

const argI = process.argv.indexOf('--yahoo');
const yahooPath = argI >= 0 ? process.argv[argI + 1] : path.join(root, 'data', 'yahoo-raw.json');
if (!fs.existsSync(yahooPath)) {
  console.error('Yahoo JSON not found:', yahooPath);
  process.exit(1);
}

const rows = parseYahooJSON(fs.readFileSync(yahooPath, 'utf8'), 500);
if (!rows || rows.length < 1260) {
  console.error('too few rows', rows && rows.length);
  process.exit(1);
}

const packed = packRows(rows, 'nvda.us');
packed.src = 'yahoo-adjclose';
const outPath = path.join(root, 'data', 'nvda.json');
fs.writeFileSync(outPath, JSON.stringify(packed));

const unpacked = unpackRows(packed);
if (!unpacked || unpacked.length !== rows.length) {
  console.error('unpack failed', unpacked && unpacked.length, rows.length);
  process.exit(1);
}

let maxAbs = 0, maxRel = 0, worst = null;
for (let i = 0; i < rows.length; i++) {
  const d = Math.abs(unpacked[i].c - rows[i].c);
  const r = d / rows[i].c;
  if (d > maxAbs) { maxAbs = d; maxRel = r; worst = unpacked[i].ds; }
}
if (unpacked[0].ds !== rows[0].ds || unpacked.at(-1).ds !== rows.at(-1).ds) {
  console.error('date mismatch', unpacked[0].ds, rows[0].ds, unpacked.at(-1).ds, rows.at(-1).ds);
  process.exit(1);
}

const m = compute(unpacked, DEFAULT_CFG);
const i = unpacked.length - 1;
const score = m.score[i];
const tier = m.tier[i];
const snapshot = {
  ticker: 'nvda.us',
  src: packed.src,
  price: +unpacked[i].c.toFixed(4),
  priceRaw: unpacked[i].c,
  yahooAdjClose: rows[i].c,
  dataDate: unpacked[i].ds,
  seriesStart: unpacked[0].ds,
  seriesEnd: unpacked[i].ds,
  n: unpacked.length,
  score: Number.isFinite(score) ? +score.toFixed(1) : null,
  scoreRaw: Number.isFinite(score) ? score : null,
  tier,
  tierName: tier >= 0 ? TIERS[tier].name : '未取得',
  packed: { v: packed.v, s: packed.s, gw: packed.gw, pw: packed.pw, vw: packed.vw || 0, hasVol: !!packed.vol },
  defaultCfg: DEFAULT_CFG,
  packPrecision: { maxAbs, maxRel, worstDate: worst },
  packFile: outPath,
  packBytes: fs.statSync(outPath).size,
};

console.log(JSON.stringify(snapshot, null, 2));
