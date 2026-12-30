// node gen.js        -> erzeugt levels.js neu
// node gen.js check  -> prüft Regeln und dass jedes Level lösbar ist
const fs = require('fs'), path = require('path'), assert = require('assert');
const { solveAll, exitSide } = require('./logic.js');
const OUT = path.join(__dirname, 'levels.js');
const COUNT = 25; // Level je Stufe
// w/h: Grundgröße, fill: Füllgrad, min/max: Rangierzüge der Löserlösung, cap: Suchtiefe
const TIERS = [
  { w: 4, h: 5, colors: 2, fill: .42, walls: 0, gateLocks: 0, raftLocks: 0, min: 1, max: 4, cap: 1500 },
  { w: 5, h: 5, colors: 3, fill: .52, walls: 2, gateLocks: 1, raftLocks: 0, min: 5, max: 9, cap: 1500 },
  { w: 5, h: 6, colors: 4, fill: .58, walls: 2, gateLocks: 2, raftLocks: 1, min: 12, max: 18, cap: 2500 },
  { w: 5, h: 6, colors: 4, fill: .64, walls: 2, gateLocks: 2, raftLocks: 2, min: 19, max: 99, cap: 4000 }];

if (process.argv[2] === 'check') {
  // 2x1-Floß, Bucht oben links, Fels rechts daneben
  const L = { w: 3, h: 2, walls: [2], blocks: [{ s: [[0, 0], [1, 0]], c: 0, p: 3 }], gates: [{ side: 0, at: 0, len: 2, c: 0 }] };
  assert.equal(solveAll(L, 100), 1);
  assert.equal(exitSide(L, [3], 0, 3), -1, 'nicht am Rand');
  assert.equal(solveAll({ ...L, gates: [{ ...L.gates[0], c: 1 }] }, 100), -1, 'falsche Farbe');
  assert.equal(solveAll({ ...L, gates: [{ ...L.gates[0], len: 1 }] }, 100), -1, 'zu schmal');
  assert.equal(solveAll({ ...L, gates: [{ ...L.gates[0], lock: 1 }] }, 100), -1, 'Bucht zu');
  const levels = new Function(fs.readFileSync(OUT, 'utf8') + ';return LEVELS')();
  assert.equal(levels.length, TIERS.length);
  levels.forEach((tier, t) => {
    assert.equal(tier.length, COUNT);
    tier.forEach((l, i) => assert(solveAll(l, TIERS[t].cap) > 0, `Stufe ${t} Level ${i + 1} unlösbar`));
  });
  console.log('ok: alle', TIERS.length * COUNT, 'Level lösbar');
  process.exit();
}

let seed = 20261230;
const rnd = () => { // mulberry32
  let t = seed += 0x6D2B79F5;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const int = n => rnd() * n | 0, pick = a => a[int(a.length)];

const SHAPES = ['1', '11', '11', '111', '11/10', '11/10', '11/11', '111/100', '111/001', '111/010', '110/011', '111/111']
  .map(s => s.split('/').flatMap((r, y) => [...r].flatMap((c, x) => c === '1' ? [[x, y]] : [])));
const rotate = s => { const h = Math.max(...s.map(c => c[1])); return s.map(([x, y]) => [h - y, x]); };
const size = (s, k) => Math.max(...s.map(c => c[k])) + 1;

function candidate(T) {
  const w = T.w + int(2), h = T.h + int(2);
  const colors = T.colors + int(2);
  const used = new Uint8Array(w * h), walls = [], blocks = [], gates = [];
  for (let k = int(T.walls + 1); k--;) { const c = int(w * h); if (!used[c]) { used[c] = 1; walls.push(c); } }
  const target = w * h * T.fill;
  let filled = 0;
  for (let tries = 0; tries < 150 && filled < target; tries++) {
    let s = pick(SHAPES);
    for (let r = int(4); r--;) s = rotate(s);
    const x = int(w - size(s, 0) + 1), y = int(h - size(s, 1) + 1);
    const cells = s.map(([a, b]) => (y + b) * w + x + a);
    if (cells.some(c => used[c])) continue;
    cells.forEach(c => used[c] = 1);
    filled += s.length;
    blocks.push({ s, c: blocks.length < colors ? blocks.length : int(colors), p: y * w + x });
  }
  if (blocks.length < colors) return null;
  const rim = [w, h, w, h].map(l => new Uint8Array(l));
  for (let c = 0; c < colors; c++) {
    const side = int(4), rimLen = rim[side].length;
    const need = Math.max(...blocks.filter(b => b.c === c).map(b => size(b.s, side % 2)));
    const len = Math.min(rimLen, Math.max(2, need)), at = int(rimLen - len + 1);
    for (let k = at; k < at + len; k++) { if (rim[side][k]) return null; rim[side][k] = 1; }
    gates.push({ side, at, len, c });
  }
  const lock = () => 1 + int(Math.max(1, blocks.length * .6));
  for (let k = int(T.gateLocks + 1); k--;) pick(gates).lock = lock();
  for (let k = int(T.raftLocks + 1); k--;) pick(blocks).lock = lock();
  return { w, h, walls, blocks, gates };
}

const tiers = TIERS.map((T, t) => {
  const out = [];
  seed = 20261230 + t * 1e6;
  while (out.length < COUNT) {
    const L = candidate(T);
    const m = L && solveAll(L, T.cap);
    if (!L || m < 0) continue;
    const extra = m - L.blocks.length; // Züge, die nur Platz schaffen
    if (extra < T.min || extra > T.max) continue;
    out.push({ L, extra });
    process.stdout.write(".");
  }
  out.sort((a, b) => a.extra - b.extra);
  console.log('Stufe', t, 'Rangierzüge', out.map(o => o.extra).join(' '));
  return out.map(o => o.L);
});
fs.writeFileSync(OUT, '// Erzeugt mit gen.js: Leicht, Mittel, Schwer, Ultra\nconst LEVELS = [\n'
  + tiers.map(t => '[\n' + t.map(l => JSON.stringify(l)).join(',\n') + '\n]').join(',\n') + '\n];\n');
