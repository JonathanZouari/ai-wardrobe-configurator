// Furniture for the apartment tour, built from simple shapes. Each builder works in a local frame:
// centred on its footprint, standing on the floor, front towards +z (for a bed, the foot end),
// W across, D deep. place() turns and moves it to the footprint given in plan.js.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { worldUV } from '../three/uv.js';

const TURN = { '+z': 0, '-z': Math.PI, '+x': Math.PI / 2, '-x': -Math.PI / 2 };

function add(group, geometry, material, x, y, z, shadow = true) {
  const mesh = new THREE.Mesh(worldUV(geometry), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = shadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const soft = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.002, h / 2 - 0.002, d / 2 - 0.002));
const rod = (r, h) => new THREE.CylinderGeometry(r, r, h, 16);

function legs(g, M, W, D, h, inset = 0.05, r = 0.018, material = M.black) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, rod(r, h), material, sx * (W / 2 - inset), h / 2, sz * (D / 2 - inset));
}

function chair(M) {
  const g = new THREE.Group();
  add(g, soft(0.44, 0.05, 0.44, 0.02), M.fabric2, 0, 0.46, 0);
  legs(g, M, 0.44, 0.44, 0.44, 0.04, 0.014, M.oak);
  add(g, soft(0.44, 0.38, 0.03, 0.012), M.oak, 0, 0.7, -0.2);
  return g;
}

