// Run with: node --test frontend/tests/contents.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { contentsFor } from '../js/three/contents.js';
import { projectUVs } from '../js/three/uv.js';

const box = (type, id, x, y, z, w, h, d, params = {}) => ({ type, id, position_mm: { x, y, z }, size_mm: { x: w, y: h, z: d }, params });
// The default 3-bay hinged design from the API (2400 x 2400 x 600).
const design = {
  dimensions_mm: { width: 2400, height: 2400, depth: 600 },
  layout: { bays: [{ x_mm: 18, width_mm: 776 }, { x_mm: 812, width_mm: 776 }, { x_mm: 1606, width_mm: 776 }], interior_floor_mm: 98, interior_height_mm: 2284 },
  components: [
    box('panel', 'bottom', 18, 80, 20, 2364, 18, 580),
    box('panel', 'top', 18, 2382, 20, 2364, 18, 580),
    box('shelf', 'shelf-1', 18, 2082, 40, 776, 18, 552),
    box('shelf', 'shelf-2', 812, 2082, 40, 776, 18, 552),
    box('shelf', 'shelf-3', 1606, 2082, 40, 776, 18, 552),
    box('rail', 'rail-4', 18, 1997, 303, 776, 25, 25),
    box('rail', 'rail-5', 812, 1997, 303, 776, 25, 25),
    box('rail', 'rail-6', 1606, 1997, 303, 776, 25, 25),
    box('drawer', 'drawer-7', 21, 98, 40, 770, 197, 552, { travel_mm: 386 }),
    box('drawer', 'drawer-8', 21, 298, 40, 770, 197, 552, { travel_mm: 386 }),
    box('shelf', 'shelf-9', 18, 498, 40, 776, 18, 552),
  ],
};
const items = contentsFor(design);
const of = (kind) => items.filter((i) => i.kind === kind);
const right = (i) => i.position_mm.x + i.size_mm.x;
const top = (i) => i.position_mm.y + i.size_mm.y;

test('every rail gets garments, hanging inside its width and below it', () => {
  const garments = of('garment');
  for (const rail of design.components.filter((c) => c.type === 'rail')) {
    const mine = garments.filter((g) => g.position_mm.x >= rail.position_mm.x && right(g) <= rail.position_mm.x + rail.size_mm.x);
    assert.ok(mine.length >= 6, `${rail.id} has ${mine.length}`);
    for (const g of mine) assert.ok(top(g) <= rail.position_mm.y, `${rail.id} garment above the rail`);
  }
});

test('garments in the first bay stop above the shelf over the drawers', () => {
  const first = of('garment').filter((g) => right(g) <= 794);
  for (const g of first) assert.ok(g.position_mm.y >= 498 + 18 + 20, `bottom at ${g.position_mm.y}`);
});

test('folded stacks sit on shelves and fit under what is above them', () => {
  const stacks = of('folded');
  assert.ok(stacks.length > 0);
  for (const s of stacks) {
    const shelf = design.components.find((c) => c.type === 'shelf' && Math.abs(c.position_mm.y + c.size_mm.y - s.position_mm.y) < 0.5 + 400
      && s.position_mm.x >= c.position_mm.x && right(s) <= c.position_mm.x + c.size_mm.x && s.position_mm.y >= c.position_mm.y + c.size_mm.y);
    assert.ok(shelf, 'stack is not on a shelf');
  }
  const onTop = stacks.filter((s) => s.position_mm.y >= 2100);
  for (const s of onTop) assert.ok(top(s) <= 2382, 'stack goes through the top panel');
});

test('shoes stand on the floor only in bays without drawers', () => {
  const shoes = of('shoe');
  assert.ok(shoes.length > 0);
  for (const s of shoes) {
    assert.equal(s.position_mm.y, 98);
    assert.ok(s.position_mm.x >= 812, 'shoes in the drawer bay');
  }
});

test('the same design always gets the same contents', () => {
  assert.deepEqual(contentsFor(design), items);
});

test('a design with no rails or shelves gets no clothes', () => {
  const empty = { ...design, components: design.components.filter((c) => c.type === 'panel') };
  assert.deepEqual(contentsFor(empty).filter((i) => i.kind !== 'shoe'), []);
});

test('texture coordinates are box-projected in metres along each face', () => {
  // One vertex per face direction: +x face uses (z, y), +y face uses (x, z), +z face uses (x, y).
  const positions = [0.5, 1.2, -0.3, 0.4, 0.5, 0.2, 0.25, 0.75, 0.5];
  const normals = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const uvs = new Array(6).fill(0);
  projectUVs(positions, normals, uvs);
  assert.deepEqual(uvs.map((v) => Math.round(v * 1000) / 1000), [-0.3, 1.2, 0.4, 0.2, 0.25, 0.75]);
});

test('each garment hangs from a hanger that sits on the rail line', () => {
  const garments = of('garment');
  const hangers = of('hanger');
  assert.equal(hangers.length, garments.length);
  for (const h of hangers) assert.ok(top(h) <= 1997 && h.position_mm.y >= 1997 - 40);
});
