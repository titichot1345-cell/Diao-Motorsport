import * as THREE from "three";

/** Physics (x, y) maps to Three.js (x, height, -y). Heading 0 faces +X. */
export function toWorld(xM: number, yM: number, height = 0): THREE.Vector3 {
  return new THREE.Vector3(xM, height, -yM);
}

export function headingToYaw(headingRad: number): number {
  return headingRad;
}
