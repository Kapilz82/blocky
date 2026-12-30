// Spielregeln + Löser. Läuft im Browser (global) und in Node (gen.js).
// Level: {w,h,walls:[zelle],blocks:[{s:[[x,y]..],c,p,lock?}],gates:[{side,at,len,c,lock?}]}
// Spezialklötze: any = passt durch jedes Tor, axis 0/1 = fährt nur waagerecht/senkrecht, gold = Münzen (nur Anzeige)
// Position p = y*w+x der linken oberen Ecke; -1 = Klotz ist weg. side: 0 oben, 1 rechts, 2 unten, 3 links.
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

const goneCount = pos => pos.filter(p => p < 0).length;

function occupied(L, pos, skip) {
  const o = new Uint8Array(L.w * L.h);
  for (const c of L.walls) o[c] = 1;
  L.blocks.forEach((b, i) => {
    if (i !== skip && pos[i] >= 0) for (const [x, y] of b.s) o[pos[i] + y * L.w + x] = 1;
  });
  return o;
}

function fits(L, o, b, x, y) {
  return b.s.every(([dx, dy]) => {
    const X = x + dx, Y = y + dy;
    return X >= 0 && Y >= 0 && X < L.w && Y < L.h && !o[Y * L.w + X];
  });
}

const movable = (L, pos, i) => pos[i] >= 0 && (L.blocks[i].lock || 0) <= goneCount(pos);

const SIZES = new WeakMap();
function size(b) { // [Breite, Höhe], gemerkt, weil der Löser das millionenfach braucht
  let z = SIZES.get(b.s);
  if (!z) SIZES.set(b.s, z = [Math.max(...b.s.map(c => c[0])) + 1, Math.max(...b.s.map(c => c[1])) + 1]);
  return z;
}

// Alle erreichbaren Positionen eines Klotzes als Map: position -> vorherige Position
function reach(L, pos, i) {
  const seen = new Map();
  if (!movable(L, pos, i)) return seen;
  const b = L.blocks[i], w = L.w, o = occupied(L, pos, i), q = [pos[i]], [bw, bh] = size(b);
  const cells = b.s.map(([x, y]) => y * w + x);
  seen.set(pos[i], -1);
  const go = (n, p) => {
    if (seen.has(n)) return;
    for (const c of cells) if (o[n + c]) return;
    seen.set(n, p); q.push(n);
  };
  for (const p of q) {
    const x = p % w, y = p / w | 0;
    if (b.axis !== 0) { if (y > 0) go(p - w, p); if (y + bh < L.h) go(p + w, p); }
    if (b.axis !== 1) { if (x > 0) go(p - 1, p); if (x + bw < w) go(p + 1, p); }
  }
  return seen;
}

// Seite, über die Klotz i von Position p aus hinausgleiten kann, sonst -1
function exitSide(L, pos, i, p) {
  if (!movable(L, pos, i)) return -1;
  const b = L.blocks[i], gone = goneCount(pos), px = p % L.w, py = p / L.w | 0;
  const [bw, bh] = size(b);
  const flush = [py === 0, px + bw === L.w, py + bh === L.h, px === 0];
  let o;
  for (const g of L.gates) {
    if ((g.c !== b.c && !b.any) || (g.lock || 0) > gone || !flush[g.side]) continue;
    if (b.axis === g.side % 2) continue; // Seiten 0/2 verlangen senkrechte, 1/3 waagerechte Fahrt
    const from = g.side % 2 ? py : px, span = g.side % 2 ? bh : bw;
    if (from < g.at || from + span > g.at + g.len) continue;
    o = o || occupied(L, pos, i);
    const [dx, dy] = DIRS[g.side];
    const free = b.s.every(([sx, sy]) => {
      for (let x = px + sx, y = py + sy; x >= 0 && y >= 0 && x < L.w && y < L.h; x += dx, y += dy)
        if (o[y * L.w + x]) return false;
      return true;
    });
    if (free) return g.side;
  }
  return -1;
}

// Kürzeste Zugfolge, bis irgendein Klotz hinaus kann: [[floß, zielposition], ...]
// Das letzte Klotz der Folge verlässt danach den Teich. null = nicht gefunden.
// Gierig ist hier vollständig: Züge sind umkehrbar, und ein Klotz weniger schafft nur Platz.
// Deshalb kann man sich im Spiel auch nie festfahren (der Farbtopf bietet nur Farben an, mit denen es lösbar bleibt).
function solveNext(L, start, cap) {
  const q = [{ pos: start, prev: null, move: null }], seen = new Set([start.join()]);
  const trace = (n, last) => {
    const out = [last];
    for (; n.move; n = n.prev) out.unshift(n.move);
    return out;
  };
  for (const n of q) {
    const all = n.pos.map((_, i) => [...reach(L, n.pos, i).keys()]);
    for (let i = 0; i < all.length; i++) for (const p of all[i])
      if (exitSide(L, n.pos, i, p) >= 0) return trace(n, [i, p]);
    for (let i = 0; i < all.length; i++) for (const p of all[i]) {
      if (q.length >= cap) break;
      const pos = n.pos.slice(); pos[i] = p;
      const k = pos.join();
      if (!seen.has(k)) { seen.add(k); q.push({ pos, prev: n, move: [i, p] }); }
    }
  }
  return null;
}

// Ganzes Level lösen; Rückgabe: Anzahl Züge oder -1
function solveAll(L, cap, start = L.blocks.map(b => b.p)) {
  let pos = start.slice(), moves = 0;
  while (pos.some(p => p >= 0)) {
    const m = solveNext(L, pos, cap);
    if (!m) return -1;
    moves += m.length;
    for (const [i, p] of m) pos[i] = p;
    pos[m[m.length - 1][0]] = -1;
  }
  return moves;
}

if (typeof module !== 'undefined') module.exports = { size, solveAll, solveNext, exitSide, reach, occupied, fits };