const BUILD = {
  kitchen(W, D, H, M, item, cx) {
    const g = new THREE.Group();
    add(g, box(W, 0.1, D - 0.1), M.black, 0, 0.05, -0.05);
    add(g, box(W, H - 0.14, D - 0.05), M.lacquer, 0, 0.1 + (H - 0.14) / 2, -0.025);
    const n = Math.max(1, Math.round(W / 0.6));
    for (let i = 0; i < n; i += 1) {
      const x = -W / 2 + (W / n) * (i + 0.5);
      add(g, box(W / n - 0.006, H - 0.16, 0.02), M.lacquer, x, 0.1 + (H - 0.16) / 2, D / 2 - 0.04);
      add(g, rod(0.008, 0.3).rotateZ(Math.PI / 2), M.chrome, x, H - 0.12, D / 2 - 0.01);
    }
    add(g, box(W + 0.02, 0.04, D + 0.02), M.stone, 0, H - 0.02, 0);
    add(g, box(W, 0.2, 0.012), M.ceramic, 0, H + 0.1, -D / 2 + 0.006);
    add(g, box(0.5, 0.012, 0.38), M.steel, 1.6 - cx, H + 0.001, 0.02);
    add(g, rod(0.012, 0.3), M.chrome, 1.6 - cx, H + 0.15, -D / 2 + 0.08);
    add(g, rod(0.01, 0.16).rotateX(Math.PI / 2), M.chrome, 1.6 - cx, H + 0.29, -D / 2 + 0.15);
    add(g, box(0.6, 0.008, 0.5), M.screen, 2.7 - cx, H + 0.004, 0);
    for (const [a, b] of item.uppers ?? []) {
      const w = b - a;
      const m = Math.max(1, Math.round(w / 0.45));
      for (let i = 0; i < m; i += 1) {
        const x = a - cx + (w / m) * (i + 0.5);
        add(g, box(w / m - 0.006, 0.7, 0.34), M.lacquer, x, 1.85, -D / 2 + 0.17);
      }
    }
    return g;
  },
  fridge(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W, H, D, 0.02), M.steel, 0, H / 2, 0);
    add(g, box(W - 0.01, 0.008, 0.01), M.black, 0, 1.25, D / 2);
    for (const y of [0.85, 1.65]) add(g, rod(0.01, 0.4), M.chrome, W / 2 - 0.08, y, D / 2 + 0.03);
    return g;
  },
  dining(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W, 0.04, D, 0.01), M.oak, 0, H - 0.02, 0);
    legs(g, M, W, D, H - 0.04, 0.08, 0.022);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const c = chair(M);
        c.position.set(sx * W / 4, 0, sz * (D / 2 + 0.18));
        c.rotation.y = sz > 0 ? Math.PI : 0;
        g.add(c);
      }
    }
    add(g, rod(0.05, 0.18), M.ceramic, 0, H + 0.09, 0);
    return g;
  },
  rug(W, D, H, M) {
    const g = new THREE.Group();
    add(g, box(W, H, D), M.rug, 0, H / 2, 0, false);
    return g;
  },
  sofa(W, D, H, M, item, cx, seats = 3) {
    const g = new THREE.Group();
    legs(g, M, W - 0.1, D - 0.1, 0.1, 0.03, 0.02, M.walnut);
    add(g, soft(W, 0.22, D, 0.03), M.fabric, 0, 0.21, 0);
    const inner = W - 0.36;
    for (let i = 0; i < seats; i += 1) {
      add(g, soft(inner / seats - 0.01, 0.16, D - 0.26, 0.05), M.fabric, -inner / 2 + (inner / seats) * (i + 0.5), 0.39, 0.1);
      const back = add(g, soft(inner / seats - 0.01, 0.4, 0.18, 0.06), M.fabric, -inner / 2 + (inner / seats) * (i + 0.5), 0.62, -D / 2 + 0.2);
      back.rotation.x = -0.12;
    }
    add(g, soft(W, 0.55, 0.14, 0.04), M.fabric, 0, 0.5, -D / 2 + 0.07);
    for (const sx of [-1, 1]) add(g, soft(0.18, 0.56, D, 0.06), M.fabric, sx * (W / 2 - 0.09), 0.38, 0);
    if (seats > 1) {
      for (const sx of [-1, 1]) {
        const pillow = add(g, soft(0.4, 0.38, 0.12, 0.05), M.accent, sx * (inner / 2 - 0.25), 0.62, -D / 2 + 0.33);
        pillow.rotation.set(-0.25, sx * 0.15, sx * 0.08);
      }
    }
    return g;
  },
  armchair(W, D, H, M, item, cx) {
    return BUILD.sofa(W, D, H, { ...M, fabric: M.fabric2 }, item, cx, 1);
  },
  coffee(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W, 0.035, D, 0.012), M.oak, 0, H - 0.018, 0);
    legs(g, M, W, D, H - 0.035, 0.06, 0.012);
    add(g, box(0.26, 0.03, 0.2), M.accent, -0.2, H + 0.015, 0.02);
    add(g, box(0.24, 0.025, 0.18), M.ceramic, -0.2, H + 0.043, 0.02);
    add(g, rod(0.045, 0.14), M.walnut, 0.25, H + 0.07, -0.05);
    return g;
  },
  plant(W, D, H, M) {
    const g = new THREE.Group();
    const r = Math.min(W, D) * 0.38;
    add(g, new THREE.CylinderGeometry(r, r * 0.8, 0.36, 20), M.pot, 0, 0.18, 0);
    let s = 17;
    const rand = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 9; i += 1) {
      const y = 0.55 + rand() * (H - 0.7);
      const a = rand() * Math.PI * 2;
      const leaf = add(g, new THREE.IcosahedronGeometry(0.12 + rand() * 0.1, 0), M.leaf, Math.cos(a) * r * 0.8, y, Math.sin(a) * r * 0.8);
      leaf.scale.set(1, 0.7, 1.4);
      leaf.rotation.set(rand(), rand() * 3, rand());
    }
    add(g, rod(0.012, H - 0.4), M.walnut, 0, 0.36 + (H - 0.4) / 2, 0);
    return g;
  },
  bed(W, D, H, M) {
    const g = new THREE.Group();
    legs(g, M, W, D, 0.1, 0.05, 0.025, M.walnut);
    add(g, box(W, 0.2, D), M.walnut, 0, 0.2, 0);
    add(g, soft(W - 0.06, 0.2, D - 0.08, 0.05), M.linen, 0, 0.4, 0.02);
    add(g, soft(W + 0.02, 0.06, D * 0.68, 0.03), M.duvet, 0, 0.52, D * 0.16);
    add(g, soft(W + 0.03, 0.08, 0.3, 0.04), M.duvet, 0, 0.53, D * 0.16 - D * 0.34 + 0.05);
    const pillows = W > 1.2 ? [-W / 4, W / 4] : [0];
    for (const x of pillows) {
      const p = add(g, soft(Math.min(0.6, W * 0.42), 0.13, 0.36, 0.06), M.linen, x, 0.57, -D / 2 + 0.3);
      p.rotation.x = -0.2;
    }
    add(g, soft(W, 1.0, 0.1, 0.04), M.fabric2, 0, 0.6, -D / 2 + 0.05);
    return g;
  },
  nightstand(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W, H, D, 0.01), M.oak, 0, H / 2, 0);
    add(g, box(W - 0.04, 0.006, 0.01), M.walnut, 0, H - 0.17, D / 2);
    add(g, rod(0.008, 0.1).rotateZ(Math.PI / 2), M.chrome, 0, H - 0.09, D / 2 + 0.01);
    add(g, new THREE.CylinderGeometry(0.05, 0.07, 0.24, 18), M.ceramic, 0, H + 0.12, 0);
    add(g, new THREE.CylinderGeometry(0.12, 0.16, 0.2, 24, 1, true), M.shade, 0, H + 0.33, 0, false);
    return g;
  },
  picture(W, D, H, M, item) {
    const g = new THREE.Group();
    const y = (item.y0 ?? 1.3) + H / 2;
    add(g, box(W, H, 0.03), M.frame, 0, y, 0, false);
    add(g, box(W - 0.06, H - 0.06, 0.032), M.mat, 0, y, 0, false);
    add(g, box(W - 0.2, H - 0.2, 0.034), M.art, 0, y, 0, false);
    return g;
  },
  desk(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W, 0.03, D, 0.008), M.oak, 0, H - 0.015, 0);
    legs(g, M, W, D, H - 0.03, 0.04, 0.015, M.lacquer);
    add(g, box(0.55, 0.32, 0.02), M.screen, 0, H + 0.3, -D / 2 + 0.12);
    add(g, rod(0.015, 0.14), M.black, 0, H + 0.07, -D / 2 + 0.12);
    const c = chair(M);
    c.position.set(0, 0, D / 2 + 0.22);
    c.rotation.y = Math.PI;
    g.add(c);
    return g;
  },
  vanity(W, D, H, M) {
    const g = new THREE.Group();
    add(g, box(W, 0.45, D), M.oak, 0, H - 0.25, 0);
    add(g, soft(W + 0.02, 0.05, D + 0.02, 0.015), M.ceramic, 0, H, 0);
    add(g, rod(0.012, 0.22), M.chrome, 0, H + 0.11, -D / 2 + 0.08);
    add(g, box(W * 0.8, 0.75, 0.02), M.mirror, 0, 1.45, -D / 2 + 0.01, false);
    return g;
  },
  toilet(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W * 0.85, 0.4, D * 0.6, 0.08), M.ceramic, 0, 0.2, 0.06);
    add(g, soft(W * 0.95, 0.03, D * 0.65, 0.05), M.ceramic, 0, 0.415, 0.06);
    add(g, soft(W, 0.38, 0.16, 0.03), M.ceramic, 0, 0.6, -D / 2 + 0.08);
    return g;
  },
  bathtub(W, D, H, M) {
    const g = new THREE.Group();
    add(g, soft(W, H, D, 0.04), M.ceramic, 0, H / 2, 0);
    add(g, soft(W - 0.12, 0.02, D - 0.12, 0.05), M.water, 0, H - 0.005, 0, false);
    add(g, rod(0.012, 0.2), M.chrome, 0, H + 0.1, -D / 2 + 0.04);
    return g;
  },
};

// Builds one piece of furniture from plan.js and puts it on its footprint.
export function place(item, M) {
  const sideways = item.facing === '+x' || item.facing === '-x';
  const W = sideways ? item.z1 - item.z0 : item.x1 - item.x0;
  const D = sideways ? item.x1 - item.x0 : item.z1 - item.z0;
  const cx = (item.x0 + item.x1) / 2;
  const group = BUILD[item.kind](W, D, item.h, M, item, cx);
  group.rotation.y = TURN[item.facing];
  group.position.set(cx, 0, (item.z0 + item.z1) / 2);
  return group;
}

// A pendant lamp hanging from the ceiling at (x, z).
export function pendant(M, x, z, ceiling) {
  const g = new THREE.Group();
  add(g, rod(0.004, 0.3), M.black, 0, ceiling - 0.15, 0, false);
  add(g, new THREE.CylinderGeometry(0.06, 0.2, 0.18, 28, 1, true), M.shade, 0, ceiling - 0.39, 0, false);
  add(g, rod(0.06, 0.02), M.black, 0, ceiling - 0.01, 0, false);
  g.position.set(x, 0, z);
  return g;
}
