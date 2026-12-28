import * as THREE from "three";

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach(disposeMaterial);
      else if (material) disposeMaterial(material);
    }
  });
  root.removeFromParent();
  root.clear();
}

function disposeMaterial(material: THREE.Material): void {
  const record = material as THREE.Material & Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (value && typeof value === "object" && (value as THREE.Texture).isTexture) {
      const texture = value as THREE.Texture;
      if (texture.userData.shared) continue;
      texture.dispose();
    }
  }
  material.dispose();
}
