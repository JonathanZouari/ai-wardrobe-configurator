// Real-world materials from the CC0 texture sets in frontend/assets/textures (see assets/CREDITS.md).
// Geometry gets box-projected UVs in metres (uv.js), so a texture's repeat is 1 / its real size.
import * as THREE from 'three';

const BASE = new URL('../../assets/textures/', import.meta.url);
const loader = new THREE.TextureLoader();
const cache = new Map();

function texture(id, name, size, color) {
  const key = `${id}/${name}/${size}`;
  if (!cache.has(key)) {
    const t = loader.load(new URL(`${id}/${name}.jpg`, BASE).href);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1 / size, 1 / size);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    cache.set(key, t);
  }
  return cache.get(key);
}

// A standard material from texture set `id`, whose photo covers `size` metres.
// maps: which of diff (colour), nor (surface relief) and rough (shine) to use.
export function finish(id, size, { maps = ['diff', 'nor', 'rough'], normal = 1, ...options } = {}) {
  return new THREE.MeshStandardMaterial({
    envMapIntensity: 0.8,
    map: maps.includes('diff') ? texture(id, 'diff', size, true) : null,
    normalMap: maps.includes('nor') ? texture(id, 'nor', size, false) : null,
    normalScale: new THREE.Vector2(normal, normal),
    roughnessMap: maps.includes('rough') ? texture(id, 'rough', size, false) : null,
    ...options,
  });
}

// Vertical flutes for the "fluted" door front: a normal map drawn on a canvas, one flute per 25 mm.
let flutes = null;
export function flutedNormal() {
  if (flutes) return flutes;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 4;
  const ctx = canvas.getContext('2d');
  for (let x = 0; x < 64; x += 1) {
    const nx = Math.sin((x / 64) * Math.PI * 2) * 0.7;
    const nz = Math.sqrt(1 - nx * nx);
    ctx.fillStyle = `rgb(${Math.round((nx * 0.5 + 0.5) * 255)},128,${Math.round((nz * 0.5 + 0.5) * 255)})`;
    ctx.fillRect(x, 0, 1, 4);
  }
  flutes = new THREE.CanvasTexture(canvas);
  flutes.colorSpace = THREE.NoColorSpace;
  flutes.wrapS = THREE.RepeatWrapping;
  flutes.wrapT = THREE.RepeatWrapping;
  flutes.repeat.set(1 / 0.025, 1);
  return flutes;
}
