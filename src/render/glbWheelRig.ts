import * as THREE from "three";

const CORNERS = ["FL", "FR", "RL", "RR"] as const;
type Corner = (typeof CORNERS)[number];

const WHEEL_MATERIALS = new Set(["Mat_Tire_Rubber", "Mat_Wheel_Rim", "Mat_Brake_Caliper"]);

const CORNER_ALIASES: Record<Corner, readonly string[]> = {
  FL: ["FL", "LF"],
  FR: ["FR", "RF"],
  RL: ["RL", "LR"],
  RR: ["RR"],
};

interface WheelCluster {
  center: THREE.Vector3;
  radiusM: number;
}

function materialName(mesh: THREE.Mesh): string {
  const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  return material?.name ?? "";
}

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) meshes.push(mesh);
  });
  return meshes;
}

function meshToRootMatrix(mesh: THREE.Object3D, root: THREE.Object3D): THREE.Matrix4 {
  mesh.updateWorldMatrix(true, false);
  root.updateWorldMatrix(true, false);
  return new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
}

function bakeMeshToRoot(mesh: THREE.Mesh, root: THREE.Object3D): void {
  const matrix = meshToRootMatrix(mesh, root);
  mesh.geometry.applyMatrix4(matrix);
  root.add(mesh);
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.set(1, 1, 1);
  mesh.updateMatrix();
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * p)));
  return sorted[index] ?? 0;
}

function estimateWheelClusters(tireMeshes: THREE.Mesh[]): Record<Corner, WheelCluster> | null {
  const buckets: Record<Corner, THREE.Vector3[]> = { FL: [], FR: [], RL: [], RR: [] };
  const point = new THREE.Vector3();
  for (const mesh of tireMeshes) {
    const position = mesh.geometry.getAttribute("position");
    if (!position) continue;
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i);
      const corner: Corner = point.x < 0 ? (point.z < 0 ? "FL" : "RL") : point.z < 0 ? "FR" : "RR";
      buckets[corner].push(point.clone());
    }
  }

  const clusters = {} as Record<Corner, WheelCluster>;
  for (const corner of CORNERS) {
    const points = buckets[corner];
    if (points.length < 24) return null;
    const yCut = percentile(
      points.map((item) => item.y),
      0.8,
    );
    const core = points.filter((item) => item.y <= yCut);
    const used = core.length >= 12 ? core : points;
    const center = new THREE.Vector3();
    for (const item of used) center.add(item);
    center.multiplyScalar(1 / used.length);
    const radiusM = Math.max(0.2, percentile(used.map((item) => item.y), 0.95));
    clusters[corner] = { center, radiusM };
  }
  return clusters;
}

function triangleCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.getIndex();
  const position = geometry.getAttribute("position");
  return Math.floor((index ? index.count : position.count) / 3);
}

function readTriangle(geometry: THREE.BufferGeometry, tri: number): [number, number, number] {
  const index = geometry.getIndex();
  if (index) return [index.getX(tri * 3), index.getX(tri * 3 + 1), index.getX(tri * 3 + 2)];
  return [tri * 3, tri * 3 + 1, tri * 3 + 2];
}

