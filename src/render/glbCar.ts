import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getGlbCar } from "../data/cars/catalog";
import { disposeObject3D } from "./dispose";
import { rigPaintedCarWheels } from "./glbWheelRig";
import type { VehicleRigHandles } from "./rig";

const loader = new GLTFLoader();
const cache = new Map<string, Promise<THREE.Group>>();
const live = new Map<string, number>();

function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || "./";
  return `${base}${path}`.replace(/\/{2,}/g, "/").replace(":/", "://");
}

export function loadCarTemplate(carId: string): Promise<THREE.Group> {
  const cached = cache.get(carId);
  if (cached) return cached;
  const record = getGlbCar(carId);
  const pending = loader.loadAsync(assetUrl(record.url)).then((gltf) => gltf.scene);
  cache.set(carId, pending);
  return pending;
}

function cloneScene(source: THREE.Object3D): THREE.Group {
  const clone = source.clone(true) as THREE.Group;
  clone.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    if (Array.isArray(mesh.material)) mesh.material = mesh.material.map((mat) => mat.clone());
    else if (mesh.material) mesh.material = mesh.material.clone();
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  return clone;
}

function bodyBounds(model: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3();
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || /Wheel_/i.test(mesh.name)) return;
    box.expandByObject(mesh);
  });
  return box;
}

function localBodyTopNear(model: THREE.Object3D, z: number, halfWidth = 0.45, halfDepth = 0.4): number {
  let top = Number.NEGATIVE_INFINITY;
  const point = new THREE.Vector3();
  model.updateMatrixWorld(true);
  model.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh || /Wheel_/i.test(mesh.name)) return;
    const position = mesh.geometry.getAttribute("position");
    if (!position) return;
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      model.worldToLocal(point);
      if (Math.abs(point.x) <= halfWidth && Math.abs(point.z - z) <= halfDepth) {
        top = Math.max(top, point.y);
      }
    }
  });
  return top;
}

function clearForwardCameras(model: THREE.Object3D): void {
  const box = bodyBounds(model);
  if (box.isEmpty()) return;
  const bumper = model.getObjectByName("Camera_Bumper");
  if (bumper) {
    bumper.position.z = Math.min(bumper.position.z, box.min.z - 0.08);
    bumper.position.y = Math.max(0.28, bumper.position.y);
  }
  const hood = model.getObjectByName("Camera_Hood");
  if (hood) {
    const top = localBodyTopNear(model, hood.position.z);
    if (Number.isFinite(top) && hood.position.y < top + 0.04) {
      hood.position.y = top + 0.06;
    }
  }
}

function ensureMount(root: THREE.Object3D, name: string, position: THREE.Vector3): THREE.Object3D {
  const existing = root.getObjectByName(name);
  if (existing) return existing;
  const mount = new THREE.Object3D();
  mount.name = name;
  mount.position.copy(position);
  root.add(mount);
  return mount;
}

export interface GlbCarView extends VehicleRigHandles {
  visualId: string;
  loaded: boolean;
}

export function createPlaceholderCar(carId: string): GlbCarView {
  const root = new THREE.Group();
  root.name = "car_root";
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.7, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x8899aa, roughness: 0.5 }),
  );
  body.position.y = 0.45;
  body.name = "placeholder_body";
  root.add(body);
  const mounts = {
    cockpit: ensureMount(root, "Camera_Cockpit", new THREE.Vector3(0.2, 0.95, 0)),
    chase: ensureMount(root, "Camera_Chase", new THREE.Vector3(-3.6, 1.4, 0)),
    hood: ensureMount(root, "Camera_Hood", new THREE.Vector3(1.4, 0.95, 0)),
    bumper: ensureMount(root, "Camera_Bumper", new THREE.Vector3(2.1, 0.4, 0)),
    tv: ensureMount(root, "Camera_Broadcast", new THREE.Vector3(0, 1.6, 0)),
  };
  const spin = { fl: 0, fr: 0, rl: 0, rr: 0 };
  return {
    root,
    visualId: carId,
    loaded: false,
    applyPhysicsPose: (pose) => {
      root.position.set(pose.x_m, pose.z_m ?? 0, -pose.y_m);
      if (pose.qw != null) {
        root.quaternion.set(pose.qx ?? 0, pose.qy ?? 0, pose.qz ?? 0, pose.qw);
      } else {
        root.rotation.set(0, pose.heading_rad, 0);
      }
    },
    updateWheels: (input) => {
      spin.fl += (input.wheel_omega_rad_s ?? input.speed_mps / 0.33) * input.dt_s;
    },
    setBrakeIntensity: () => undefined,
    setDrsActive: () => undefined,
    getCameraMount: (mode) => {
      if (mode === "cockpit") return mounts.cockpit;
      if (mode === "hood") return mounts.hood;
      if (mode === "bumper") return mounts.bumper;
      if (mode === "tv") return mounts.tv;
      return mounts.chase;
    },
    dispose: () => disposeObject3D(root),
  };
}

