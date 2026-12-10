// Apartment tour page: the customer's wardrobe in the master bedroom of a fixed three-room flat.
// The apartment is view-only scenery from js/apartment/plan.js; the wardrobe comes from the draft
// design exactly as the editor draws it. Nothing here changes the design.
// Moving: tour-stop buttons, a click on the floor (walks there), a click on the wardrobe (goes to
// it), dragging (looks around), and the arrow buttons or arrow keys (step and turn).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { pendant, place } from './apartment/furniture.js';
import { APARTMENT, STOPS, WALL, fitWardrobe, wallSegments } from './apartment/plan.js';
import { grain, planks, sky, tiles } from './apartment/textures.js';
import { EYE, glideMs, lookAngles, shortestTurn, walkTarget } from './apartment/walk.js';
import { ensureDraft } from './state/draft.js';
import { materialsFor } from './three/palette.js';
import { buildWardrobe } from './three/wardrobe.js';

const $ = (id) => document.getElementById(id);
const STOP_MS = 1300;
const STEP = 0.6;
const TURN = 0.25;
const DRAG = 0.0045;
const PITCH_LIMIT = 1.1;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- renderer and light ----------
const stage = $('apt-stage');
const scene = new THREE.Scene();
scene.background = sky();

const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 80);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Apartment view. Arrow keys: up and down step, left and right turn.');
stage.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

scene.add(new THREE.HemisphereLight(0xffffff, 0xe6d8c4, 0.6));
const sun = new THREE.DirectionalLight(0xfff0dc, 2.6);
sun.position.set(-6, 9, 7);
sun.target.position.set(5, 0, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { near: 1, far: 30, left: -9, right: 9, top: 9, bottom: -9 });
scene.add(sun, sun.target);
for (const [x, z] of APARTMENT.lamps) {
  const lamp = new THREE.PointLight(0xffe2bd, 3.2, 7, 2);
  lamp.position.set(x, APARTMENT.ceiling - 0.5, z);
  scene.add(lamp);
}

// ---------- materials ----------
const std = (options) => new THREE.MeshStandardMaterial({ envMapIntensity: 0.55, ...options });
const repeat = (texture, x, y) => { texture.repeat.set(x, y); return texture; };
const M = {
  wall: std({ color: 0xf3efe8, map: repeat(grain('#ffffff', 0.025, 5, 512), 2, 2), roughness: 0.92 }),
  skirting: std({ color: 0xffffff, roughness: 0.5 }),
  ceiling: std({ color: 0xfbfaf7, roughness: 0.95, shadowSide: THREE.DoubleSide }),
  floor: std({ map: repeat(planks(), APARTMENT.size.x / 1.6, APARTMENT.size.z / 1.6), roughness: 0.62 }),
  tiles: std({ map: repeat(tiles(), 2.5, 2.25), roughness: 0.3 }),
  glass: std({ color: 0xdfeef6, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.22, envMapIntensity: 1 }),
  frame: std({ color: 0x2b2622, roughness: 0.5 }),
  oak: std({ map: repeat(planks([196, 154, 110]), 0.6, 0.6), roughness: 0.55 }),
  walnut: std({ color: 0x5a3f2c, roughness: 0.55 }),
  lacquer: std({ color: 0xf2f0ec, roughness: 0.32 }),
  stone: std({ color: 0x3b3a38, roughness: 0.3 }),
  steel: std({ color: 0xc9ccce, metalness: 0.75, roughness: 0.3, envMapIntensity: 1 }),
  chrome: std({ color: 0xe0e0e0, metalness: 1, roughness: 0.15, envMapIntensity: 1 }),
  black: std({ color: 0x222222, roughness: 0.5 }),
  screen: std({ color: 0x111214, roughness: 0.15 }),
  fabric: std({ map: grain('#8e9aa1', 0.22, 21), roughness: 0.95 }),
  fabric2: std({ map: grain('#cbbca7', 0.22, 23), roughness: 0.95 }),
  accent: std({ map: grain('#b5653a', 0.2, 25), roughness: 0.9 }),
  linen: std({ color: 0xf3efe8, roughness: 0.9 }),
  duvet: std({ map: grain('#d9d2c6', 0.18, 27), roughness: 0.92 }),
  rug: std({ map: grain('#cfc2ad', 0.3, 29), roughness: 1 }),
  ceramic: std({ color: 0xfafafa, roughness: 0.12, envMapIntensity: 0.9 }),
  water: std({ color: 0xe6edf0, roughness: 0.1 }),
  mirror: std({ color: 0xffffff, metalness: 1, roughness: 0.03, envMapIntensity: 1.2 }),
  leaf: std({ color: 0x4f7a3a, roughness: 0.7, flatShading: true }),
  pot: std({ color: 0xb0633c, roughness: 0.8 }),
  shade: std({ color: 0xf5ead8, emissive: 0xffd9a0, emissiveIntensity: 0.6, roughness: 0.9, side: THREE.DoubleSide }),
  mat: std({ color: 0xf7f4ee, roughness: 0.9 }),
  art: std({ color: 0x7f9a90, roughness: 0.9 }),
  ground: std({ color: 0xc9cdbf, roughness: 1 }),
};

