// Draws the wardrobe's contents (js/three/contents.js) for the tour: soft garments, folded stacks
// and shoes in a calm Japandi palette. Added to the wardrobe group, so the doors hide them.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

import { contentsFor } from '../three/contents.js';
import { finish } from '../three/finishes.js';
import { toSceneBox } from '../three/geometry.js';
import { worldUV } from '../three/uv.js';

const TONES = [0xe9e2d6, 0xcbb89c, 0x7d7f5a, 0x2f3a4a, 0x3a3633, 0xf4f1ea, 0xa2593a, 0x5b6f86];

export function buildCloset(design) {
  const cloth = TONES.map((color) => finish('cotton_jersey', 0.26, { maps: ['nor', 'rough'], color, normal: 0.6 }));
  const leather = TONES.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 0.45 }));
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.5 });
  const group = new THREE.Group();
  for (const item of contentsFor(design)) {
    const { size: [w, h, d], center: [x, y, z] } = toSceneBox(item, design.dimensions_mm);
    const r = Math.min(item.kind === 'garment' ? 0.012 : 0.01, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001);
    const geometry = worldUV(new RoundedBoxGeometry(w, h, d, 2, r));
    const material = { shoe: leather[item.tone], hanger: wood }[item.kind] ?? cloth[item.tone];
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (item.kind === 'garment' || item.kind === 'hanger') mesh.rotation.y = ((item.tone % 3) - 1) * 0.06;
    group.add(mesh);
  }
  return group;
}
