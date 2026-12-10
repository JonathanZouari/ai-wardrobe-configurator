// The fixed apartment for the tour: a typical 3-room flat (living room with kitchen, a child's
// room, a master bedroom, bathroom). Pure data and maths, no Three.js, so it can be unit-tested.
// Scene space in metres: x to the right, z towards the entrance (south), y up. The north outer
// wall is at z = 0. Walls are given by their centre line and are WALL thick.
export const WALL = 0.1;

const door = (at, width = 0.9) => ({ at, width, bottom: 0, top: 2.1 });
const window_ = (at, width, bottom = 0.9, top = 2.2) => ({ at, width, bottom, top });

export const APARTMENT = {
  size: { x: 10.1, z: 7.7 },
  ceiling: 2.6,
  // Master bedroom, inner faces of its walls.
  room: { x0: 6.6, x1: 10.0, z0: 4.0, z1: 7.6 },
  // The long wall the wardrobe stands against (inner face), 3.4 m.
  wardrobeWall: { x0: 6.6, x1: 10.0, z: 4.0 },
  bed: { x0: 7.5, x1: 9.1, z0: 5.6, z1: 7.6 },
  walls: [
    { from: [0, 0.05], to: [10.1, 0.05], openings: [window_(1.0, 1.2, 1.1), window_(7.8, 1.4)] },
    { from: [10.05, 0], to: [10.05, 7.7], openings: [window_(5.0, 1.4)] },
    { from: [0, 7.65], to: [10.1, 7.65], openings: [door(4.2, 1.0)] },
    { from: [0.05, 0], to: [0.05, 7.7], openings: [window_(1.2, 2.4, 0.5, 2.3)] },
    { from: [6.55, 3.95], to: [10.05, 3.95], openings: [] },
    { from: [6.55, 0], to: [6.55, 3.95], openings: [door(2.8)] },
    { from: [6.55, 3.95], to: [6.55, 7.7], openings: [door(1.9)] },
    { from: [0, 5.0], to: [3.0, 5.0], openings: [] },
    { from: [3.0, 5.0], to: [3.0, 7.7], openings: [door(0.3, 0.8)] },
  ],
  // Simple furniture as boxes: x0..x1, z0..z1, height h (from y0, default floor).
  furniture: [
    { name: 'kitchen counter', x0: 0.1, x1: 3.2, z0: 0.1, z1: 0.7, h: 0.9, color: 'counter' },
    { name: 'kitchen island', x0: 1.2, x1: 2.8, z0: 1.6, z1: 2.4, h: 0.9, color: 'counter' },
    { name: 'dining table', x0: 4.0, x1: 5.4, z0: 1.2, z1: 2.1, h: 0.75, color: 'wood' },
    { name: 'sofa', x0: 0.6, x1: 2.9, z0: 3.6, z1: 4.5, h: 0.8, color: 'fabric' },
    { name: 'coffee table', x0: 1.2, x1: 2.3, z0: 2.9, z1: 3.4, h: 0.4, color: 'wood' },
    { name: 'tv unit', x0: 3.6, x1: 4.2, z0: 2.9, z1: 4.6, h: 0.5, color: 'counter' },
    { name: 'child bed', x0: 8.9, x1: 9.95, z0: 0.2, z1: 2.2, h: 0.45, color: 'fabric' },
    { name: 'desk', x0: 6.7, x1: 8.0, z0: 0.1, z1: 0.7, h: 0.75, color: 'wood' },
    { name: 'bed', x0: 7.5, x1: 9.1, z0: 5.6, z1: 7.6, h: 0.5, color: 'linen' },
    { name: 'headboard', x0: 7.5, x1: 9.1, z0: 7.5, z1: 7.6, h: 1.1, color: 'fabric' },
    { name: 'pillows', x0: 7.65, x1: 8.95, z0: 7.05, z1: 7.45, h: 0.12, y0: 0.5, color: 'white' },
    { name: 'nightstand', x0: 7.0, x1: 7.45, z0: 7.15, z1: 7.6, h: 0.5, color: 'wood' },
    { name: 'nightstand', x0: 9.15, x1: 9.6, z0: 7.15, z1: 7.6, h: 0.5, color: 'wood' },
    { name: 'basin', x0: 0.3, x1: 1.2, z0: 5.1, z1: 5.6, h: 0.85, color: 'white' },
  ],
};

// Tour stops: camera and the point it looks at, at eye height. The last stop is the wardrobe.
export const STOPS = [
  { id: 'entrance', label: 'Entrance', camera: [4.7, 1.6, 7.2], target: [4.4, 1.3, 2.5] },
  { id: 'living', label: 'Living room', camera: [5.8, 1.6, 4.6], target: [1.8, 1.1, 2.0] },
  { id: 'door', label: 'Bedroom door', camera: [5.9, 1.6, 6.3], target: [8.3, 1.3, 4.8] },
  { id: 'bedroom', label: 'Master bedroom', camera: [9.75, 1.75, 7.35], target: [8.0, 0.9, 4.6] },
  { id: 'wardrobe', label: 'Your wardrobe', camera: [8.3, 1.45, 6.7], target: [8.3, 1.2, 4.3] },
];

// Where the wardrobe goes, or why it cannot: centred on the long wall, back against it.
export function fitWardrobe(dims) {
  const wall = APARTMENT.wardrobeWall;
  const wallMm = Math.round((wall.x1 - wall.x0) * 1000);
  const ceilingMm = Math.round(APARTMENT.ceiling * 1000);
  const problems = [];
  if (dims.width > wallMm) problems.push({ field: 'width', limitMm: wallMm, overMm: dims.width - wallMm });
  if (dims.height > ceilingMm) problems.push({ field: 'height', limitMm: ceilingMm, overMm: dims.height - ceilingMm });
  return {
    fits: problems.length === 0,
    problems,
    position: { x: (wall.x0 + wall.x1) / 2, y: 0, z: wall.z + dims.depth / 2000 },
  };
}

// Splits a wall into solid boxes around its openings. Positions are distances along the wall.
export function wallSegments(wall, height) {
  const [ax, az] = wall.from;
  const [bx, bz] = wall.to;
  const length = Math.hypot(bx - ax, bz - az);
  const openings = [...wall.openings].sort((a, b) => a.at - b.at);
  const parts = [];
  let cursor = 0;
  for (const o of openings) {
    if (o.at > cursor) parts.push({ start: cursor, end: o.at, bottom: 0, top: height });
    const end = o.at + o.width;
    if (o.bottom > 0) parts.push({ start: o.at, end, bottom: 0, top: o.bottom });
    if (o.top < height) parts.push({ start: o.at, end, bottom: o.top, top: height });
    cursor = end;
  }
  if (cursor < length) parts.push({ start: cursor, end: length, bottom: 0, top: height });
  return parts;
}

// The horizontal angle OrbitControls uses for a camera around its target.
export const stopAzimuth = (stop) => Math.atan2(stop.camera[0] - stop.target[0], stop.camera[2] - stop.target[2]);