// ---------- the apartment ----------
const pickable = []; // meshes a click or a step can hit
const floors = new Set(); // meshes that count as floor for walking

function mesh(geometry, material, x, y, z, { shadow = true, pick = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  scene.add(m);
  if (pick) pickable.push(m);
  return m;
}

function plane(w, d, material, x, y, z, facingDown = false) {
  const m = mesh(new THREE.PlaneGeometry(w, d), material, x, y, z, { shadow: facingDown });
  m.rotation.x = facingDown ? Math.PI / 2 : -Math.PI / 2;
  return m;
}

function buildApartment() {
  const { size, ceiling, tiled } = APARTMENT;
  const ground = plane(80, 80, M.ground, size.x / 2, -0.02, size.z / 2);
  ground.castShadow = false;
  floors.add(plane(size.x, size.z, M.floor, size.x / 2, 0, size.z / 2));
  floors.add(plane(tiled.x1 - tiled.x0, tiled.z1 - tiled.z0, M.tiles, (tiled.x0 + tiled.x1) / 2, 0.003, (tiled.z0 + tiled.z1) / 2));
  plane(size.x, size.z, M.ceiling, size.x / 2, ceiling, size.z / 2, true);

  for (const wall of APARTMENT.walls) {
    const [ax, az] = wall.from;
    const [bx, bz] = wall.to;
    const length = Math.hypot(bx - ax, bz - az);
    const dx = (bx - ax) / length;
    const dz = (bz - az) / length;
    const angle = -Math.atan2(dz, dx);
    const at = (d, w, h, depth, y, material, opts) => {
      const m = mesh(new THREE.BoxGeometry(w, h, depth), material, ax + dx * d, y, az + dz * d, opts);
      m.rotation.y = angle;
      return m;
    };
    for (const part of wallSegments(wall, ceiling)) {
      const len = part.end - part.start;
      const mid = (part.start + part.end) / 2;
      at(mid, len, part.top - part.bottom, WALL, (part.top + part.bottom) / 2, M.wall);
      if (part.bottom === 0) at(mid, len, 0.08, WALL + 0.024, 0.04, M.skirting, { shadow: false });
    }
    for (const o of wall.openings) {
      const h = o.top - o.bottom;
      const mid = o.at + o.width / 2;
      if (o.bottom === 0) {
        for (const d of [o.at + 0.02, o.at + o.width - 0.02]) at(d, 0.04, o.top, WALL + 0.03, o.top / 2, M.skirting, { shadow: false });
        at(mid, o.width + 0.04, 0.05, WALL + 0.03, o.top + 0.025, M.skirting, { shadow: false });
      } else {
        at(mid, o.width, h, 0.012, (o.top + o.bottom) / 2, M.glass, { shadow: false });
        for (const y of [o.bottom + 0.025, o.top - 0.025]) at(mid, o.width, 0.05, WALL + 0.02, y, M.skirting, { shadow: false });
        for (const d of [o.at + 0.025, o.at + o.width - 0.025, mid]) at(d, 0.05, h, WALL + 0.02, (o.top + o.bottom) / 2, M.skirting, { shadow: false });
        at(mid, o.width + 0.1, 0.03, WALL + 0.14, o.bottom - 0.015, M.skirting, { shadow: false });
      }
    }
  }

  for (const item of APARTMENT.furniture) {
    const group = place(item, M);
    scene.add(group);
    group.traverse((child) => {
      if (!child.isMesh) return;
      pickable.push(child);
      if (item.kind === 'rug') floors.add(child);
    });
  }
  for (const [x, z] of APARTMENT.lamps) scene.add(pendant(M, x, z, APARTMENT.ceiling));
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

// ---------- walking ----------
const view = { yaw: 0, pitch: 0 };
let glide = null;

function applyView() {
  camera.rotation.set(view.pitch, view.yaw, 0);
}

function glideTo(position, yaw, pitch, ms) {
  if (reducedMotion || ms === 0) {
    camera.position.copy(position);
    Object.assign(view, { yaw, pitch });
    applyView();
    glide = null;
    return;
  }
  glide = {
    from: camera.position.clone(), to: position.clone(),
    yaw0: view.yaw, turn: shortestTurn(view.yaw, yaw), pitch0: view.pitch, pitch1: pitch,
    started: performance.now(), ms,
  };
}

function stepGlide(now) {
  if (!glide) return;
  const t = Math.min(1, (now - glide.started) / glide.ms);
  const e = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
  camera.position.lerpVectors(glide.from, glide.to, e);
  view.yaw = glide.yaw0 + glide.turn * e;
  view.pitch = glide.pitch0 + (glide.pitch1 - glide.pitch0) * e;
  applyView();
  if (t === 1) glide = null;
}

function markStop(id) {
  for (const button of document.querySelectorAll('[data-stop]')) {
    button.setAttribute('aria-pressed', String(button.dataset.stop === id));
  }
}

function goTo(id, instant = false) {
  const stop = STOPS.find((s) => s.id === id);
  if (!stop) return;
  markStop(id);
  $('apt-status').textContent = `Now at: ${stop.label}.`;
  const { yaw, pitch } = lookAngles(stop.camera, stop.target);
  glideTo(new THREE.Vector3(...stop.camera), yaw, pitch, instant ? 0 : STOP_MS);
}

// Moves a standing point away from any wall or furniture closer than ROOM metres around it.
const ROOM = 0.45;
function keepClear(target) {
  const solid = pickable.filter((m) => !floors.has(m));
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ray.set(new THREE.Vector3(target.x, EYE, target.z), new THREE.Vector3(x, 0, z));
    ray.far = ROOM;
    const near = ray.intersectObjects(solid, false)[0];
    if (near) target.add(new THREE.Vector3(-x, 0, -z).multiplyScalar(ROOM - near.distance));
  }
  return target;
}

function walkTo(point) {
  const to = walkTarget(point);
  if (!to) return;
  const target = keepClear(new THREE.Vector3(to.x, to.y, to.z));
  const distance = target.distanceTo(camera.position);
  const yaw = distance > 0.3 ? lookAngles(camera.position.toArray(), [to.x, EYE, to.z]).yaw : view.yaw;
  markStop(null);
  $('apt-status').textContent = 'Walking. Click the floor to keep going, or drag to look around.';
  glideTo(target, yaw, -0.08, glideMs(distance));
}

// Is the way clear for `distance` metres along the horizontal direction? Checks at eye and knee height.
const ray = new THREE.Raycaster();
function clear(direction, distance) {
  for (const y of [EYE, 0.4]) {
    ray.set(new THREE.Vector3(camera.position.x, y, camera.position.z), direction);
    ray.far = distance + 0.3;
    if (ray.intersectObjects(pickable.filter((m) => !floors.has(m)), false).length) return false;
  }
  return true;
}

function step(sign) {
  if (glide) return;
  const direction = new THREE.Vector3(-Math.sin(view.yaw) * sign, 0, -Math.cos(view.yaw) * sign);
  if (!clear(direction, STEP)) {
    $('apt-status').textContent = 'Something is in the way.';
    return;
  }
  markStop(null);
  const to = camera.position.clone().addScaledVector(direction, STEP);
  const point = walkTarget({ x: to.x, y: 0, z: to.z });
  if (point) glideTo(new THREE.Vector3(point.x, EYE, point.z), view.yaw, view.pitch, 350);
}

function turn(sign) {
  if (glide) return;
  glideTo(camera.position, view.yaw + sign * TURN, view.pitch, 250);
}

// ---------- mouse and touch ----------
const marker = new THREE.Mesh(
  new THREE.RingGeometry(0.15, 0.21, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
);
marker.visible = false;
scene.add(marker);

let wardrobeMeshes = new Set();
const pointer = new THREE.Vector2();

function hit(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(pointer, camera);
  ray.far = 40;
  const first = ray.intersectObjects(pickable, false)[0];
  if (!first) return null;
  if (wardrobeMeshes.has(first.object)) return { wardrobe: true };
  if (floors.has(first.object)) return { floor: first.point };
  return null;
}

let press = null;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', (event) => {
  press = { x: event.clientX, y: event.clientY, dragging: false };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (press) {
    const dx = event.clientX - press.x;
    const dy = event.clientY - press.y;
    if (!press.dragging && Math.hypot(dx, dy) > 5) {
      press.dragging = true;
      glide = null;
      marker.visible = false;
    }
    if (press.dragging) {
      view.yaw += (event.clientX - (press.lastX ?? press.x)) * DRAG;
      view.pitch = THREE.MathUtils.clamp(view.pitch + (event.clientY - (press.lastY ?? press.y)) * DRAG, -PITCH_LIMIT, PITCH_LIMIT);
      press.lastX = event.clientX;
      press.lastY = event.clientY;
      applyView();
    }
    return;
  }
  const target = hit(event);
  marker.visible = Boolean(target?.floor && walkTarget(target.floor));
  if (marker.visible) marker.position.set(target.floor.x, target.floor.y + 0.015, target.floor.z);
  canvas.style.cursor = target ? 'pointer' : 'grab';
});
canvas.addEventListener('pointerup', (event) => {
  const wasDrag = press?.dragging;
  press = null;
  if (wasDrag) return;
  const target = hit(event);
  if (target?.wardrobe) goTo('wardrobe');
  else if (target?.floor) walkTo(target.floor);
});
canvas.addEventListener('pointerleave', () => { marker.visible = false; });
canvas.addEventListener('keydown', (event) => {
  const keys = { ArrowUp: () => step(1), ArrowDown: () => step(-1), ArrowLeft: () => turn(1), ArrowRight: () => turn(-1) };
  if (keys[event.key]) {
    event.preventDefault();
    keys[event.key]();
  }
});

