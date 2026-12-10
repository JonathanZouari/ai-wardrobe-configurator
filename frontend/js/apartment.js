// Apartment tour page: the customer's wardrobe in the master bedroom of a fixed three-room flat.
// The apartment is view-only scenery from js/apartment/plan.js; the wardrobe comes from the draft
// design exactly as the editor draws it. Nothing here changes the design.
// Look: Japandi palette, CC0 textures (assets/CREDITS.md), a bright-room HDRI for light and
// reflections, morning sun through the bedroom window, soft contact shadows (GTAO).
// Moving: an opening fly-through to the wardrobe, tour stops, a click on the floor (walks there),
// a click on the wardrobe (goes to it), dragging (looks around), step/turn buttons and arrow keys.
import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';

import { buildCloset } from './apartment/closet.js';
import { pendant, place } from './apartment/furniture.js';
import { APARTMENT, STOPS, WALL, fitWardrobe, wallSegments } from './apartment/plan.js';
import { EYE, glideMs, lookAngles, shortestTurn, walkTarget } from './apartment/walk.js';
import { ensureDraft } from './state/draft.js';
import { finish } from './three/finishes.js';
import { materialsFor } from './three/palette.js';
import { worldUV } from './three/uv.js';
import { buildWardrobe } from './three/wardrobe.js';

const $ = (id) => document.getElementById(id);
const STOP_MS = 1300;
const INTRO_MS = 7500;
const STEP = 0.6;
const TURN = 0.25;
const DRAG = 0.0045;
const PITCH_LIMIT = 1.1;
const HOTSPOT_RANGE = 4.5;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- renderer, light and post-processing ----------
const stage = $('apt-stage');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfeaf2);

const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 200);
camera.rotation.order = 'YXZ';
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.domElement.tabIndex = 0;
renderer.domElement.setAttribute('aria-label', 'Apartment view. Arrow keys: up and down step, left and right turn.');
stage.appendChild(renderer.domElement);

const HDRI = new URL('../assets/hdri/', import.meta.url);
const pmrem = new THREE.PMREMGenerator(renderer);
new RGBELoader().load(new URL('small_empty_room_3.hdr', HDRI).href, (hdr) => {
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  hdr.dispose();
});
new RGBELoader().load(new URL('kloofendal_48d_partly_cloudy_puresky.hdr', HDRI).href, (sky) => {
  sky.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundIntensity = 0.9;
});

scene.add(new THREE.HemisphereLight(0xeef4ff, 0xdccbb2, 0.45));
// Morning sun, low in the east, through the master bedroom window.
const sun = new THREE.DirectionalLight(0xfff1de, 4.2);
sun.position.set(17, 6.5, 6.2);
sun.target.position.set(7.5, 0, 5.4);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
Object.assign(sun.shadow.camera, { near: 1, far: 30, left: -8, right: 8, top: 6, bottom: -6 });
scene.add(sun, sun.target);
// Soft daylight bounce in the living room (west windows) and the kitchen.
const fill = new THREE.DirectionalLight(0xf3f7ff, 0.9);
fill.position.set(-8, 6, 3);
fill.target.position.set(3, 0, 3);
scene.add(fill, fill.target);
for (const [x, z] of APARTMENT.lamps) {
  const lamp = new THREE.PointLight(0xffe7c8, 1.2, 6, 2);
  lamp.position.set(x, APARTMENT.ceiling - 0.5, z);
  scene.add(lamp);
}

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const ao = new GTAOPass(scene, camera, 1, 1);
ao.blendIntensity = 0.85;
ao.updateGtaoMaterial({ radius: 0.35, distanceExponent: 1.2, thickness: 1, scale: 1, samples: 16 });
composer.addPass(ao);
composer.addPass(new OutputPass());

