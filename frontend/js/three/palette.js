// Materials for the catalog's finishes, shared by every page that draws the wardrobe.
import * as THREE from 'three';

const standard = (color, roughness, metalness) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

export const PALETTE = {
  carcass: { oak: standard(0xb58c65, 0.65, 0.05), walnut: standard(0x4e3a2e, 0.6, 0.05), linen: standard(0xdcd3c4, 0.85, 0.02) },
  doors: { cashmere: standard(0xe5ded4, 0.45, 0.04), fluted: standard(0xa9825b, 0.6, 0.05), umber: standard(0x3d332d, 0.7, 0.08) },
  handle: standard(0xce9e58, 0.32, 0.82),
  metal: standard(0xb8b2aa, 0.35, 0.4),
};

// The material set buildWardrobe() expects for a design's selections.
export const materialsFor = (design) => ({
  carcass: PALETTE.carcass[design.material_selections.carcass],
  door: PALETTE.doors[design.material_selections.doors],
  handle: PALETTE.handle,
  metal: PALETTE.metal,
});