export async function attachGlbCar(view: GlbCarView, carId: string): Promise<void> {
  const template = await loadCarTemplate(carId);
  const model = cloneScene(template);
  model.name = "glb_car";
  rigPaintedCarWheels(model);
  clearForwardCameras(model);
  const axis = new THREE.Group();
  axis.name = "glb_axis";
  axis.rotation.y = -Math.PI / 2;
  axis.add(model);
  const preserved = view.root.children.filter(
    (child) => /headlamp|brake_glow/i.test(child.name) || (child as THREE.Light).isLight,
  );
  view.root.clear();
  view.root.add(axis);
  for (const child of preserved) view.root.add(child);
  ensureMount(model, "Camera_Hood", new THREE.Vector3(0, 0.95, -1.3));
  ensureMount(model, "Camera_Bumper", new THREE.Vector3(0, 0.38, -2.1));
  ensureMount(model, "Camera_Broadcast", new THREE.Vector3(0, 1.5, 0.2));
  view.loaded = true;
  live.set(carId, (live.get(carId) ?? 0) + 1);

  const restY: Record<string, number> = {};
  for (const corner of ["FL", "FR", "RL", "RR"] as const) {
    const susp = model.getObjectByName(`Wheel_${corner}_Suspension`);
    if (susp) restY[corner] = susp.position.y;
  }

  view.updateWheels = (input) => {
    const steer = input.steer_rad;
    const omega = input.wheel_omega_rad_s ?? input.speed_mps / 0.33;
    for (const corner of ["FL", "FR", "RL", "RR"] as const) {
      const susp = model.getObjectByName(`Wheel_${corner}_Suspension`);
      const steerNode = model.getObjectByName(`Wheel_${corner}_Steer`);
      const spinNode = model.getObjectByName(`Wheel_${corner}_Spin`);
      const extras = (susp?.userData ?? {}) as { steerable?: boolean; radius_m?: number };
      const key = corner.toLowerCase() as "fl" | "fr" | "rl" | "rr";
      if (susp) {
        const compression = input.compression_m?.[key] ?? 0;
        susp.position.y = (restY[corner] ?? susp.position.y) - compression;
      }
      if (steerNode && extras.steerable !== false && (corner === "FL" || corner === "FR" || extras.steerable)) {
        steerNode.rotation.y = steer;
      }
      if (spinNode) spinNode.rotation.x += omega * input.dt_s;
    }
  };

  view.setDrsActive = (active) => {
    const wing = model.getObjectByName("Rear_Wing");
    if (!wing) return;
    wing.rotation.x = active ? -0.28 : 0;
    const flap = wing.getObjectByName("DRS_Flap") ?? wing.children[wing.children.length - 1];
    if (flap) flap.rotation.x = active ? -0.42 : 0;
  };

  view.setBrakeIntensity = (value) => {
    model.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const named = /Brake|Tail_Lamp|Tail|Caliper/i.test(node.name);
      const caliper = mats.some((mat) => /Caliper|Brake/i.test(mat?.name ?? ""));
      if (!named && !caliper) return;
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std.emissive) std.emissive.setRGB(value * 0.9, value * 0.05, value * 0.04);
        if ("emissiveIntensity" in std) std.emissiveIntensity = value > 0.05 ? 1.4 : 0.2;
      }
    });
  };

  view.setHeadlightsEnabled = (enabled) => {
    const lamps = model.getObjectByName("Headlamps") ?? model.getObjectByName("Headlights");
    lamps?.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.emissive) {
        mat.emissive.setHex(enabled ? 0xfff2cc : 0x000000);
        mat.emissiveIntensity = enabled ? 1.6 : 0;
      }
    });
  };

  view.updateRainLight = (_timeS, wet) => {
    const lamp = model.getObjectByName("Rear_Rain_Light");
    if (!lamp) return;
    lamp.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.emissive) {
        mat.emissive.setHex(wet ? 0xff2020 : 0x220000);
        mat.emissiveIntensity = wet ? 1.8 : 0.1;
      }
    });
  };

  view.getCameraMount = (mode) => {
    if (mode === "cockpit") return model.getObjectByName("Camera_Cockpit") ?? view.root;
    if (mode === "hood") return model.getObjectByName("Camera_Hood") ?? view.root;
    if (mode === "bumper") return model.getObjectByName("Camera_Bumper") ?? view.root;
    if (mode === "tv") return model.getObjectByName("Camera_Broadcast") ?? view.root;
    return model.getObjectByName("Camera_Chase") ?? view.root;
  };

  const aero = ["Front_Wing", "Rear_Wing", "Rear_Spoiler", "Front_Splitter", "Rear_Diffuser", "Side_Skirts"];
  for (const name of aero) {
    const part = model.getObjectByName(name);
    if (part) part.userData.aero = true;
  }
}

export function releaseCarCache(carId: string): void {
  const count = (live.get(carId) ?? 1) - 1;
  if (count > 0) {
    live.set(carId, count);
    return;
  }
  live.delete(carId);
}

export function disposeCarCache(): void {
  cache.clear();
  live.clear();
}

export function readWheelExtras(root: THREE.Object3D): Array<{ name: string; radiusM: number; steerable: boolean }> {
  const out: Array<{ name: string; radiusM: number; steerable: boolean }> = [];
  for (const corner of ["FL", "FR", "RL", "RR"]) {
    const node = root.getObjectByName(`Wheel_${corner}_Suspension`);
    if (!node) continue;
    const extras = node.userData as { radius_m?: number; steerable?: boolean };
    out.push({
      name: node.name,
      radiusM: extras.radius_m ?? 0.33,
      steerable: Boolean(extras.steerable),
    });
  }
  return out;
}