// ---------- materials (Japandi: oatmeal, sand, light oak, walnut, black metal) ----------
const matte = (color, roughness = 0.85, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, envMapIntensity: 0.8, ...extra });
const M = {
  wall: finish('painted_plaster_wall', 2, { maps: ['nor', 'rough'], color: 0xefe7db, normal: 0.5 }),
  skirting: matte(0xf3ede4, 0.6),
  ceiling: matte(0xf8f5ef, 0.95, { shadowSide: THREE.DoubleSide }),
  floor: finish('laminate_floor_02', 1.7, { normal: 0.6 }),
  tiles: finish('long_white_tiles', 1.27, { normal: 0.7 }),
  glass: matte(0xe3f0f6, 0.05, { transparent: true, opacity: 0.18, envMapIntensity: 1 }),
  frame: matte(0x2a2723, 0.5),
  oak: finish('white_oak_veneer', 0.5, { normal: 0.4 }),
  walnut: finish('american_walnut_veneer', 1, { normal: 0.4 }),
  lacquer: matte(0xe6ddcf, 0.55),
  stone: finish('marble_01', 1.5, { maps: ['diff', 'rough'] }),
  steel: matte(0xcfd0cf, 0.3, { metalness: 0.75, envMapIntensity: 1 }),
  chrome: matte(0xe0e0e0, 0.15, { metalness: 1, envMapIntensity: 1 }),
  black: matte(0x2a2723, 0.6),
  screen: matte(0x121314, 0.15),
  fabric: finish('cotton_jersey', 0.26, { maps: ['nor', 'rough'], color: 0xd9cfc1, normal: 0.8 }),
  fabric2: finish('rough_linen', 0.27, { maps: ['nor', 'rough'], color: 0xb9a68e, normal: 0.8 }),
  accent: finish('rough_linen', 0.27, { maps: ['nor', 'rough'], color: 0x8a6a4e, normal: 0.8 }),
  linen: finish('rough_linen', 0.27, { maps: ['nor', 'rough'], color: 0xf1ece4, normal: 0.6 }),
  duvet: finish('rough_linen', 0.27, { maps: ['nor', 'rough'], color: 0xcdbfab, normal: 0.8 }),
  rug: finish('poly_wool_herringbone', 0.27, { maps: ['nor'], color: 0xd9cdb9, roughness: 1, normal: 1 }),
  ceramic: matte(0xf7f5f1, 0.15, { envMapIntensity: 0.9 }),
  water: matte(0xe6edf0, 0.1),
  mirror: matte(0xffffff, 0.03, { metalness: 1, envMapIntensity: 1.2 }),
  leaf: matte(0x5d7346, 0.7, { flatShading: true }),
  pot: matte(0xcfc4b4, 0.75),
  shade: matte(0xf3ebdf, 0.9, { emissive: 0xffe2b8, emissiveIntensity: 0.15, side: THREE.DoubleSide }),
  mat: matte(0xf5f1ea, 0.9),
  art: matte(0x9c8f7a, 0.9),
  ground: matte(0xc9cdbf, 1),
};

// ---------- the apartment ----------
const pickable = []; // meshes a click or a step can hit
const floors = new Set(); // meshes that count as floor for walking

function mesh(geometry, material, x, y, z, { shadow = true, pick = true } = {}) {
  const m = new THREE.Mesh(worldUV(geometry), material);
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
        for (const y of [o.bottom + 0.025, o.top - 0.025]) at(mid, o.width, 0.05, WALL + 0.02, y, M.frame, { shadow: false });
        for (const d of [o.at + 0.025, o.at + o.width - 0.025, mid]) at(d, 0.05, h, WALL + 0.02, (o.top + o.bottom) / 2, M.frame, { shadow: false });
        at(mid, o.width + 0.1, 0.03, WALL + 0.14, o.bottom - 0.015, M.oak, { shadow: false });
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
  composer.setSize(w, h);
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
let intro = null;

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

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2);

