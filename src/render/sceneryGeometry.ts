/**
 * Original stylised trackside geometry. Metres, base at y = 0 so an instance
 * placed on the terrain height sits on the ground. Colours are art estimates.
 */

import * as THREE from "three";
import type { TreeVariant } from "./sceneryPlan";

export type MeshTier = "near" | "mid" | "far";

const TRUNK = new THREE.Color(0x3a2a1c);
const PALM_TRUNK = new THREE.Color(0x8a6a45);
const CONIFER = new THREE.Color(0x243d22);
const CONIFER_LIT = new THREE.Color(0x35522c);
const DECIDUOUS = new THREE.Color(0x3d6b32);
const PALM_FROND = new THREE.Color(0x2f6a3a);
const URBAN_LEAF = new THREE.Color(0x3e6a40);
const GRASS = new THREE.Color(0x4f7d34);
const GRASS_LIT = new THREE.Color(0x6a9a42);
const STAND = new THREE.Color(0x8b9096);
const ROOF = new THREE.Color(0x6d7278);
const MARSHAL = new THREE.Color(0xd8d2c4);
const MARSHAL_POST = new THREE.Color(0x4a4e52);

export function sceneryMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
}

function paint(geometry: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
  return geometry;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let vertexCount = 0;
  let indexCount = 0;
  for (const part of parts) {
    vertexCount += part.getAttribute("position").count;
    const index = part.getIndex();
    indexCount += index ? index.count : part.getAttribute("position").count;
  }
  const positions = new Float32Array(vertexCount * 3);
  const normals = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(indexCount);
  let vertexOffset = 0;
  let indexOffset = 0;
  for (const part of parts) {
    const position = part.getAttribute("position");
    const normal = part.getAttribute("normal");
    const color = part.getAttribute("color");
    for (let i = 0; i < position.count; i += 1) {
      const at = (vertexOffset + i) * 3;
      positions[at] = position.getX(i);
      positions[at + 1] = position.getY(i);
      positions[at + 2] = position.getZ(i);
      normals[at] = normal ? normal.getX(i) : 0;
      normals[at + 1] = normal ? normal.getY(i) : 1;
      normals[at + 2] = normal ? normal.getZ(i) : 0;
      colors[at] = color ? color.getX(i) : 1;
      colors[at + 1] = color ? color.getY(i) : 1;
      colors[at + 2] = color ? color.getZ(i) : 1;
    }
    const index = part.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i += 1) indices[indexOffset++] = index.getX(i) + vertexOffset;
    } else {
      for (let i = 0; i < position.count; i += 1) indices[indexOffset++] = vertexOffset + i;
    }
    vertexOffset += position.count;
    part.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

function trunk(heightM: number, radiusM: number, segments: number, color: THREE.Color): THREE.BufferGeometry {
  const geometry = paint(new THREE.CylinderGeometry(radiusM * 0.72, radiusM, heightM, segments), color);
  geometry.translate(0, heightM * 0.5, 0);
  return geometry;
}

function cone(radiusM: number, heightM: number, segments: number, color: THREE.Color, baseY: number): THREE.BufferGeometry {
  const geometry = paint(new THREE.ConeGeometry(radiusM, heightM, segments), color);
  geometry.translate(0, baseY + heightM * 0.5, 0);
  return geometry;
}

