// Apartment tour page: the customer's wardrobe in the master bedroom of a fixed three-room flat.
// The apartment is view-only scenery from js/apartment/plan.js; the wardrobe comes from the draft
// design exactly as the editor draws it. Nothing here changes the design.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { APARTMENT, STOPS, WALL, fitWardrobe, stopAzimuth, wallSegments } from './apartment/plan.js';
import { ensureDraft } from './state/draft.js';
import { materialsFor } from './three/palette.js';
import { buildWardrobe } from './three/wardrobe.js';

const $ = (id) => document.getElementById(id);
const LOOK_RANGE = 0.7; // radians either side of a stop's view
const LOOK_STEP = 0.3;
const MOVE_MS = 1100;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- scene ----------
const stage = $('apt-stage');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe8ee);

const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 60);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = false;
controls.enableZoom = false;
controls.rotateSpeed = 0.5;

scene.add(new THREE.HemisphereLight(0xffffff, 0xcdb89c, 2.1));
const sun = new THREE.DirectionalLight(0xfff2e0, 1.6);
sun.position.set(14, 9, 4);
scene.add(sun);
for (const [x, z] of [[3, 2.5], [8.3, 2], [8.3, 5.8], [4.8, 6.3]]) {
  const lamp = new THREE.PointLight(0xfff1dc, 2.2, 6, 1.4);
  lamp.position.set(x, APARTMENT.ceiling - 0.2, z);
  scene.add(lamp);
}

const matte = (color, roughness = 0.85) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
const MATERIALS = {
  wall: matte(0xf4f0ea),
  floor: matte(0xc59f78, 0.7),
  ceiling: matte(0xfbfaf8),
  glass: new THREE.MeshStandardMaterial({ color: 0xcfe3ef, roughness: 0.1, transparent: true, opacity: 0.35 }),
  counter: matte(0xe9e5df, 0.5),
  wood: matte(0x9c7552, 0.7),
  fabric: matte(0x8c9aa3),
  linen: matte(0xefe9df),
  white: matte(0xffffff, 0.6),
};

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  scene.add(mesh);
  return mesh;
}

function buildApartment() {
  const { size, ceiling } = APARTMENT;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z), MATERIALS.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(size.x / 2, 0, size.z / 2);
  scene.add(floor);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(size.x, size.z), MATERIALS.ceiling);
  top.rotation.x = Math.PI / 2;
  top.position.set(size.x / 2, ceiling, size.z / 2);
  scene.add(top);

  for (const wall of APARTMENT.walls) {
    const [ax, az] = wall.from;
    const [bx, bz] = wall.to;
    const length = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / length;
    const dz = (bz - az) / length;
    const angle = -Math.atan2(dz, dx);
    const along = (d) => [ax + dx * d, az + dz * d];
    for (const part of wallSegments(wall, ceiling)) {
      const [cx, cz] = along((part.start + part.end) / 2);
      const mesh = box(part.end - part.start, part.top - part.bottom, WALL, MATERIALS.wall, cx, (part.top + part.bottom) / 2, cz);
      mesh.rotation.y = angle;
    }
    for (const o of wall.openings.filter((opening) => opening.bottom > 0)) {
      const [cx, cz] = along(o.at + o.width / 2);
      const pane = box(o.width, o.top - o.bottom, 0.02, MATERIALS.glass, cx, (o.top + o.bottom) / 2, cz);
      pane.rotation.y = angle;
    }
  }

  for (const f of APARTMENT.furniture) {
    const y0 = f.y0 ?? 0;
    box(f.x1 - f.x0, f.h, f.z1 - f.z0, MATERIALS[f.color], (f.x0 + f.x1) / 2, y0 + f.h / 2, (f.z0 + f.z1) / 2);
  }
}

function resize() {
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // Keep at least a 75 degree horizontal view, so a portrait phone still sees the whole wardrobe.
  const minVertical = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(37.5)) / camera.aspect);
  camera.fov = Math.min(100, Math.max(62, THREE.MathUtils.radToDeg(minVertical)));
  camera.updateProjectionMatrix();
}
const resizer = new ResizeObserver(resize);
resizer.observe(stage);

// ---------- tour stops ----------
let current = null;
let move = null; // { from, to, fromTarget, toTarget, started }

function lockView(stop) {
  const azimuth = stopAzimuth(stop);
  const distance = new THREE.Vector3(...stop.camera).distanceTo(new THREE.Vector3(...stop.target));
  Object.assign(controls, {
    minDistance: distance,
    maxDistance: distance,
    minAzimuthAngle: azimuth - LOOK_RANGE,
    maxAzimuthAngle: azimuth + LOOK_RANGE,
  });
  const polar = controls.getPolarAngle();
  controls.minPolarAngle = Math.max(0.2, polar - 0.35);
  controls.maxPolarAngle = Math.min(Math.PI - 0.2, polar + 0.35);
}

