import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { rigPaintedCarWheels } from "../src/render/glbWheelRig";

function namedWheelCar(): THREE.Group {
  const root = new THREE.Group();
  const makeCorner = (wheel: string, disc: string, susp: string, x: number, z: number) => {
    const tire = new THREE.Mesh(
      new THREE.BoxGeometry(0.3, 0.66, 0.66),
      new THREE.MeshStandardMaterial({ name: "MI_Tyre_Flex_Dry_R" }),
    );
    tire.name = `GEO_TIRE_${wheel.slice(-2)}`;
    tire.position.set(x, 0.33, z);
    const wheelNode = new THREE.Group();
    wheelNode.name = wheel;
    wheelNode.add(tire);
    const discMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.38, 0.38),
      new THREE.MeshStandardMaterial({ name: "EXT_Disc" }),
    );
    discMesh.name = disc;
    discMesh.position.set(x, 0.33, z);
    const caliper = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.2, 0.1),
      new THREE.MeshStandardMaterial({ name: "EXT_CALIPER" }),
    );
    caliper.name = `GEO_CALIPER_${susp.slice(-2)}`;
    const suspNode = new THREE.Group();
    suspNode.name = susp;
    suspNode.add(caliper);
    caliper.position.set(x, 0.3, z);
    root.add(wheelNode, discMesh, suspNode);
  };
  makeCorner("WHEEL_LF_3", "DISC_LF_111", "SUSP_LF_123", -0.83, -1.3);
  makeCorner("WHEEL_RF_36", "DISC_RF_117", "SUSP_RF_138", 0.83, -1.3);
  makeCorner("WHEEL_LR_14", "DISC_LR_114", "SUSP_LR_128", -0.83, 1.22);
  makeCorner("WHEEL_RR_25", "DISC_RR_120", "SUSP_RR_133", 0.83, 1.22);
  return root;
}

function paintedWheelCar(): THREE.Group {
  const root = new THREE.Group();
  const tire = new THREE.MeshStandardMaterial({ name: "Mat_Tire_Rubber" });
  const rim = new THREE.MeshStandardMaterial({ name: "Mat_Wheel_Rim" });
  const positions: Array<[number, number]> = [
    [-0.8, -1.2],
    [0.8, -1.2],
    [-0.8, 1.2],
    [0.8, 1.2],
  ];
  for (const [x, z] of positions) {
    const tireMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.28, 16), tire);
    tireMesh.rotation.z = Math.PI / 2;
    tireMesh.position.set(x, 0.33, z);
    const rimMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.2, 12), rim);
    rimMesh.rotation.z = Math.PI / 2;
    rimMesh.position.set(x, 0.33, z);
    root.add(tireMesh, rimMesh);
  }
  return root;
}

describe("painted and multi-mesh wheel rigs", () => {
  it("binds named E09-style wheel assemblies without spinning calipers", () => {
    const model = namedWheelCar();
    expect(rigPaintedCarWheels(model)).toBe(true);
    for (const corner of ["FL", "FR", "RL", "RR"] as const) {
      const spin = model.getObjectByName(`Wheel_${corner}_Spin`);
      const steer = model.getObjectByName(`Wheel_${corner}_Steer`);
      expect(spin).toBeTruthy();
      expect(steer).toBeTruthy();
    }
    expect(model.getObjectByName("WHEEL_LF_3")?.parent).toBe(model.getObjectByName("Wheel_FL_Spin"));
    expect(model.getObjectByName("Wheel_FL_DISC_LF_111")?.parent).toBe(model.getObjectByName("Wheel_FL_Spin"));
    expect(model.getObjectByName("SUSP_LF_123")?.parent).toBe(model.getObjectByName("Wheel_FL_Steer"));
    expect((model.getObjectByName("Wheel_FL_Suspension")?.userData as { steerable?: boolean }).steerable).toBe(true);
    expect((model.getObjectByName("Wheel_RR_Suspension")?.userData as { steerable?: boolean }).steerable).toBe(false);
  });

  it("still splits baked painted-car wheel materials", () => {
    const model = paintedWheelCar();
    expect(rigPaintedCarWheels(model)).toBe(true);
    for (const corner of ["FL", "FR", "RL", "RR"] as const) {
      expect(model.getObjectByName(`Wheel_${corner}_Spin`)).toBeTruthy();
      expect(model.getObjectByName(`Wheel_${corner}_Tire`) || model.getObjectByName(`Wheel_${corner}_Rim`)).toBeTruthy();
    }
  });
});