function billboard(widthM: number, heightM: number, top: THREE.Color, bottom: THREE.Color): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(widthM, heightM);
  geometry.translate(0, heightM * 0.5, 0);
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < position.count; i += 1) {
    minY = Math.min(minY, position.getY(i));
    maxY = Math.max(maxY, position.getY(i));
  }
  const span = Math.max(1e-6, maxY - minY);
  for (let i = 0; i < position.count; i += 1) {
    const t = (position.getY(i) - minY) / span;
    colors[i * 3] = bottom.r + (top.r - bottom.r) * t;
    colors[i * 3 + 1] = bottom.g + (top.g - bottom.g) * t;
    colors[i * 3 + 2] = bottom.b + (top.b - bottom.b) * t;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function conifer(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(2.6, 7.2, CONIFER_LIT, TRUNK);
  if (tier === "mid") {
    return merge([trunk(2.1, 0.24, 5, TRUNK), cone(1.45, 5.4, 6, CONIFER, 1.7)]);
  }
  return merge([
    trunk(2.3, 0.26, 6, TRUNK),
    cone(1.7, 3.3, 7, CONIFER, 1.9),
    cone(1.25, 2.7, 7, CONIFER_LIT, 3.6),
  ]);
}

function deciduous(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(3.1, 6.4, DECIDUOUS, TRUNK);
  if (tier === "mid") {
    const canopy = paint(new THREE.IcosahedronGeometry(1.55, 0), DECIDUOUS);
    canopy.scale(1, 0.82, 1);
    canopy.translate(0, 3.7, 0);
    return merge([trunk(2.2, 0.2, 5, TRUNK), canopy]);
  }
  const canopy = paint(new THREE.IcosahedronGeometry(1.85, 1), DECIDUOUS);
  canopy.scale(1.05, 0.86, 1);
  canopy.translate(0, 4.05, 0);
  const crown = paint(new THREE.IcosahedronGeometry(1.15, 0), CONIFER_LIT);
  crown.translate(0.35, 4.7, -0.15);
  return merge([trunk(2.5, 0.22, 6, TRUNK), canopy, crown]);
}

function palm(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(2.8, 7.4, PALM_FROND, PALM_TRUNK);
  const segments = tier === "near" ? 6 : 5;
  const frondCount = tier === "near" ? 6 : 4;
  const parts: THREE.BufferGeometry[] = [trunk(tier === "near" ? 6.1 : 5.6, 0.16, segments, PALM_TRUNK)];
  const top = tier === "near" ? 6.15 : 5.65;
  for (let i = 0; i < frondCount; i += 1) {
    const frond = paint(new THREE.ConeGeometry(0.18, tier === "near" ? 2.3 : 1.8, 4), PALM_FROND);
    frond.rotateZ(Math.PI * 0.5);
    frond.translate(tier === "near" ? 1.05 : 0.85, top, 0);
    frond.rotateY((i / frondCount) * Math.PI * 2);
    parts.push(frond);
  }
  return merge(parts);
}

function urban(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(2.2, 5.4, URBAN_LEAF, TRUNK);
  const canopy = paint(new THREE.BoxGeometry(tier === "near" ? 1.7 : 1.4, tier === "near" ? 1.8 : 1.5, tier === "near" ? 1.7 : 1.4), URBAN_LEAF);
  canopy.translate(0, tier === "near" ? 3.15 : 2.85, 0);
  return merge([trunk(tier === "near" ? 2.3 : 2.05, 0.16, tier === "near" ? 6 : 5, TRUNK), canopy]);
}

export function treeGeometry(variant: TreeVariant, tier: MeshTier): THREE.BufferGeometry {
  if (variant === "deciduous") return deciduous(tier);
  if (variant === "palm") return palm(tier);
  if (variant === "urban") return urban(tier);
  return conifer(tier);
}

export function grassGeometry(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(0.7, 0.55, GRASS_LIT, GRASS);
  if (tier === "mid") return cone(0.2, 0.48, 5, GRASS, 0);
  const parts: THREE.BufferGeometry[] = [];
  const offsets: Array<[number, number, number]> = [
    [0, 0, 0.52],
    [0.15, 0.04, 0.42],
    [-0.12, 0.07, 0.46],
  ];
  for (const [x, z, height] of offsets) {
    const blade = paint(new THREE.ConeGeometry(0.15, height, 5), height > 0.5 ? GRASS_LIT : GRASS);
    blade.translate(x, height * 0.5, z);
    parts.push(blade);
  }
  return merge(parts);
}

export function grandstandGeometry(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(16, 3.4, ROOF, STAND);
  if (tier === "mid") {
    const block = paint(new THREE.BoxGeometry(16, 2.4, 5.2), STAND);
    block.translate(0, 1.2, -1.6);
    return block;
  }
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i += 1) {
    const row = paint(new THREE.BoxGeometry(16, 0.42, 1.25), STAND);
    row.translate(0, 0.21 + i * 0.42, -i * 1.05);
    parts.push(row);
  }
  const roof = paint(new THREE.BoxGeometry(16.6, 0.14, 6.2), ROOF);
  roof.translate(0, 2.55, -2.15);
  parts.push(roof);
  return merge(parts);
}

export function marshalGeometry(tier: MeshTier): THREE.BufferGeometry {
  if (tier === "far") return billboard(0.7, 1.8, MARSHAL, MARSHAL_POST);
  if (tier === "mid") return trunk(1.7, 0.07, 5, MARSHAL_POST);
  const post = trunk(2, 0.07, 6, MARSHAL_POST);
  const cabin = paint(new THREE.BoxGeometry(0.72, 0.62, 0.72), MARSHAL);
  cabin.translate(0, 1.55, 0);
  return merge([post, cabin]);
}
