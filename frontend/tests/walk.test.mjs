// Run with: node --test frontend/tests/walk.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { APARTMENT, FURNITURE_KINDS } from '../js/apartment/plan.js';
import { EYE, glideMs, insideApartment, lookAngles, shortestTurn, walkTarget } from '../js/apartment/walk.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, msg ?? `${a} != ${b}`);

test('looking straight ahead along -z is yaw 0 and pitch 0', () => {
  const { yaw, pitch } = lookAngles([0, 1.6, 5], [0, 1.6, 0]);
  near(yaw, 0);
  near(pitch, 0);
});

test('looking towards +x turns to the right (negative yaw) and down gives negative pitch', () => {
  const { yaw, pitch } = lookAngles([0, 1.6, 0], [3, 0.6, 0]);
  near(yaw, -Math.PI / 2);
  assert.ok(pitch < 0);
});

test('the shortest turn never goes the long way round', () => {
  near(shortestTurn(0.1, -0.1), -0.2);
  near(shortestTurn(3.0, -3.0), 2 * Math.PI - 6.0);
  near(shortestTurn(-3.0, 3.0), -(2 * Math.PI - 6.0));
});

test('a click on the floor walks there at eye height', () => {
  const to = walkTarget({ x: 2, y: 0, z: 3 });
  assert.deepEqual(to, { x: 2, y: EYE, z: 3 });
});

test('a click right next to an outer wall stops short of it', () => {
  const to = walkTarget({ x: 0.12, y: 0, z: 3 });
  assert.ok(to.x >= 0.35, `x ${to.x}`);
});

test('points outside the apartment are refused', () => {
  assert.equal(walkTarget({ x: -1, y: 0, z: 3 }), null);
  assert.equal(insideApartment({ x: 11, z: 3 }), false);
  assert.equal(insideApartment({ x: 5, z: 3 }), true);
});

test('longer walks take longer, within limits', () => {
  assert.ok(glideMs(0.5) < glideMs(4));
  assert.ok(glideMs(0) >= 400 && glideMs(100) <= 1800);
});

test('every piece of furniture is a known kind and stands inside the apartment', () => {
  for (const f of APARTMENT.furniture) {
    assert.ok(FURNITURE_KINDS.includes(f.kind), f.kind);
    assert.ok(f.x0 >= 0 && f.x1 <= APARTMENT.size.x && f.z0 >= 0 && f.z1 <= APARTMENT.size.z, f.kind);
    assert.ok(f.x1 > f.x0 && f.z1 > f.z0, f.kind);
  }
});

test('nothing stands in the wardrobe zone of the master bedroom', () => {
  const wall = APARTMENT.wardrobeWall;
  const zone = { x0: wall.x0, x1: wall.x1, z0: wall.z, z1: wall.z + 0.75 };
  for (const f of APARTMENT.furniture.filter((item) => item.kind !== 'rug' && item.kind !== 'picture')) {
    const overlaps = f.x0 < zone.x1 && f.x1 > zone.x0 && f.z0 < zone.z1 && f.z1 > zone.z0;
    assert.ok(!overlaps, `${f.kind} overlaps the wardrobe zone`);
  }
});
