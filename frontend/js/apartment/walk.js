// Walking around the apartment: pure maths for the tour camera, no Three.js, so it can be tested.
// The camera uses yaw (turn, 0 = looking along -z, positive turns left) and pitch (up positive).
import { APARTMENT, WALL } from './plan.js';

export const EYE = 1.6;
const MARGIN = 0.35; // how close the walker may get to an outer wall

export function lookAngles(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

// The signed angle to turn from a to b, the short way round.
export function shortestTurn(a, b) {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

export const insideApartment = (p) => p.x > 0 && p.x < APARTMENT.size.x && p.z > 0 && p.z < APARTMENT.size.z;

// Where the camera goes for a click on the floor at `point`, or null if the point is outside.
export function walkTarget(point) {
  if (!insideApartment(point)) return null;
  const lo = WALL + MARGIN - WALL / 2;
  const clamp = (v, max) => Math.min(max - lo, Math.max(lo, v));
  return { x: clamp(point.x, APARTMENT.size.x), y: EYE, z: clamp(point.z, APARTMENT.size.z) };
}

// How long a glide of `distance` metres takes.
export const glideMs = (distance) => Math.min(1800, 400 + distance * 350);