function stepGlide(now) {
  if (!glide) return;
  const t = Math.min(1, (now - glide.started) / glide.ms);
  const e = ease(t);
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

// ---------- opening fly-through: in at the front door, through the hall, up to the wardrobe ----------
const INTRO_PATH = new THREE.CatmullRomCurve3([
  [4.7, 1.6, 8.6], [4.7, 1.6, 7.0], [4.9, 1.6, 6.3], [6.0, 1.6, 6.3], [7.2, 1.55, 6.3], [8.3, 1.45, 6.7],
].map((p) => new THREE.Vector3(...p)));
const INTRO_LOOK = new THREE.CatmullRomCurve3([
  [4.6, 1.4, 3.0], [5.6, 1.4, 4.4], [8.0, 1.4, 6.0], [8.6, 1.3, 5.0], [8.3, 1.25, 4.4], [8.3, 1.2, 4.3],
].map((p) => new THREE.Vector3(...p)));

function startIntro() {
  if (reducedMotion) {
    goTo('wardrobe', true);
    return;
  }
  intro = { started: performance.now() };
  markStop(null);
  $('apt-skip').hidden = false;
  $('apt-status').textContent = 'Welcome in. Walking you to your wardrobe.';
}

function endIntro() {
  intro = null;
  $('apt-skip').hidden = true;
  goTo('wardrobe', true);
}

function stepIntro(now) {
  if (!intro) return;
  const t = Math.min(1, (now - intro.started) / INTRO_MS);
  const e = ease(t);
  camera.position.copy(INTRO_PATH.getPointAt(e));
  camera.lookAt(INTRO_LOOK.getPointAt(e));
  view.yaw = camera.rotation.y;
  view.pitch = camera.rotation.x;
  if (t === 1) endIntro();
}
$('apt-skip').addEventListener('click', endIntro);

// Moves a standing point away from any wall or furniture closer than ROOM metres around it.
const ROOM = 0.45;
const ray = new THREE.Raycaster();
const solids = () => pickable.filter((m) => !floors.has(m));
function keepClear(target) {
  const blockers = solids();
  for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ray.set(new THREE.Vector3(target.x, EYE, target.z), new THREE.Vector3(x, 0, z));
    ray.far = ROOM;
    const near = ray.intersectObjects(blockers, false)[0];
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
function clear(direction, distance) {
  const blockers = solids();
  for (const y of [EYE, 0.4]) {
    ray.set(new THREE.Vector3(camera.position.x, y, camera.position.z), direction);
    ray.far = distance + 0.3;
    if (ray.intersectObjects(blockers, false).length) return false;
  }
  return true;
}

function step(sign) {
  if (glide || intro) return;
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
  if (glide || intro) return;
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
  if (intro) return;
  press = { x: event.clientX, y: event.clientY, dragging: false };
  canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove', (event) => {
  if (intro) return;
  if (press) {
    if (!press.dragging && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 5) {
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
  const pressed = Boolean(press);
  press = null;
  if (wasDrag || !pressed || intro) return;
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
  if (!button) return;
  if (intro) endIntro();
  goTo(button.dataset.stop);
});
$('apt-left').addEventListener('click', () => turn(1));
$('apt-right').addEventListener('click', () => turn(-1));
$('apt-forward').addEventListener('click', () => step(1));
$('apt-back').addEventListener('click', () => step(-1));

// ---------- info points on the wardrobe ----------
// Every text comes from the customer's design; nothing is a made-up product claim.
let hotspots = [];
const hotLayer = $('apt-hotspots');
const pop = $('apt-pop');
let popFrom = null;

function closePop() {
  if (pop.hidden) return;
  pop.hidden = true;
  popFrom?.focus();
  popFrom = null;
}

function openPop(spot, button) {
  $('apt-pop-title').textContent = spot.title;
  $('apt-pop-text').textContent = spot.text;
  $('apt-pop-note').hidden = !spot.example;
  pop.hidden = false;
  const rect = button.getBoundingClientRect();
  const host = stage.getBoundingClientRect();
  pop.style.left = `${Math.min(host.width - 300, Math.max(12, rect.left - host.left + 24))}px`;
  pop.style.top = `${Math.min(host.height - 180, Math.max(12, rect.top - host.top - 10))}px`;
  popFrom = button;
  $('apt-pop-close').focus();
}
$('apt-pop-close').addEventListener('click', closePop);
document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closePop(); });

function makeHotspots(design, origin) {
  const { width, height, depth } = design.dimensions_mm;
  const [w, h, d] = [width / 1000, height / 1000, depth / 1000];
  const count = (type) => design.components.filter((c) => c.type === type).length;
  const doors = design.door_configuration ?? {};
  const example = String(design.catalog_version ?? '').startsWith('example');
  const sel = design.material_selections ?? {};
  const spots = [
    { title: 'Finishes', text: `Carcass in ${sel.carcass}, doors in ${sel.doors}.`, at: [-w / 2 + 0.45, h * 0.78, d / 2 + 0.03], example },
    { title: 'Doors', text: `${doors.count ?? count('door')} ${doors.mechanism ?? ''} doors across ${doors.bays ?? design.layout?.bays?.length ?? ''} bays.`.replace(/\s+/g, ' '), at: [0, h * 0.35, d / 2 + 0.03], example },
    { title: 'Inside', text: `${count('shelf')} shelves, ${count('rail')} hanging rails and ${count('drawer')} drawers. Open the doors to look inside.`, at: [w * 0.22, h * 0.6, d / 2 + 0.03], example },
    { title: 'Made to measure', text: `${width} × ${height} × ${depth} mm, built for this ${Math.round((APARTMENT.wardrobeWall.x1 - APARTMENT.wardrobeWall.x0) * 1000)} mm wall.`, at: [w / 2 - 0.18, h * 0.5, d / 2 + 0.03], example: false },
  ];
  hotLayer.replaceChildren();
  hotspots = spots.map((spot) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'apt-hot';
    button.setAttribute('aria-label', `About this wardrobe: ${spot.title}`);
    button.textContent = '+';
    button.addEventListener('click', () => openPop(spot, button));
    hotLayer.append(button);
    return { ...spot, button, world: new THREE.Vector3(...spot.at).add(origin) };
  });
}

