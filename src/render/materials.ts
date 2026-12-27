import * as THREE from "three";

export function clay(color: number, roughness = 0.86): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.02,
    flatShading: false,
    side: THREE.DoubleSide,
  });
}

export const palette = {
  sky: 0xf0c9a0,
  fog: 0xe8b888,
  grass: 0x6f9a4e,
  grassDark: 0x5b8240,
  asphalt: 0x4a453f,
  kerbA: 0xd4543a,
  kerbB: 0xf0e2c8,
  barrier: 0xd9c4a0,
  barrierPost: 0x8a5a38,
  carBody: 0xd4532e,
  carAccent: 0xf2d7a2,
  carDark: 0x2c2420,
  wheel: 0x2a2420,
  rim: 0xe8d2a8,
  treeTrunk: 0x8a5a38,
  treeLeaf: 0x4f8a3c,
  stand: 0xc9844a,
  line: 0xf4ead7,
};