function subsetGeometry(geometry: THREE.BufferGeometry, keep: boolean[]): THREE.BufferGeometry | null {
  const remap = new Map<number, number>();
  const used: number[] = [];
  const indices: number[] = [];
  const take = (vertex: number): number => {
    const existing = remap.get(vertex);
    if (existing !== undefined) return existing;
    const next = used.length;
    remap.set(vertex, next);
    used.push(vertex);
    return next;
  };

  const triangles = triangleCount(geometry);
  for (let tri = 0; tri < triangles; tri += 1) {
    if (!keep[tri]) continue;
    const [a, b, c] = readTriangle(geometry, tri);
    indices.push(take(a), take(b), take(c));
  }
  if (used.length === 0) return null;

  const out = new THREE.BufferGeometry();
  for (const name of Object.keys(geometry.attributes)) {
    const attr = geometry.getAttribute(name);
    const ArrayType = attr.array.constructor as new (length: number) => typeof attr.array;
    const array = new ArrayType(used.length * attr.itemSize);
    for (let i = 0; i < used.length; i += 1) {
      const src = used[i] ?? 0;
      for (let k = 0; k < attr.itemSize; k += 1) {
        array[i * attr.itemSize + k] = attr.array[src * attr.itemSize + k]!;
      }
    }
    out.setAttribute(name, new THREE.BufferAttribute(array, attr.itemSize, attr.normalized));
  }
  out.setIndex(indices);
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

function translateGeometry(geometry: THREE.BufferGeometry, offset: THREE.Vector3): void {
  geometry.translate(-offset.x, -offset.y, -offset.z);
}

function ensureWheelRig(model: THREE.Object3D, corner: Corner, cluster: WheelCluster): THREE.Object3D {
  const suspName = `Wheel_${corner}_Suspension`;
  const existing = model.getObjectByName(suspName);
  if (existing) return existing.getObjectByName(`Wheel_${corner}_Spin`) ?? existing;

  const suspension = new THREE.Object3D();
  suspension.name = suspName;
  suspension.position.copy(cluster.center);
  suspension.userData.steerable = corner === "FL" || corner === "FR";
  suspension.userData.radius_m = cluster.radiusM;

  const steer = new THREE.Object3D();
  steer.name = `Wheel_${corner}_Steer`;
  const spin = new THREE.Object3D();
  spin.name = `Wheel_${corner}_Spin`;
  steer.add(spin);
  suspension.add(steer);
  model.add(suspension);
  return spin;
}

function nameHasToken(name: string, token: string): boolean {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|_)${escaped}(?:_|$)`, "i").test(name);
}

function findNamedCornerNode(model: THREE.Object3D, kinds: readonly string[], corner: Corner): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  model.traverse((node) => {
    if (found) return;
    for (const kind of kinds) {
      for (const alias of CORNER_ALIASES[corner]) {
        if (nameHasToken(node.name, `${kind}_${alias}`)) {
          found = node;
          return;
        }
      }
    }
  });
  return found;
}

function collectDescendantMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (mesh.isMesh) meshes.push(mesh);
  });
  return meshes;
}

function isTireMesh(mesh: THREE.Mesh): boolean {
  if (/TIRE|TYRE/i.test(mesh.name) || /TIRE|TYRE/i.test(materialName(mesh))) return true;
  let node: THREE.Object3D | null = mesh.parent;
  while (node) {
    if (/TIRE|TYRE/i.test(node.name)) return true;
    node = node.parent;
  }
  return false;
}

function boxInModelSpace(model: THREE.Object3D, object: THREE.Object3D): THREE.Box3 {
  const box = new THREE.Box3().setFromObject(object);
  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  const local = new THREE.Box3();
  for (const corner of corners) local.expandByPoint(model.worldToLocal(corner));
  return local;
}

function clusterFromObject(model: THREE.Object3D, object: THREE.Object3D): WheelCluster | null {
  const meshes = collectDescendantMeshes(object);
  const tireMeshes = meshes.filter(isTireMesh);
  const source = tireMeshes.length > 0 ? tireMeshes : meshes;
  if (source.length === 0) return null;
  const box = new THREE.Box3();
  for (const mesh of source) box.union(boxInModelSpace(model, mesh));
  if (box.isEmpty()) return null;
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  return { center, radiusM: Math.max(0.2, size.y * 0.5) };
}

function markWheelMeshes(root: THREE.Object3D, corner: Corner): void {
  root.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (!/Wheel_/i.test(mesh.name)) mesh.name = `Wheel_${corner}_${mesh.name || "Mesh"}`;
  });
}

function attachPreservingWorld(parent: THREE.Object3D, child: THREE.Object3D | null): void {
  if (!child || child.parent === parent) return;
  parent.attach(child);
}

/**
 * Multi-mesh cars keep separate tire/rim/disc/caliper nodes.
 * Bind those named corner assemblies onto the existing Wheel_* pivot contract.
 */
function rigNamedWheelAssemblies(model: THREE.Object3D): boolean {
  const wheels = {} as Record<Corner, THREE.Object3D>;
  for (const corner of CORNERS) {
    const wheel = findNamedCornerNode(model, ["WHEEL"], corner);
    if (!wheel) return false;
    wheels[corner] = wheel;
  }

  for (const corner of CORNERS) {
    model.updateMatrixWorld(true);
    const cluster = clusterFromObject(model, wheels[corner]);
    if (!cluster) return false;
    const spin = ensureWheelRig(model, corner, cluster);
    const steer = model.getObjectByName(`Wheel_${corner}_Steer`);
    attachPreservingWorld(spin, wheels[corner]);
    attachPreservingWorld(spin, findNamedCornerNode(model, ["DISC"], corner));
    if (steer) {
      attachPreservingWorld(steer, findNamedCornerNode(model, ["SUSP"], corner));
      attachPreservingWorld(steer, findNamedCornerNode(model, ["CALIPER", "GEO_CALIPER"], corner));
    }
    markWheelMeshes(spin, corner);
    if (steer) markWheelMeshes(steer, corner);
  }

  return CORNERS.every((corner) => Boolean(model.getObjectByName(`Wheel_${corner}_Spin`)));
}

function nearestCorner(point: THREE.Vector3, clusters: Record<Corner, WheelCluster>): Corner {
  let best: Corner = "FL";
  let bestDist = Number.POSITIVE_INFINITY;
  for (const corner of CORNERS) {
    const dist = point.distanceTo(clusters[corner].center);
    if (dist < bestDist) {
      best = corner;
      bestDist = dist;
    }
  }
  return best;
}

/**
 * Supplied painted GLBs bake tires, rims and calipers into Car_Body primitives.
 * Split those primitives into the existing Wheel_* pivot contract without rewriting the files.
 */
export function rigPaintedCarWheels(model: THREE.Object3D): boolean {
  if (model.getObjectByName("Wheel_FL_Spin")) return true;
  if (rigNamedWheelAssemblies(model)) return true;

  model.updateMatrixWorld(true);
  const meshes = collectMeshes(model);
  const wheelMeshes = meshes.filter((mesh) => WHEEL_MATERIALS.has(materialName(mesh)));
  const tireMeshes = wheelMeshes.filter((mesh) => materialName(mesh) === "Mat_Tire_Rubber");
  if (tireMeshes.length === 0) return false;

  for (const mesh of wheelMeshes) bakeMeshToRoot(mesh, model);
  const clusters = estimateWheelClusters(tireMeshes);
  if (!clusters) return false;

  const centroid = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();

  for (const mesh of wheelMeshes) {
    const geometry = mesh.geometry;
    const position = geometry.getAttribute("position");
    const triangles = triangleCount(geometry);
    const assignment: Array<Corner | null> = new Array(triangles).fill(null);
    for (let tri = 0; tri < triangles; tri += 1) {
      const [ia, ib, ic] = readTriangle(geometry, tri);
      a.fromBufferAttribute(position, ia);
      b.fromBufferAttribute(position, ib);
      c.fromBufferAttribute(position, ic);
      centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      const corner = nearestCorner(centroid, clusters);
      if (centroid.distanceTo(clusters[corner].center) <= clusters[corner].radiusM * 1.55) {
        assignment[tri] = corner;
      }
    }

    const parent = mesh.parent;
    if (!parent) continue;
    const remainKeep = assignment.map((corner) => corner === null);
    const remain = subsetGeometry(geometry, remainKeep);
    for (const corner of CORNERS) {
      const keep = assignment.map((item) => item === corner);
      const part = subsetGeometry(geometry, keep);
      if (!part) continue;
      translateGeometry(part, clusters[corner].center);
      const wheelMesh = new THREE.Mesh(part, mesh.material);
      const matName = materialName(mesh);
      wheelMesh.name =
        matName === "Mat_Brake_Caliper"
          ? `Wheel_${corner}_Caliper`
          : matName === "Mat_Wheel_Rim"
            ? `Wheel_${corner}_Rim`
            : `Wheel_${corner}_Tire`;
      wheelMesh.castShadow = true;
      wheelMesh.receiveShadow = true;
      ensureWheelRig(model, corner, clusters[corner]).add(wheelMesh);
    }

    geometry.dispose();
    if (remain) {
      mesh.geometry = remain;
    } else {
      parent.remove(mesh);
    }
  }

  return CORNERS.every((corner) => Boolean(model.getObjectByName(`Wheel_${corner}_Spin`)));
}