function unlockView() {
  Object.assign(controls, {
    minDistance: 0, maxDistance: Infinity, minAzimuthAngle: -Infinity, maxAzimuthAngle: Infinity,
    minPolarAngle: 0, maxPolarAngle: Math.PI,
  });
}

function goTo(id) {
  const stop = STOPS.find((s) => s.id === id);
  if (!stop) return;
  current = stop;
  for (const button of document.querySelectorAll('[data-stop]')) {
    button.setAttribute('aria-pressed', String(button.dataset.stop === id));
  }
  $('apt-status').textContent = `Now at: ${stop.label}.`;
  unlockView();
  const to = new THREE.Vector3(...stop.camera);
  const toTarget = new THREE.Vector3(...stop.target);
  if (reducedMotion) {
    camera.position.copy(to);
    controls.target.copy(toTarget);
    controls.update();
    lockView(stop);
    return;
  }
  controls.enabled = false;
  move = { from: camera.position.clone(), to, fromTarget: controls.target.clone(), toTarget, started: performance.now() };
}

function stepMove(now) {
  if (!move) return;
  const t = Math.min(1, (now - move.started) / MOVE_MS);
  const e = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
  camera.position.lerpVectors(move.from, move.to, e);
  controls.target.lerpVectors(move.fromTarget, move.toTarget, e);
  if (t === 1) {
    move = null;
    controls.update();
    lockView(current);
    controls.enabled = true;
  }
}

function look(direction) {
  if (!current || move) return;
  const azimuth = THREE.MathUtils.clamp(controls.getAzimuthalAngle() + direction * LOOK_STEP,
    controls.minAzimuthAngle, controls.maxAzimuthAngle);
  const offset = camera.position.clone().sub(controls.target);
  const spherical = new THREE.Spherical().setFromVector3(offset);
  spherical.theta = azimuth;
  camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
  controls.update();
}

$('apt-stops').innerHTML = STOPS.map((s) => `<button type="button" class="apt-btn" data-stop="${s.id}" aria-pressed="false">${s.label}</button>`).join('');
$('apt-stops').addEventListener('click', (event) => {
  const button = event.target.closest('[data-stop]');
  if (button) goTo(button.dataset.stop);
});
$('apt-left').addEventListener('click', () => look(1));
$('apt-right').addEventListener('click', () => look(-1));

// ---------- the wardrobe ----------
let movers = [];
let doorsOpen = false;
let doorT = 0;

function showNotice(html) {
  const notice = $('apt-notice');
  notice.innerHTML = html;
  notice.hidden = false;
}

function placeWardrobe(design) {
  const dims = Object.fromEntries(['width', 'height', 'depth'].map((k) => [k, Number(design.dimensions_mm[k])]));
  const fit = fitWardrobe(dims);
  if (!fit.fits) {
    const lines = fit.problems.map((p) => (p.field === 'width'
      ? `It is ${dims.width} mm wide; this wall is ${p.limitMm} mm. Make it ${p.overMm} mm narrower.`
      : `It is ${dims.height} mm tall; this ceiling is ${p.limitMm} mm. Make it ${p.overMm} mm lower.`));
    showNotice(`<strong>Your wardrobe does not fit this bedroom</strong>${lines.map((l) => `<span>${l}</span><br>`).join('')}<a href="configurator.html">Change the size</a>`);
    $('apt-doors').disabled = true;
    return;
  }
  const wardrobe = buildWardrobe(design, materialsFor(design));
  wardrobe.group.position.set(fit.position.x, fit.position.y, fit.position.z);
  scene.add(wardrobe.group);
  movers = wardrobe.movers.filter((m) => m.type === 'door');
}

$('apt-doors').addEventListener('click', (event) => {
  doorsOpen = !doorsOpen;
  event.currentTarget.setAttribute('aria-pressed', String(doorsOpen));
  event.currentTarget.textContent = doorsOpen ? 'Close doors' : 'Open doors';
  if (reducedMotion) doorT = Number(doorsOpen);
});

// ---------- run ----------
function frame(now) {
  stepMove(now);
  const target = Number(doorsOpen);
  if (doorT !== target) {
    doorT = Math.abs(target - doorT) < 0.01 ? target : doorT + (target - doorT) * 0.12;
  }
  movers.forEach((m) => m.apply(doorT));
  if (!move) controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

buildApartment();
camera.position.set(...STOPS[0].camera);
controls.target.set(...STOPS[0].target);
controls.update();
goTo(STOPS[0].id);
resize();
requestAnimationFrame(frame);

try {
  placeWardrobe(await ensureDraft());
} catch (error) {
  showNotice('<strong>Could not load your design</strong><span>The apartment is shown without it.</span><br><a href="configurator.html">Back to the configurator</a>');
  $('apt-doors').disabled = true;
}
