// Textures drawn on canvases at load, so the tour needs no image files.
import * as THREE from 'three';

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function canvasTexture(size, draw, repeat = [1, 1]) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(...repeat);
  texture.anisotropy = 8;
  return texture;
}

// Oak planks: 8 rows across the tile, staggered joints, fine grain. One tile covers 1.6 m.
export function planks(rgb = [184, 140, 98]) {
  return canvasTexture(1024, (ctx, size) => {
    const rand = seeded(7);
    const rows = 8;
    const rowH = size / rows;
    for (let r = 0; r < rows; r += 1) {
      let x = -rand() * size * 0.5;
      while (x < size) {
        const length = size * (0.35 + rand() * 0.45);
        const shade = 0.86 + rand() * 0.22;
        ctx.fillStyle = `rgb(${rgb.map((c) => Math.round(c * shade)).join(',')})`;
        ctx.fillRect(x, r * rowH, length, rowH);
        for (let g = 0; g < 14; g += 1) {
          const y = r * rowH + rand() * rowH;
          ctx.strokeStyle = `rgba(70, 45, 25, ${0.04 + rand() * 0.07})`;
          ctx.lineWidth = 0.6 + rand() * 1.4;
          ctx.beginPath();
          ctx.moveTo(x, y);
          for (let t = 0; t <= 8; t += 1) ctx.lineTo(x + (length * t) / 8, y + Math.sin(t * 0.9 + g) * rand() * 3);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(50, 30, 15, 0.45)';
        ctx.fillRect(x, r * rowH, 2, rowH);
        x += length;
      }
      ctx.fillStyle = 'rgba(50, 30, 15, 0.5)';
      ctx.fillRect(0, r * rowH, size, 2);
    }
  });
}

// Light grey ceramic tiles with grout. One tile of the texture covers 1.2 m (4 x 4 tiles).
export function tiles() {
  return canvasTexture(512, (ctx, size) => {
    const rand = seeded(3);
    ctx.fillStyle = '#b9b6b1';
    ctx.fillRect(0, 0, size, size);
    const n = 4;
    const step = size / n;
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        const v = 226 + Math.round(rand() * 12);
        ctx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
        ctx.fillRect(i * step + 3, j * step + 3, step - 6, step - 6);
      }
    }
  });
}

// Fine noise for plaster and fabric, so large flat areas do not look like plastic.
export function grain(base, amount, seed = 11, size = 256) {
  return canvasTexture(size, (ctx, s) => {
    const rand = seeded(seed);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < s * s * 0.5; i += 1) {
      const v = rand() < 0.5 ? 0 : 255;
      ctx.fillStyle = `rgba(${v},${v},${v},${rand() * amount})`;
      ctx.fillRect(rand() * s, rand() * s, 1, 1);
    }
  }, [4, 4]);
}

// Sky seen through the windows: pale blue at the top fading to a warm haze.
export function sky() {
  const texture = canvasTexture(256, (ctx, size) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, '#9fc3e0');
    gradient.addColorStop(0.6, '#d6e6f0');
    gradient.addColorStop(1, '#efe8dc');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  });
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}
