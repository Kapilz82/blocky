// node gen.js        -> erzeugt levels.js neu
// node gen.js check  -> prüft Regeln und dass jedes Level lösbar ist
const fs = require('fs'), path = require('path'), assert = require('assert');
const { size: dims, solveAll, solveNext, reach, exitSide } = require('./logic.js');
const OUT = path.join(__dirname, 'levels.js');
const os = require('os'), { Worker, isMainThread, parentPort } = require('worker_threads');
const CHUNK = 10; // Level je Arbeitspaket
// count: Level der Stufe (Vielfaches von CHUNK), w/h: Grundgröße, fill: Füllgrad, min/max: Rangierzüge der Löserlösung, cap: Suchtiefe
// rails/rainbow/gold: Höchstzahl der Spezialklötze, big: auch große Formen
const TIERS = [
  { count: 100, w: 4, h: 6, colors: 2, fill: .46, walls: 0, gateLocks: 0, raftLocks: 0, rails: 0, rainbow: 0, gold: 1, min: 1, max: 5, cap: 1000 },
  { count: 100, w: 5, h: 7, colors: 3, fill: .52, walls: 2, gateLocks: 1, raftLocks: 0, rails: 1, rainbow: 1, gold: 1, min: 4, max: 9, cap: 1000 },
  { count: 1000, w: 6, h: 8, colors: 4, fill: .6, walls: 2, gateLocks: 2, raftLocks: 1, rails: 2, rainbow: 1, gold: 1, big: 1, min: 9, max: 15, cap: 1200 },
  { count: 200, w: 6, h: 9, colors: 5, fill: .64, walls: 3, gateLocks: 2, raftLocks: 2, rails: 2, rainbow: 1, gold: 1, big: 1, min: 16, max: 99, cap: 2000 }];

// Spielt die Löserlösung nach und prüft jeden Schritt mit eigenen, bewusst einfachen Regeln
function replay(L, name) {
  const grid = () => {
    const g = new Map(L.walls.map(c => [c % L.w + ',' + (c / L.w | 0), 'Fels']));
    L.blocks.forEach((b, i) => pos[i] >= 0 && b.s.forEach(([x, y]) => {
      const X = pos[i] % L.w + x, Y = (pos[i] / L.w | 0) + y, k = X + ',' + Y;
      assert(X >= 0 && Y >= 0 && X < L.w && Y < L.h && !g.has(k), name + ': Überlappung bei ' + k);
      g.set(k, i);
    }));
    return g;
  };
  const pos = L.blocks.map(b => b.p);
  grid();
  while (pos.some(p => p >= 0)) {
    const plan = solveNext(L, pos, 6000);
    assert(plan, name + ' ist unlösbar');
    const gone = pos.filter(p => p < 0).length;
    for (const [i, to] of plan) {
      const b = L.blocks[i], back = reach(L, pos, i), way = [];
      assert((b.lock || 0) <= gone, name + ': gesperrter Klotz bewegt');
      for (let p = to; p !== pos[i]; p = back.get(p)) way.unshift(p);
      for (const p of way) {
        const dx = Math.abs(p % L.w - pos[i] % L.w), dy = Math.abs((p / L.w | 0) - (pos[i] / L.w | 0));
        assert(dx + dy === 1 && !(b.axis === 0 && dy) && !(b.axis === 1 && dx), name + ': falscher Schritt');
        pos[i] = p; grid();
      }
    }
    const i = plan[plan.length - 1][0], b = L.blocks[i], side = exitSide(L, pos, i, pos[i]);
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][side], g = grid();
    const cells = b.s.map(([x, y]) => [pos[i] % L.w + x, (pos[i] / L.w | 0) + y]);
    const gate = L.gates.find(q => q.side === side && (b.any || q.c === b.c) && (q.lock || 0) <= gone
      && cells.every(c => c[side % 2] >= q.at && c[side % 2] < q.at + q.len));
    assert(gate && !(b.axis === 0 && dy) && !(b.axis === 1 && dx), name + ': kein passendes Tor');
    for (let [x, y] of cells) for (; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy)
      assert([undefined, i].includes(g.get(x + ',' + y)), name + ': Ausfahrt blockiert');
    pos[i] = -1;
  }
}

const mirror = L => ({ ...L, walls: L.walls.map(c => c - c % L.w + L.w - 1 - c % L.w),
  blocks: L.blocks.map(b => { const W = dims(b)[0]; return { ...b, s: b.s.map(([x, y]) => [W - 1 - x, y]), p: b.p - b.p % L.w + L.w - W - b.p % L.w }; }),
  gates: L.gates.map(g => g.side % 2 ? { ...g, side: 4 - g.side } : { ...g, at: L.w - g.at - g.len }) });
const transpose = L => ({ ...L, w: L.h, h: L.w, walls: L.walls.map(c => c % L.w * L.h + (c / L.w | 0)),
  blocks: L.blocks.map(b => ({ ...b, s: b.s.map(([x, y]) => [y, x]), p: b.p % L.w * L.h + (b.p / L.w | 0), ...(b.axis === undefined ? {} : { axis: 1 - b.axis }) })),
  gates: L.gates.map(g => ({ ...g, side: 3 - g.side })) });
