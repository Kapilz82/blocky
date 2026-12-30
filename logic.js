// Spielregeln + Löser. Läuft im Browser (global) und in Node (gen.js).
// Level: {w,h,walls:[zelle],blocks:[{s:[[x,y]..],c,p,lock?}],gates:[{side,at,len,c,lock?}]}
// Position p = y*w+x der linken oberen Ecke; -1 = Floß ist weg. side: 0 oben, 1 rechts, 2 unten, 3 links.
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

// Alle erreichbaren Positionen eines Floßes als Map: position -> vorherige Position
function reach(L, pos, i) {
  const seen = new Map();
  if (!movable(L, pos, i)) return seen;
  const o = occupied(L, pos, i), q = [pos[i]];
  seen.set(pos[i], -1);
  for (const p of q) for (const [dx, dy] of DIRS) {
    const x = p % L.w + dx, y = (p / L.w | 0) + dy, n = y * L.w + x;
    if (fits(L, o, L.blocks[i], x, y) && !seen.has(n)) { seen.set(n, p); q.push(n); }
  }
  return seen;
}

// Seite, über die Floß i von Position p aus hinausgleiten kann, sonst -1
function exitSide(L, pos, i, p) {
  if (!movable(L, pos, i)) return -1;
  const b = L.blocks[i], gone = goneCount(pos), px = p % L.w, py = p / L.w | 0;
  const bw = Math.max(...b.s.map(c => c[0])) + 1, bh = Math.max(...b.s.map(c => c[1])) + 1;
  const flush = [py === 0, px + bw === L.w, py + bh === L.h, px === 0];
  let o;
  for (const g of L.gates) {
    if (g.c !== b.c || (g.lock || 0) > gone || !flush[g.side]) continue;
    const from = g.side % 2 ? py : px, size = g.side % 2 ? bh : bw;
    if (from < g.at || from + size > g.at + g.len) continue;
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

// Kürzeste Zugfolge, bis irgendein Floß hinaus kann: [[floß, zielposition], ...]
// Das letzte Floß der Folge verlässt danach den Teich. null = nicht gefunden.
// Gierig ist hier vollständig: Züge sind umkehrbar, und ein Floß weniger schafft nur Platz.
// Deshalb kann man sich im Spiel auch nie festfahren (außer nach ungünstigem Umfärben).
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
function solveAll(L, cap) {
  let pos = L.blocks.map(b => b.p), moves = 0;
  while (pos.some(p => p >= 0)) {
    const m = solveNext(L, pos, cap);
    if (!m) return -1;
    moves += m.length;
    for (const [i, p] of m) pos[i] = p;
    pos[m[m.length - 1][0]] = -1;
  }
  return moves;
}

if (typeof module !== 'undefined') module.exports = { solveAll, solveNext, exitSide, reach, occupied, fits };
