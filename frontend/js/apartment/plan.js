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
  // Furniture: footprint x0..x1, z0..z1 and height h. `facing` is the side its front looks to
  // (+z, -z, +x, -x); for a bed the front is the foot end. Drawn by js/apartment/furniture.js.
  furniture: [
    { kind: 'kitchen', x0: 0.1, x1: 3.2, z0: 0.1, z1: 0.7, h: 0.9, facing: '+z', uppers: [[0.1, 0.95], [2.25, 3.2]] },
    { kind: 'fridge', x0: 3.25, x1: 3.95, z0: 0.1, z1: 0.8, h: 2.0, facing: '+z' },
    { kind: 'dining', x0: 4.2, x1: 5.6, z0: 1.3, z1: 2.2, h: 0.75, facing: '+z' },
    { kind: 'rug', x0: 0.8, x1: 2.7, z0: 2.6, z1: 4.6, h: 0.012, facing: '+z' },
    { kind: 'sofa', x0: 0.6, x1: 2.9, z0: 3.95, z1: 4.85, h: 0.82, facing: '-z' },
    { kind: 'coffee', x0: 1.2, x1: 2.3, z0: 3.0, z1: 3.5, h: 0.4, facing: '+z' },
    { kind: 'armchair', x0: 3.3, x1: 4.1, z0: 3.0, z1: 3.8, h: 0.8, facing: '-x' },
    { kind: 'plant', x0: 0.15, x1: 0.55, z0: 4.35, z1: 4.75, h: 1.3, facing: '+z' },
    { kind: 'plant', x0: 5.9, x1: 6.3, z0: 0.2, z1: 0.6, h: 1.1, facing: '+z' },
    { kind: 'bed', x0: 8.9, x1: 9.95, z0: 0.2, z1: 2.2, h: 0.45, facing: '+z' },
    { kind: 'desk', x0: 6.7, x1: 8.0, z0: 0.1, z1: 0.7, h: 0.75, facing: '+z' },
    { kind: 'rug', x0: 7.1, x1: 9.5, z0: 5.2, z1: 7.3, h: 0.012, facing: '+z' },
    { kind: 'bed', x0: 7.5, x1: 9.1, z0: 5.6, z1: 7.6, h: 0.5, facing: '-z' },
    { kind: 'nightstand', x0: 7.0, x1: 7.45, z0: 7.15, z1: 7.6, h: 0.5, facing: '-z' },
    { kind: 'nightstand', x0: 9.15, x1: 9.6, z0: 7.15, z1: 7.6, h: 0.5, facing: '-z' },
    { kind: 'picture', x0: 7.9, x1: 8.7, z0: 7.57, z1: 7.6, h: 0.6, y0: 1.35, facing: '-z' },
    { kind: 'picture', x0: 0.1, x1: 0.13, z0: 4.0, z1: 4.9, h: 0.65, y0: 1.3, facing: '+x' },
    { kind: 'vanity', x0: 0.3, x1: 1.2, z0: 5.1, z1: 5.6, h: 0.85, facing: '+z' },
    { kind: 'toilet', x0: 1.5, x1: 1.9, z0: 5.1, z1: 5.75, h: 0.8, facing: '+z' },
    { kind: 'bathtub', x0: 0.1, x1: 0.85, z0: 6.0, z1: 7.55, h: 0.55, facing: '+x' },
  ],
  // Ceiling pendants (x, z); each is also a light.
  lamps: [[2.0, 2.3], [4.9, 1.75], [8.3, 2.0], [8.3, 6.9], [4.8, 6.3], [1.5, 6.3]],
  // The bathroom gets tiles instead of the wooden floor.
  tiled: { x0: 0, x1: 3.0, z0: 5.0, z1: 7.7 },
};

export const FURNITURE_KINDS = ['kitchen', 'fridge', 'dining', 'rug', 'sofa', 'coffee', 'armchair', 'plant', 'bed',
  'desk', 'nightstand', 'picture', 'vanity', 'toilet', 'bathtub'];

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