// Gleicher Schlüssel für alle 8 Spiegelungen/Drehungen und jede Farbvertauschung
function shapeKey(L) {
  const keys = [];
  for (let k = 0; k < 8; k++) {
    const names = new Map(), col = c => names.get(c) ?? (names.set(c, names.size), names.get(c));
    const bl = L.blocks.map(b => [b.s.map(([x, y]) => b.p + y * L.w + x).sort((a, z) => a - z).join('.'), b]).sort((a, z) => a[0] < z[0] ? -1 : 1);
    keys.push([L.w, L.h, [...L.walls].sort((a, z) => a - z), bl.map(([s, b]) => [s, b.any ? 'any' : col(b.c), b.axis, b.lock || 0].join('/')).join(' '),
      L.gates.map(g => [g.side, g.at, g.len, col(g.c), g.lock || 0].join('/')).sort().join(' ')].join('|'));
    L = k % 2 ? transpose(L) : mirror(L);
  }
  return keys.sort()[0];
}

let seed = 20261230;
const rnd = () => { // mulberry32
  let t = seed += 0x6D2B79F5;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const int = n => rnd() * n | 0, pick = a => a[int(a.length)];

const workers = () => Math.max(1, os.cpus().length - 2);
const BASIC = ['1', '11', '11', '111', '11/10', '11/10', '11/11', '111/100', '111/001', '111/010', '110/011', '111/111'];
const BIG = [...BASIC, '1111', '1111/1000', '101/111', '010/111/010', '111/100/100', '111/110', '1110/0111'];
const parse = a => a.map(s => s.split('/').flatMap((r, y) => [...r].flatMap((c, x) => c === '1' ? [[x, y]] : []))),
  FORMS = [parse(BASIC), parse(BIG)];
const rotate = s => { const h = Math.max(...s.map(c => c[1])); return s.map(([x, y]) => [h - y, x]); };
const size = (s, k) => Math.max(...s.map(c => c[k])) + 1;

function candidate(T) {
  const w = T.w, h = T.h + int(2);
  const colors = T.colors + int(2);
  const used = new Uint8Array(w * h), walls = [], blocks = [], gates = [];
  for (let k = int(T.walls + 1); k--;) { const c = int(w * h); if (!used[c]) { used[c] = 1; walls.push(c); } }
  const target = w * h * T.fill;
  let filled = 0;
  for (let tries = 0; tries < 150 && filled < target; tries++) {
    let s = pick(FORMS[T.big || 0]);
    for (let r = int(4); r--;) s = rotate(s);
    const x = int(w - size(s, 0) + 1), y = int(h - size(s, 1) + 1);
    const cells = s.map(([a, b]) => (y + b) * w + x + a);
    if (cells.some(c => used[c])) continue;
    cells.forEach(c => used[c] = 1);
    filled += s.length;
    blocks.push({ s, c: blocks.length < colors ? blocks.length : int(colors), p: y * w + x });
  }
  if (blocks.length < colors) return null;
  const spare = blocks.slice(colors).sort(() => rnd() - .5); // die ersten Klötze sichern jedem Tor eine Farbe
  for (let k = int(T.rainbow + 1); k-- && spare.length;) Object.assign(spare.pop(), { any: 1, c: -1 });
  for (let k = int(T.rails + 1); k-- && spare.length;) spare.pop().axis = int(2);
  for (let k = int(T.gold + 1); k-- && spare.length;) spare.pop().gold = 1;
  const plain = blocks.filter(b => !b.any && b.axis === undefined && !b.gold);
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
  for (let k = int(T.raftLocks + 1); k--;) pick(plain).lock = lock();
  return { w, h, walls, blocks, gates };
}

function check() {
  // 2x1-Floß, Bucht oben links, Fels rechts daneben
  const L = { w: 3, h: 2, walls: [2], blocks: [{ s: [[0, 0], [1, 0]], c: 0, p: 3 }], gates: [{ side: 0, at: 0, len: 2, c: 0 }] };
  assert.equal(solveAll(L, 100), 1);
  assert.equal(exitSide(L, [3], 0, 3), -1, 'nicht am Rand');
  assert.equal(solveAll({ ...L, gates: [{ ...L.gates[0], c: 1 }] }, 100), -1, 'falsche Farbe');
  assert.equal(solveAll({ ...L, gates: [{ ...L.gates[0], len: 1 }] }, 100), -1, 'zu schmal');
  assert.equal(solveAll({ ...L, gates: [{ ...L.gates[0], lock: 1 }] }, 100), -1, 'Bucht zu');
  assert.equal(solveAll({ ...L, blocks: [{ ...L.blocks[0], c: 5, any: 1 }] }, 100), 1, 'Regenbogen passt überall');
  assert.equal(solveAll({ ...L, blocks: [{ ...L.blocks[0], axis: 0 }] }, 100), -1, 'Schiene quer zum Tor');
  assert.equal(solveAll({ ...L, blocks: [{ ...L.blocks[0], axis: 1 }] }, 100), 1, 'Schiene längs zum Tor');
  assert.equal(shapeKey(L), shapeKey(mirror({ ...L, blocks: [{ ...L.blocks[0], c: 3 }], gates: [{ ...L.gates[0], c: 3 }] })), 'Spiegelbild in anderer Farbe');
  const levels = new Function(fs.readFileSync(OUT, 'utf8') + ';return LEVELS')();
  const seen = new Map(), todo = [];
  levels.forEach((tier, t) => {
    assert.equal(tier.length, TIERS[t].count);
    tier.forEach((l, i) => {
      const k = shapeKey(l), name = `Stufe ${t} Level ${i + 1}`;
      assert(!seen.has(k), `${name} ist doppelt mit ${seen.get(k)}`);
      seen.set(k, name); todo.push([l, name]);
    });
  });
  console.log('keine Doppelungen unter', seen.size, 'Leveln (auch nicht gespiegelt, gedreht oder umgefärbt)');
  let open = 0, played = 0;
  for (let n = 0, N = workers(); n < N; n++) {
    const part = todo.filter((_, k) => k % N === n), w = new Worker(__filename);
    if (!part.length) { w.terminate(); continue; }
    open++;
    w.on('error', e => { console.error(e.message); process.exit(1); });
    w.on('message', m => { played += m; w.terminate(); if (!--open) console.log('ok: alle', played, 'Level Zug für Zug durchgespielt'); });
    w.postMessage({ replay: part });
  }
}

// Kleine Änderung: Klotz versetzen, Farben tauschen oder Tor verschieben. null = passt nicht
function mutate(L) {
  const M = structuredClone(L), a = pick(M.blocks), b = pick(M.blocks), g = pick(M.gates), kind = int(4);
  if (kind < 2) {
    const [bw, bh] = dims(a);
    a.p = int(M.h - bh + 1) * M.w + int(M.w - bw + 1);
    const cells = M.blocks.flatMap(q => q.s.map(([x, y]) => q.p + y * M.w + x)).concat(M.walls);
    if (new Set(cells).size < cells.length) return null;
  } else if (kind === 2) {
    if (a.any || b.any || a.c === b.c) return null;
    [a.c, b.c] = [b.c, a.c];
  } else {
    g.side = int(4);
    g.at = int((g.side % 2 ? M.h : M.w) - g.len + 1);
    if (g.at < 0 || M.gates.some(q => q !== g && q.side === g.side && q.at < g.at + g.len && g.at < q.at + q.len)) return null;
  }
  return M;
}

// Lösbares Zufallslevel schrittweise schwerer machen, bis es in die Stufe passt
function climb(T) {
  const rate = L => { const m = solveAll(L, T.cap); return m < 0 ? -1 : m - L.blocks.length; };
  let L = candidate(T), extra = L ? rate(L) : -1;
  if (extra < 0) return null;
  const goal = T.min + int(Math.min(T.max, T.min + 6) - T.min + 1); // Ziel streuen, damit die Stufe ansteigt
  for (let k = 0; k < 80 && extra < goal; k++) {
    const M = mutate(L), e = M ? rate(M) : -1;
    if (e >= extra && e <= T.max) { L = M; extra = e; }
  }
  return extra >= T.min && extra <= T.max ? { L, extra } : null;
}

function chunk(t, start) {
  const T = TIERS[t], out = [];
  seed = start;
  while (out.length < CHUNK) {
    const found = climb(T);
    if (found) out.push(found);
  }
  return out;
}

if (!isMainThread) parentPort.on('message', m => {
  if (m.replay) { m.replay.forEach(([l, name]) => replay(l, name)); return parentPort.postMessage(m.replay.length); }
  parentPort.postMessage([...m, chunk(...m)]);
});
else if (process.argv[2] === 'check') check();
else {
  // Feste Startwerte je Paket: gleiches Ergebnis, egal wie viele Kerne rechnen
  const jobs = TIERS.flatMap((T, t) => Array.from({ length: T.count / CHUNK }, (_, k) => [t, 20261230 + t * 1e6 + k * 7919]));
  const tiers = TIERS.map(() => []);
  let open = jobs.length;
  for (let n = workers(); n--;) {
    const w = new Worker(__filename), feed = () => jobs.length ? w.postMessage(jobs.pop()) : w.terminate();
    w.on('error', e => { throw e; });
    w.on('message', ([t, start, out]) => {
      tiers[t].push(...out.map(o => ({ ...o, start })));
      console.log('Stufe', t, 'Paket fertig, noch', --open);
      if (!open) write(tiers);
      feed();
    });
    feed();
  }
}

function write(tiers) {
  fs.writeFileSync(OUT, '// Erzeugt mit gen.js: Leicht, Mittel, Schwer, Ultra\nconst LEVELS = [\n'
    + tiers.map(t => '[\n' + t.sort((a, b) => a.extra - b.extra || a.start - b.start).map(o => JSON.stringify(o.L)).join(',\n') + '\n]').join(',\n') + '\n];\n');
  tiers.forEach((t, i) => console.log('Stufe', i, t.length, 'Level, Rangierzüge', t[0].extra, 'bis', t[t.length - 1].extra));
}
