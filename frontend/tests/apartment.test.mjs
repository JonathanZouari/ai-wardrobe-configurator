// Run with: node --test frontend/tests/apartment.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';

import { APARTMENT, STOPS, fitWardrobe, stopAzimuth, wallSegments } from '../js/apartment/plan.js';

const dims = (width, height = 2400, depth = 600) => ({ width, height, depth });
const wall = APARTMENT.wardrobeWall;

test('the master bedroom wall is 3.4 m long and the ceiling 2.6 m high', () => {
  assert.equal(Math.round((wall.x1 - wall.x0) * 1000), 3400);
  assert.equal(APARTMENT.ceiling, 2.6);
});

test('a wardrobe that fits is centred on the wall with its back against it', () => {
  const fit = fitWardrobe(dims(2400, 2400, 600));
  assert.equal(fit.fits, true);
  assert.deepEqual(fit.problems, []);
  assert.ok(Math.abs(fit.position.x - (wall.x0 + wall.x1) / 2) < 1e-9);
  assert.ok(Math.abs(fit.position.z - (wall.z + 0.3)) < 1e-9);
  assert.equal(fit.position.y, 0);
});

test('a wardrobe exactly as wide as the wall still fits', () => {
  assert.equal(fitWardrobe(dims(3400)).fits, true);
});

test('a wardrobe wider than the wall does not fit and says by how much', () => {
  const fit = fitWardrobe(dims(3600));
  assert.equal(fit.fits, false);
  assert.equal(fit.problems.length, 1);
  assert.equal(fit.problems[0].field, 'width');
  assert.equal(fit.problems[0].overMm, 200);
});

test('a wardrobe taller than the ceiling does not fit', () => {
  const fit = fitWardrobe(dims(2400, 2800));
  assert.equal(fit.fits, false);
  assert.deepEqual(fit.problems.map((p) => [p.field, p.overMm]), [['height', 200]]);
});

test('both problems are reported together', () => {
  assert.deepEqual(fitWardrobe(dims(3600, 2700)).problems.map((p) => p.field), ['width', 'height']);
});

test('the deepest wardrobe still leaves a walkway before the bed', () => {
  const fit = fitWardrobe(dims(2400, 2400, 750));
  const front = fit.position.z + 0.375;
  assert.ok(APARTMENT.bed.z0 - front >= 0.7, `walkway ${APARTMENT.bed.z0 - front} m`);
});

test('a wall with an opening is split into the solid parts around it, and a header above it', () => {
  const parts = wallSegments({ from: [0, 0], to: [4, 0], openings: [{ at: 1, width: 1, top: 2.1 }] }, 2.6);
  const solid = parts.filter((p) => p.bottom === 0).map((p) => [p.start, p.end]);
  assert.deepEqual(solid, [[0, 1], [2, 4]]);
  const header = parts.find((p) => p.bottom === 2.1);
  assert.deepEqual([header.start, header.end, header.top], [1, 2, 2.6]);
});

test('a window keeps a sill below it', () => {
  const parts = wallSegments({ from: [0, 0], to: [3, 0], openings: [{ at: 1, width: 1, bottom: 0.9, top: 2.2 }] }, 2.6);
  assert.ok(parts.some((p) => p.start === 1 && p.end === 2 && p.bottom === 0 && p.top === 0.9));
});

test('every stop is inside the apartment and looks at a point in it', () => {
  assert.ok(STOPS.length >= 3);
  for (const stop of STOPS) {
    for (const [x, , z] of [stop.camera, stop.target]) {
      assert.ok(x > 0 && x < APARTMENT.size.x && z > 0 && z < APARTMENT.size.z, `${stop.id} at ${x},${z}`);
    }
    assert.ok(stop.label && stop.id);
  }
});

test('the last stop is in front of the wardrobe and looks at it', () => {
  const last = STOPS[STOPS.length - 1];
  const r = APARTMENT.room;
  assert.ok(last.camera[0] > r.x0 && last.camera[0] < r.x1 && last.camera[2] > r.z0 && last.camera[2] < r.z1);
  assert.ok(Math.abs(last.target[2] - wall.z) < 0.6);
});

test('the azimuth points from the target towards the camera', () => {
  assert.ok(Math.abs(stopAzimuth({ camera: [0, 1, 5], target: [0, 1, 0] })) < 1e-9);
  assert.ok(Math.abs(stopAzimuth({ camera: [5, 1, 0], target: [0, 1, 0] }) - Math.PI / 2) < 1e-9);
});
