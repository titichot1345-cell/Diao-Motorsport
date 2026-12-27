import * as THREE from "three";
import { COUNTERSTEER_PALETTE, hexToInt } from "../track/environmentSpec";

export function pbr(color: number, roughness = 0.86, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
    side: THREE.DoubleSide,
  });
}

/** @deprecated Phase 1–3 name kept for any remaining clay callers. */
export function clay(color: number, roughness = 0.86): THREE.MeshStandardMaterial {
  return pbr(color, roughness, 0.02);
}

export const palette = {
  sky: hexToInt(COUNTERSTEER_PALETTE.skyZenith),
  fog: hexToInt(COUNTERSTEER_PALETTE.skyHorizon),
  grass: hexToInt(COUNTERSTEER_PALETTE.grassA),
  grassDark: hexToInt(COUNTERSTEER_PALETTE.grassB),
  asphalt: hexToInt(COUNTERSTEER_PALETTE.asphalt),
  racingLine: hexToInt(COUNTERSTEER_PALETTE.asphaltRacingLine),
  kerbA: hexToInt(COUNTERSTEER_PALETTE.kerbRed),
  kerbB: hexToInt(COUNTERSTEER_PALETTE.kerbWhite),
  barrier: hexToInt(COUNTERSTEER_PALETTE.armco),
  barrierPost: 0x6e7378,
  carBody: 0xd4532e,
  carAccent: 0xf2d7a2,
  carDark: 0x2c2420,
  wheel: 0x2a2420,
  rim: 0xe8d2a8,
  treeTrunk: 0x3a2a1c,
  treeLeaf: hexToInt(COUNTERSTEER_PALETTE.treelineA),
  stand: 0x8b9096,
  line: hexToInt(COUNTERSTEER_PALETTE.edgeLine),
  pit: 0x4a4e54,
  building: 0xc5c8cc,
};
