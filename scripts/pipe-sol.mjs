const N = 1,
  E = 2,
  S = 4,
  W = 8,
  ALL = N | E | S | W;
const BASE = {
  empty: 0,
  straight: E | W,
  corner: N | E,
  tee: N | E | W,
  cross: ALL,
  inlet: E,
  outlet: W,
};
function rot(mask, r) {
  let m = mask;
  for (let i = 0; i < (r % 4); i++)
    m = (((m & N ? E : 0) | (m & E ? S : 0) | (m & S ? W : 0) | (m & W ? N : 0)) >>> 0);
  return m;
}
function conn(k, r) {
  return rot(BASE[k], r);
}
function reaches(layout, rots, goal) {
  const size = layout.length;
  const lit = new Set(["0,0"]);
  const q = [[0, 0]];
  const d = [
    [-1, 0, N, S],
    [0, 1, E, W],
    [1, 0, S, N],
    [0, -1, W, E],
  ];
  while (q.length) {
    const [r, c] = q.shift();
    const here = conn(layout[r][c], rots[r][c]);
    for (const [dr, dc, ob, ib] of d) {
      const nr = r + dr,
        nc = c + dc;
      if (nr < 0 || nc < 0 || nr >= size || nc >= size) continue;
      if (!(here & ob)) continue;
      if (!(conn(layout[nr][nc], rots[nr][nc]) & ib)) continue;
      const k = nr + "," + nc;
      if (lit.has(k)) continue;
      lit.add(k);
      q.push([nr, nc]);
    }
  }
  return { ok: lit.has(goal), lit: [...lit] };
}

const L4 = [
  ["inlet", "straight", "corner", "empty"],
  ["empty", "empty", "straight", "corner"],
  ["tee", "straight", "tee", "straight"],
  ["corner", "straight", "corner", "outlet"],
];
function solve(layout, gr, gc) {
  const size = layout.length;
  const cells = [];
  for (let r = 0; r < size; r++)
    for (let c = 0; c < size; c++) {
      const k = layout[r][c];
      if (k !== "inlet" && k !== "outlet" && k !== "empty") cells.push([r, c]);
    }
  const goal = gr + "," + gc;
  function search(i, rots) {
    if (i === cells.length) {
      const r = reaches(layout, rots, goal);
      return r.ok ? rots.map((x) => x.slice()) : null;
    }
    const [r, c] = cells[i];
    for (let t = 0; t < 4; t++) {
      rots[r][c] = t;
      const h = search(i + 1, rots);
      if (h) return h;
    }
    return null;
  }
  return search(
    0,
    layout.map((row) => row.map(() => 0)).map((r) => [...r])
  );
}

const s4 = solve(L4, 3, 3);
console.log("L4", JSON.stringify(s4));
if (s4) console.log(reaches(L4, s4, "3,3"));

const L4b = [
  ["inlet", "straight", "corner", "empty"],
  ["empty", "empty", "straight", "empty"],
  ["empty", "empty", "straight", "empty"],
  ["empty", "empty", "corner", "outlet"],
];
const hand = [
  [0, 0, 2, 0],
  [0, 0, 1, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 0],
];
console.log("L4b hand", reaches(L4b, hand, "3,3"));
console.log("L4b brute", JSON.stringify(solve(L4b, 3, 3)));

const L5 = [
  ["inlet", "straight", "straight", "straight", "corner"],
  ["empty", "empty", "empty", "empty", "straight"],
  ["empty", "corner", "straight", "tee", "corner"],
  ["empty", "straight", "empty", "straight", "empty"],
  ["empty", "corner", "straight", "corner", "outlet"],
];
console.log("L5", JSON.stringify(solve(L5, 4, 4)));
