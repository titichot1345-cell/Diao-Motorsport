import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { disposeObject3D } from "./dispose";

const loader = new GLTFLoader();
let current: { url: string; root: THREE.Group } | null = null;

function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "./";
  return `${base}${path}`.replace(/\/{2,}/g, "/").replace(":/", "://");
}

export async function loadTrackGlb(url: string): Promise<THREE.Group> {
  if (current?.url === url) return current.root;
  disposeTrackGlb();
  const gltf = await loader.loadAsync(assetUrl(url));
  const root = gltf.scene;
  root.name = "pack_track";
  current = { url, root };
  return root;
}

export function disposeTrackGlb(): void {
  if (!current) return;
  disposeObject3D(current.root);
  current = null;
}

export function markerPose(root: THREE.Object3D, name: string): THREE.Vector3 | null {
  const node = root.getObjectByName(name);
  if (!node) return null;
  const world = new THREE.Vector3();
  node.getWorldPosition(world);
  return world;
}
