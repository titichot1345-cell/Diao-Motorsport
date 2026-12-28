# Diao Motorsport — World Racing Collection 2026
## ชุดโมเดลรถแข่งต้นฉบับ 77 แบบ

ชุดนี้เป็นไฟล์ GLB 2.0 ที่ผู้ใช้ส่งมอบให้เกม Diao Motorsport ใช้เป็นภาพรถแข่ง
โมเดลสร้างจากภาพอ้างอิงของผู้ใช้ แล้วลงสีใน Blender เป็นลายแข่งแบบ PBR โดยไม่มีโลโก้แบรนด์
ชื่อผู้ผลิตและชื่อรุ่นเป็นชื่อสมมติ
สัดส่วนฟิสิกส์ใน roster ยังเป็นการประมาณตามกลุ่มรถแข่ง ความกว้างและความสูงของภาพโมเดลอาจต่างจากค่าฟิสิกส์นั้น
ไม่ใช่แบบ CAD ของผู้ผลิต และไม่ได้รับการรับรองจากผู้ผลิตหรือรายการแข่ง
ชื่อสมมติยังไม่ได้ตรวจสอบฐานข้อมูลเครื่องหมายการค้า การเปลี่ยนชื่อและลายไม่ใช่การรับรองสิทธิ์ทางกฎหมาย

| โฟลเดอร์ | คลาสอ้างอิง | จำนวน |
|---|---|---:|
| models/Formula | Formula | 11 |
| models/WEC | Hypercar 8, LMGT3 9, LMP2 1 | 18 |
| models/Rally | Rally1 3, Rally2 7, Rally3 2, Rally4 5, Rally5 2 | 19 |
| models/Stock | Cup 3, Stock 2 จำนวน 3, Truck 4 | 10 |
| models/SuperGT | GT500 3, GT300 16 | 19 |
| รวม | | 77 |

## การนำไปใช้
- หน่วยเมตริก (meter) แกน Y ขึ้น, ด้านหน้ารถ -Z ตามพิกัดในไฟล์ GLB, จุดกำเนิดกลางรถที่ระดับพื้น
- ทุกไฟล์ฝัง texture PNG สำหรับ basecolor, metallic-roughness และ emission ไว้ใน GLB ไม่ต้องใช้ texture ภายนอก
- โหนดในไฟล์: `Car_Body`, `Camera_Cockpit`, `Camera_Hood`, `Camera_Bumper`, `Camera_Chase`, `Camera_Broadcast`
- ยาง ดุม และคาลิเปอร์อยู่ใน primitive ของ `Car_Body` ตามวัสดุ `Mat_Tire_Rubber`, `Mat_Wheel_Rim`, `Mat_Brake_Caliper`
- ตอนโหลดในเกม ตัวเรนเดอร์แยก primitive ล้อเป็นจุดหมุน `Wheel_*_Suspension` → `Wheel_*_Steer` → `Wheel_*_Spin` โดยไม่เขียนทับไฟล์ต้นฉบับ
- หมุน Steer รอบ Y; หมุน Spin รอบ X; ขยับ Suspension บนแกน Y ในพิกัด GLB
- กล้องในไฟล์เป็นตำแหน่งอ้างอิงโดยประมาณ ไม่ใช่การตั้งค่าฟิสิกส์ที่ผ่านการทดสอบ
- Three.js: GLTFLoader โหลดไฟล์ แล้วเกมสร้าง pivot ล้อตอน attach
- Blender: File > Import > glTF 2.0 (.glb/.gltf). โปรแกรมจะแปลงแกนไปยัง Z-up ตามปกติ
- ค่าความยาว ความกว้าง ความสูง และฐานล้อที่ใช้ในฟิสิกส์ยังอ่านจาก roster ไม่ได้แทนที่ด้วย bounding box ของภาพ
- ข้อจำกัดของชุดนี้: ไม่มีโหนด `Rear_Wing`, `Headlamps` หรือ `Rear_Rain_Light` ในไฟล์ ไฟหน้าในเกมใช้ SpotLight ของฉาก

## ไฟล์ประกอบ
- models/manifest.json — ชื่อรุ่น ขนาดเป้าหมายโดยประมาณ พิกัดล้อ ชื่อไฟล์ และ SHA-256
- Model_Catalog.csv — โครงสร้างรายรุ่นพร้อมขนาด bounding box จริงของโมเดลและจำนวนสามเหลี่ยม
- Validation.json — ผลการตรวจสอบโครงสร้าง GLB ด้วยตัวตรวจภายใน