const projected = new THREE.Vector3();
function placeHotspots() {
  const host = stage.getBoundingClientRect();
  for (const spot of hotspots) {
    const inFront = camera.position.z > spot.world.z;
    const near = camera.position.distanceTo(spot.world) < HOTSPOT_RANGE;
    projected.copy(spot.world).project(camera);
    const onScreen = projected.z < 1 && Math.abs(projected.x) < 0.95 && Math.abs(projected.y) < 0.9;
    const show = !intro && inFront && near && onScreen;
    spot.button.hidden = !show;
    if (show) {
      spot.button.style.left = `${((projected.x + 1) / 2) * host.width}px`;
      spot.button.style.top = `${((1 - projected.y) / 2) * host.height}px`;
    }
  }
}

// ---------- the wardrobe ----------
let movers = [];
let doorsOpen = false;
let doorT = 0;
let design = null;

function showNotice(html) {
  const notice = $('apt-notice');
  notice.innerHTML = html;
  notice.hidden = false;
}

function placeWardrobe(next) {
  design = next;
  const dims = Object.fromEntries(['width', 'height', 'depth'].map((k) => [k, Number(design.dimensions_mm[k])]));
  const fit = fitWardrobe(dims);
  if (!fit.fits) {
    const lines = fit.problems.map((p) => (p.field === 'width'
      ? `It is ${dims.width} mm wide; this wall is ${p.limitMm} mm. Make it ${p.overMm} mm narrower.`
      : `It is ${dims.height} mm tall; this ceiling is ${p.limitMm} mm. Make it ${p.overMm} mm lower.`));
    showNotice(`<strong>Your wardrobe does not fit this bedroom</strong>${lines.map((l) => `<span>${l}</span><br>`).join('')}<a href="configurator.html">Change the size</a>`);
    $('apt-doors').disabled = true;
    return false;
  }
  const wardrobe = buildWardrobe(design, materialsFor(design));
  wardrobe.group.add(buildCloset(design));
  const origin = new THREE.Vector3(fit.position.x, fit.position.y, fit.position.z);
  wardrobe.group.position.copy(origin);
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
  makeHotspots(design, origin);
  return true;
}

$('apt-doors').addEventListener('click', (event) => {
  doorsOpen = !doorsOpen;
  event.currentTarget.setAttribute('aria-pressed', String(doorsOpen));
  event.currentTarget.textContent = doorsOpen ? 'Close doors' : 'Open doors';
  if (reducedMotion) doorT = Number(doorsOpen);
});

// ---------- save a picture ----------
$('apt-save').addEventListener('click', () => {
  composer.render();
  const src = renderer.domElement;
  const out = document.createElement('canvas');
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const band = Math.round(out.height * 0.08);
  ctx.fillStyle = 'rgba(31, 26, 23, 0.62)';
  ctx.fillRect(0, out.height - band, out.width, band);
  ctx.fillStyle = '#fff';
  ctx.font = `600 ${Math.round(band * 0.36)}px Manrope, system-ui, sans-serif`;
  ctx.textBaseline = 'middle';
  const size = design ? `  ·  ${design.dimensions_mm.width} × ${design.dimensions_mm.height} × ${design.dimensions_mm.depth} mm` : '';
  ctx.fillText(`Atelier Joinery Studio${size}`, Math.round(band * 0.5), out.height - band / 2);
  out.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'my-wardrobe.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    $('apt-status').textContent = 'Picture saved as my-wardrobe.png.';
  }, 'image/png');
});

// ---------- run ----------
function frame(now) {
  stepIntro(now);
  stepGlide(now);
  const target = Number(doorsOpen);
  if (doorT !== target) {
    doorT = Math.abs(target - doorT) < 0.01 ? target : doorT + (target - doorT) * 0.12;
  }
  movers.forEach((m) => m.apply(doorT));
  placeHotspots();
  composer.render();
  requestAnimationFrame(frame);
}

buildApartment();
goTo(STOPS[0].id, true);
resize();
requestAnimationFrame(frame);

try {
  if (placeWardrobe(await ensureDraft())) startIntro();
} catch (error) {
  showNotice('<strong>Could not load your design</strong><span>The apartment is shown without it.</span><br><a href="configurator.html">Back to the configurator</a>');
  $('apt-doors').disabled = true;
}
