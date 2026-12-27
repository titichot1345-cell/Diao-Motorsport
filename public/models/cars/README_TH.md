# Diao Motorsport — World Racing Collection 2026
## ชุดโมเดลรถแข่งต้นฉบับ 77 แบบ

ชุดนี้เป็นไฟล์ GLB 2.0 ที่สร้างด้วยกระบวนการ 3D procedural เพื่อใช้เป็น prototype asset ในเกมแข่งรถ Diao Motorsport
ชื่อผู้ผลิตและชื่อรุ่นเป็นชื่อสมมติ ลายรถและวัสดุสร้างขึ้นใหม่ ไม่ใช้โลโก้หรือไฟล์โมเดลจากเกมอื่น
สัดส่วนเป็นการประมาณตามกลุ่มรถแข่ง ไม่ใช่แบบ CAD ของผู้ผลิต และไม่ได้รับการรับรองจากผู้ผลิตหรือรายการแข่ง
ชื่อสมมติยังไม่ได้ตรวจสอบฐานข้อมูลเครื่องหมายการค้า การเปลี่ยนชื่อและลายไม่ใช่การรับรองสิทธิ์ทางกฎหมาย

| โฟลเดอร์ | คลาสอ้างอิง | จำนวน |
|---|---|---:|
| models/Formula | Formula | 11 |
| models/WEC | Hypercar 8, LMGT3 9, LMP2 1 | 18 |
| models/Rally | Rally1 3, Rally2 7, Rally3 2, Rally4 5, Rally5 2 | 19 |
| models/Stock | Cup 3, Stock 2 จำนวน 3, Truck 4 | 10 |
| models/SuperGT | GT500 3, GT300 16 | 19 |
| รวม | | 77 |

รายการที่จัดทำคือ 77 แบบตามขอบเขตชุดคอนเซ็ปต์ ไม่ใช่รายชื่อรถทุกเบอร์ในทุกสนามของฤดูกาลจริง ตัวถังบางแบบใช้แพลตฟอร์มร่วมกันในต่างคลาส เช่น รถประเภท GT3

## การนำไปใช้
- หน่วยเมตริก (meter) แกน Y ขึ้น, ด้านหน้ารถ -Z ตามพิกัดในไฟล์ GLB, จุดกำเนิดกลางรถที่ระดับพื้น
- ทุกไฟล์รวมเรขาคณิตและ texture PNG 1024×512 พร้อม PBR materials ไว้ภายในไฟล์ ไม่ต้องใช้ texture ภายนอก
- มี mesh แยกสำหรับตัวถัง, ล้อ, ดุม, กระจก, ชิ้นส่วนแอโร และไฟ ตามชนิดรถ
- โหนดล้อแต่ละตำแหน่ง FL, FR, RL, RR: Wheel_*_Suspension → Wheel_*_Steer → Wheel_*_Spin → Tire_*, Rim_* และ Tread_* (รถแรลลี่)
- หมุน Steer รอบ Y; หมุน Spin รอบ X; ขยับ Suspension บนแกน Y ในพิกัด GLB. Engine ที่แปลงแกนตอนนำเข้าอาจใช้แกนต่างกัน
- Camera_Chase, Camera_Cockpit และ Center_Of_Mass เป็นตำแหน่งอ้างอิงโดยประมาณ ไม่ใช่การตั้งค่าฟิสิกส์ที่ผ่านการทดสอบ
- Three.js: GLTFLoader โหลดไฟล์ แล้ว scene.getObjectByName('Wheel_FL_Steer') เพื่อใช้เป็น pivot
- Blender: File > Import > glTF 2.0 (.glb/.gltf). โปรแกรมจะแปลงแกนไปยัง Z-up ตามปกติ
- Unity: ใช้ตัวนำเข้า GLTF เช่น glTFast แล้วตรวจแกน, scale, collider, rigidbody และล้อในฉากจริง
- โปรเจกต์ยังต้องเพิ่ม collider, โมเดลความเสียหาย, ฟิสิกส์ล้อ, hitboxes, LOD และตรวจการเรนเดอร์ในเกมเอง
- ใช้รูปทรง low-poly แบบ game prototype มีรายละเอียดเรียบและโค้งเป็นเหลี่ยม ไม่ใช่ high-poly photorealistic replica

## ไฟล์ประกอบ
- models/manifest.json — ชื่อรุ่น ขนาดเป้าหมายโดยประมาณ พิกัดล้อ ชื่อไฟล์ และ SHA-256
- Model_Catalog.csv — โครงสร้างรายรุ่นพร้อมขนาด bounding box จริงของโมเดลและจำนวนสามเหลี่ยมใน mesh ที่ไม่ซ้ำกัน (เมื่อใช้ mesh ล้อร่วมกัน จำนวนที่เรนเดอร์จริงสูงกว่า)
- Validation.json — ผลการตรวจสอบโครงสร้าง GLB ด้วยตัวตรวจภายใน
- Blender_Import_Report.json — ผลการนำเข้า Blender
- Preview.png — ภาพเรนเดอร์โมเดลจริง 8 แบบจากชุดนี้ (ไม่ใช่ภาพคอนเซ็ปต์ AI)
- source/ — Python generator, roster, validator และสคริปต์ Blender (ไม่ใช่ไฟล์ .blend)

## สร้างไฟล์ขึ้นใหม่
จากโฟลเดอร์ source:
```bash
python -m pip install -r requirements.txt
python generate.py ./models
python validate.py ./models
```
