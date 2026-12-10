// Materials for the catalog's finishes, shared by every page that draws the wardrobe.
// Wood finishes use real CC0 veneer textures; painted finishes are matte lacquer colours.
import * as THREE from 'three';

import { finish, flutedNormal } from './finishes.js';

const lacquer = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, envMapIntensity: 0.8 });
const fluted = finish('white_oak_veneer', 0.5, { maps: ['diff', 'rough'], color: 0xe6c9a6 });
fluted.normalMap = flutedNormal();
fluted.normalScale = new THREE.Vector2(1, 1);

export const PALETTE = {
  carcass: {
    oak: finish('white_oak_veneer', 0.5, { normal: 0.4 }),
    walnut: finish('american_walnut_veneer', 1.0, { normal: 0.4 }),
    linen: finish('rough_linen', 0.27, { maps: ['nor'], color: 0xdcd3c4, roughness: 0.85, normal: 0.25 }),
  },
  doors: {
    cashmere: lacquer(0xe5ded4, 0.5),
    fluted,
    umber: lacquer(0x3d332d, 0.55),
  },
  handle: new THREE.MeshStandardMaterial({ color: 0xc9a46a, metalness: 0.55, roughness: 0.32, envMapIntensity: 1 }),
  metal: new THREE.MeshStandardMaterial({ color: 0xc4c0ba, metalness: 0.6, roughness: 0.28, envMapIntensity: 1 }),
};

// The material set buildWardrobe() expects for a design's selections.
export const materialsFor = (design) => ({
  carcass: PALETTE.carcass[design.material_selections.carcass],
  door: PALETTE.doors[design.material_selections.doors],
  handle: PALETTE.handle,
  metal: PALETTE.metal,
});
