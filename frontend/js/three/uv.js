// Box-projected texture coordinates in metres, so a texture keeps its real size on every face of
// every part, whatever the part's size. No Three.js import: works on plain arrays too.

// positions and normals are flat xyz arrays, uvs a flat uv array; uvs is overwritten.
export function projectUVs(positions, normals, uvs) {
  for (let i = 0; i < positions.length / 3; i += 1) {
    const [x, y, z] = [positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]];
    const [ax, ay, az] = [Math.abs(normals[i * 3]), Math.abs(normals[i * 3 + 1]), Math.abs(normals[i * 3 + 2])];
    let u = x;
    let v = y;
    if (ax >= ay && ax >= az) u = z;
    else if (ay >= az) v = z;
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }
  return uvs;
}

// Rewrites a BufferGeometry's uv attribute in place. Texture repeat then means "tiles per metre".
export function worldUV(geometry) {
  const { position, normal, uv } = geometry.attributes;
  if (!position || !normal || !uv) return geometry;
  projectUVs(position.array, normal.array, uv.array);
  uv.needsUpdate = true;
  return geometry;
}
