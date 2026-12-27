# Diao-Motorsport — Phase 1 Car Model Spec + Procedural Mesh Generator

ชุดไฟล์ drop-in สำหรับวางใน `src/ui/vehicles/` ของโปรเจกต์ Vite + Three.js
อ้างอิงตัวเลขจาก `phase-1-car-roster-spec.md` (สัดส่วน ชุดสี วัสดุ งบโพลีกอน/LOD และ node hierarchy)

## ไฟล์

| ไฟล์ | หน้าที่ |
|---|---|
| `src/ui/vehicles/types.ts` | Type ของ `CarModelSpec`, provenance, pose/wheel input, options, rig handles |
| `src/ui/vehicles/car-roster.json` | ข้อมูลรถ 4 รุ่น พร้อมป้ายที่มาของทุกค่า |
| `src/ui/vehicles/roster.ts` | `CAR_ROSTER`, `CAR_ROSTER_MAP`, `DEFAULT_CAR_ID`, `getCarSpec(id)` |
| `src/ui/vehicles/materials.ts` | วัสดุ PBR สไตล์ claymation + `createLiveryTexture(spec, lod)` (1024/512/256) |
| `src/ui/vehicles/procedural-car-builder.ts` | `buildProceduralCar(spec, options)`, `buildProceduralCarLOD(spec)` |
| `src/ui/vehicles/index.ts` | barrel export |

## วิธีใช้

1. คัดลอกโฟลเดอร์ `src/ui/vehicles/` ไปไว้ที่ `src/ui/vehicles/` ของโปรเจกต์
2. ต้องมี `three` อยู่แล้ว (ไฟล์เหล่านี้ไม่เพิ่ม dependency อื่น) และใน `tsconfig.json` เปิด `"resolveJsonModule": true`
3. ตัวอย่าง:

```ts
import * as THREE from "three";
import { buildProceduralCar, buildProceduralCarLOD, getCarSpec } from "./ui/vehicles";

const rig = buildProceduralCar(getCarSpec("dm_f4_open"), { lod: 0 });
scene.add(rig.root);
rig.applyPhysicsPose({ x_m: readout.position_m.x, y_m: readout.position_m.y, heading_rad: readout.heading_rad });
rig.updateWheels({ speed_mps: readout.speed_mps, dt_s: dt, steer_rad: 0 });
rig.setBrakeIntensity(braking ? 1 : 0);
// รถคันอื่นใช้ LOD ตามระยะ: const lod = buildProceduralCarLOD(getCarSpec("dm_gt_coupe")); scene.add(lod.lod);
// ตอนเลิกใช้: rig.dispose();
```

## ข้อตกลงที่ควรรู้

- แกนขวามือ: Y-up, หน้ารถ +X, ขวาของรถ +Z, `car_root` อยู่บนพื้นกลางฐานล้อ
- `applyPhysicsPose` แปลง `(physics.x, 0, -physics.y)` และ `rotation.y = heading_rad` โมเดลไม่อินทิเกรตท่าทางเอง (ADR 0003)
- ล้อกลิ้งไปทาง +X ด้วยมุม **ลบ** รอบแกน Z: `rotation.z = -distance / radius` ส่วนเลี้ยวล้อหน้าหมุน `wheel_*_steer` รอบ Y
- ชื่อ node ครบตามสเปก แต่เพื่อคุม draw call ชิ้นส่วนตัวถังที่อยู่นิ่งถูกรวมตามวัสดุเป็น mesh ใต้ `body` (ชื่อ `chassis__paint`, `chassis__carbon`, `cockpit__glass`, `light_head_l__head`, `light_brake_l__brake`) ส่วน node `chassis`, `aero_*`, `cockpit`, `light_*`, `livery_decal` คงอยู่เป็น anchor
- ล้อทั้ง 4 วาดด้วย `InstancedMesh` 2 ตัว (`wheels_tires`, `wheels_rims`) ใต้ `model_orient` ซึ่งตาม matrix ของ `wheel_*_tire` / `wheel_*_rim` ดังนั้น pivot และชื่อ node ล้อยังใช้ได้ตามเดิม
- ปีกนกช่วงล่างของ F4 อยู่กับตัวถัง (นิ่ง) ไม่ตามค่า suspension offset ของล้อ
- `collision_proxy` เป็น Group ที่ซ่อนไว้ (`visible = false`) และ `userData.physicsSource = false` ไม่ใช่แหล่งฟิสิกส์
- `swapWithGltfModel(scene)` ใส่ฉาก glTF ใต้ `model_orient` ถ้า glTF มี `suspension_*`, `wheel_*_steer`, `wheel_*_spin` ครบ จะซ่อน procedural แล้วผูก node ใหม่และคืน `true` ถ้าไม่ครบ จะซ่อนเฉพาะตัวถัง procedural แล้วใช้โครงล้อเดิมต่อและคืน `false`
- ลายรถวาดบน canvas ถ้าไม่มี `document` (เช่น Node test) จะใช้สี primary แทนโดยไม่ error
- ที่มาของค่า: ขนาดกล่องของ `dm_f4_open` เป็น `estimated` (Tatuus T-421 User Manual 4.0.0 sec. 1.4, pending review) ยาง/clearance และอีก 3 คันเป็น `design-estimated` ส่วน mass และ Cd เป็น `unknown` (`null`)
- ความกว้างรวมที่วัดได้ของ `dm_f4_open` คือ 1.77 m เพราะยางหลัง (design-estimated) กว้าง track 1.47 + 0.30 = 1.77 ซึ่งเกินค่า overall width 1.75 m อยู่ 0.02 m เป็นความขัดกันของค่าออกแบบ ไม่ได้แก้ตัวเลขในสเปก