$('apt-stops').innerHTML = STOPS.map((s) => `<button type="button" class="apt-btn" data-stop="${s.id}" aria-pressed="false">${s.label}</button>`).join('');
$('apt-stops').addEventListener('click', (event) => {
  const button = event.target.closest('[data-stop]');
  if (button) goTo(button.dataset.stop);
});
$('apt-left').addEventListener('click', () => turn(1));
$('apt-right').addEventListener('click', () => turn(-1));
$('apt-forward').addEventListener('click', () => step(1));
$('apt-back').addEventListener('click', () => step(-1));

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
  const parts = [];
  wardrobe.group.traverse((child) => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    parts.push(child);
  });
  pickable.push(...parts);
  wardrobeMeshes = new Set(parts);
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
  stepGlide(now);
  const target = Number(doorsOpen);
  if (doorT !== target) {
    doorT = Math.abs(target - doorT) < 0.01 ? target : doorT + (target - doorT) * 0.12;
  }
  movers.forEach((m) => m.apply(doorT));
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

buildApartment();
goTo(STOPS[0].id, true);
resize();
requestAnimationFrame(frame);

try {
  placeWardrobe(await ensureDraft());
} catch (error) {
  showNotice('<strong>Could not load your design</strong><span>The apartment is shown without it.</span><br><a href="configurator.html">Back to the configurator</a>');
  $('apt-doors').disabled = true;
}
