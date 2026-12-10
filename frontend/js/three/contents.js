// What a wardrobe holds in the apartment tour: garments with hangers on each rail, folded stacks on shelves and
// shoes on free bay floors. Pure layout in design millimetres (same frame as components: origin
// front-bottom-left, z towards the back), so the result goes through toSceneBox like any part.
// Decoration only: never part of the design.

const SHOE_CLEARANCE = 250; // a bay floor is free if nothing starts lower than this above it
const STACK_ROOM = 240; // height kept free over a shelf that has a rail above it

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const left = (c) => c.position_mm.x;
const right = (c) => c.position_mm.x + c.size_mm.x;
const bottom = (c) => c.position_mm.y;
const top = (c) => c.position_mm.y + c.size_mm.y;
const overlaps = (c, x0, x1) => left(c) < x1 && right(c) > x0;
const item = (kind, x, y, z, w, h, d, tone) => ({ kind, tone, position_mm: { x, y, z }, size_mm: { x: w, y: h, z: d } });

export function contentsFor(design) {
  const rand = seeded(20261210);
  const parts = design.components;
  const solids = parts.filter((c) => c.type === 'shelf' || c.type === 'drawer' || c.type === 'panel');
  const out = [];

  for (const rail of parts.filter((c) => c.type === 'rail')) {
    const [x0, x1] = [left(rail), right(rail)];
    const under = solids.filter((c) => overlaps(c, x0, x1) && top(c) <= bottom(rail));
    const floor = under.reduce((best, c) => (top(c) > top(best) ? c : best), under[0]);
    if (!floor) continue;
    const reserve = floor.type === 'shelf' ? STACK_ROOM : 0;
    const hangTop = bottom(rail) - 30;
    const maxLength = hangTop - top(floor) - reserve - 20;
    if (maxLength < 300) continue;
    const depth = 420;
    const z = rail.position_mm.z + rail.size_mm.z / 2 - depth / 2;
    let x = x0 + 35;
    while (x + 50 < x1 - 35) {
      const thickness = 25 + rand() * 35;
      const length = Math.min(maxLength, 650 + rand() * 500);
      if (rand() < 0.12) {
        x += 60;
        continue;
      }
      out.push(item('garment', x, hangTop - length, z, thickness, length, depth, Math.floor(rand() * 8)));
      out.push(item('hanger', x + thickness / 2 - 4, hangTop, z + 20, 8, 14, depth - 40, 0));
      x += thickness + 12 + rand() * 18;
    }
  }

  for (const shelf of parts.filter((c) => c.type === 'shelf')) {
    const [x0, x1] = [left(shelf), right(shelf)];
    const above = parts.filter((c) => c !== shelf && overlaps(c, x0, x1) && bottom(c) >= top(shelf)
      && (c.type === 'shelf' || c.type === 'panel' || c.type === 'rail' || c.type === 'drawer'));
    const ceiling = Math.min(...above.map(bottom), top(shelf) + 400);
    const room = ceiling - top(shelf);
    if (room < 150) continue;
    const limit = Math.min(room - 40, STACK_ROOM - 20);
    const stacks = Math.min(2, Math.floor((x1 - x0 - 40) / 330));
    for (let s = 0; s < stacks; s += 1) {
      let y = top(shelf);
      const tone = Math.floor(rand() * 8);
      for (let layer = 0; layer < 6; layer += 1) {
        const h = 35 + rand() * 20;
        if (y + h > top(shelf) + limit) break;
        const w = 290 - rand() * 20;
        out.push(item('folded', x0 + 30 + s * 340 + rand() * 12, y, 70, w, h, 280, (tone + (rand() < 0.3 ? 1 : 0)) % 8));
        y += h;
      }
    }
  }

  const floor = design.layout?.interior_floor_mm;
  for (const bay of design.layout?.bays ?? []) {
    if (floor === undefined) break;
    const [x0, x1] = [bay.x_mm, bay.x_mm + bay.width_mm];
    const blocked = parts.some((c) => (c.type === 'shelf' || c.type === 'drawer') && overlaps(c, x0, x1) && bottom(c) < floor + SHOE_CLEARANCE);
    if (blocked) continue;
    let x = x0 + 40;
    while (x + 210 < x1 - 30) {
      const tone = Math.floor(rand() * 8);
      out.push(item('shoe', x, floor, 80, 90, 95, 260, tone), item('shoe', x + 110, floor, 80, 90, 95, 260, tone));
      x += 260;
    }
  }
  return out;
}
