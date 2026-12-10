// Small read-only 3D preview of a design, drawn with the editor's own wardrobe builder.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { buildWardrobe } from '../three/wardrobe.js';

const standard = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
// Same colours as the configurator (js/configurator.js).
const PALETTE = {
  carcass: { oak: standard(0xb58c65, 0.65, 0.05), walnut: standard(0x4e3a2e, 0.6, 0.05), linen: standard(0xdcd3c4, 0.85, 0.02) },
  doors: { cashmere: standard(0xe5ded4, 0.45, 0.04), fluted: standard(0xa9825b, 0.6, 0.05), umber: standard(0x3d332d, 0.7, 0.08) },
  handle: standard(0xce9e58, 0.32, 0.82),
  metal: standard(0xb8b2aa, 0.35, 0.4),
};

export function showPreview(host, design) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  host.replaceChildren(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'Design preview. Drag to turn.');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xf2ede6);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cbb8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 5, 4);
  scene.add(sun);
  const sel = design.material_selections ?? {};
  const wardrobe = buildWardrobe(design, {
    carcass: PALETTE.carcass[sel.carcass] ?? PALETTE.carcass.oak,
    door: PALETTE.doors[sel.doors] ?? PALETTE.doors.cashmere,
    handle: PALETTE.handle,
    metal: PALETTE.metal,
  });
  scene.add(wardrobe.group);
  const { width, height } = design.dimensions_mm;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  const distance = Math.max(width, height) / 1000 * 1.9;
  camera.position.set(distance * 0.55, height / 2000 + 0.3, distance);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, height / 2000, 0);
  controls.enablePan = false;
  const size = () => {
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(host);
  size();
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });
}
