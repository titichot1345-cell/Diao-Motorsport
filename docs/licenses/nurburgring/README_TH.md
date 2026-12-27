# Diao Motorsport — Formula Circuit Collection 2026
ชุดโมเดลสนามแข่ง 3D สไตล์ Stylized Low-poly รุ่น 1.0 | 27 layouts | 54 ไฟล์ GLB

## ขอบเขต
- 23 สนามที่ใช้แข่งจริงในปฏิทิน F1 2026 รวม Madrid และ Sepang (ซึ่งจัด Bahrain GP ในมาเลเซีย)
- สนามโบนัส 2 แห่ง: Bahrain International Circuit (Sakhir) และ Jeddah จากปฏิทินที่ประกาศเดิม
- Nürburgring GP Track 5.148 km และ Nordschleife 20.832 km แยกเป็น 2 layouts
- ไม่รวมรูปแบบ Nürburgring 24 ชั่วโมงที่เชื่อมสองสนาม (25.378 km) หรือสนาม F1 ในอดีตทุกสนาม
- หน่วยเมตร; 1 หน่วย GLB = 1 เมตร มาตราส่วนรถเดิมใช้ได้โดยไม่ต้องย่อสนาม

## แต่ละสนามมี 3 ไฟล์
1. `<slug>.glb` — โมเดลแสดงผลตาม geographic centerline; พื้น asphalt, ขอบถนน, kerb, runoff, gravel, barriers, catch fence, พื้นที่รอบสนาม, ต้นไม้หรืออาคารแบบ stylized, pit lane, อาคาร pit, อัฒจันทร์, grid และ gantry ตามชนิดสนาม
2. `<slug>_collision.glb` — ผิวถนนและ pit lane สำหรับนำไปสร้าง static triangle-mesh collider ใน game engine แยกจากไฟล์แสดงผล (ไม่ใช่ rigidbody ที่ตั้งค่าแล้ว; ต้องเพิ่ม collider กำแพงและสภาพแวดล้อมเอง)
3. `track.json` — centerline แบบ closed loop, ความกว้างและขอบถนนซ้าย/ขวา ณ จุด ~2.5 m, ระยะสะสม, เวกเตอร์ทิศทาง, corner annotations ที่ได้จากแหล่งข้อมูล, pit lines และ metadata ความแม่นยำ

## สิ่งที่ตรวจแล้ว
- ดูผล `Circuit_Catalog.csv`, `Validation.json` และ `Blender_Validation.json`
- เช็กโครงสร้าง GLB, index/accessor, geometry, ขอบถนนและ collision mesh, ระยะทาง 3D ของ centerline ที่คำนวณใหม่, checksum
- ระยะต่อรอบที่คำนวณจาก centerline ใน track.json ปรับสเกลแนวราบเพื่อให้ตรงกับระยะอ้างอิง; ค่าคลาดเคลื่อนเชิงตัวเลขไม่ได้แปลว่าตำแหน่งโค้งหรือผิวถนนถูกต้องระดับเซนติเมตร
- ทดสอบ Blender import และ ray samples ของ Terrain_LowPoly, Verges, Runoff_Gravel_Tarmac ที่สัดส่วน 10%, 50%, 90% ของความกว้างถนน (อ่านตัวเลขจริงในรายงาน)
- ไม่ได้ทดสอบการขับจริงใน Unity/Three.js, การชนกำแพง, น้ำหนักรถ, ยาง, lap times, การชนกันระหว่างรถ หรือ performance ของเกม

## ข้อจำกัด
- เส้นกึ่งกลางอ้างอิงข้อมูล GIS แบบเปิดและมีการ smoothing; ไม่ใช่ scan LiDAR / survey / สำเนาสนามจากเกมอื่น
- ความกว้าง: บางสนามใช้ข้อมูลความกว้างจาก TUMFTM รุ่นเก่าที่ fit กับเส้นทางได้; ส่วนอื่นใช้ tag OSM ที่เหมาะสมหรือประมาณตามคลาสสนาม ไม่ใช่การวัดขอบถนนปัจจุบันทุกเมตร
- ระดับความสูง: OpenTrackData AWS Terrain Tiles (DEM) ให้ค่าคร่าว ๆ มีการกรองยอดหลังคา/ต้นไม้และจำกัดความลาดชันด้วยค่าอ้างอิงประวัติศาสตร์; Madrid ใช้ elevation แบบสมมติเนื่องจากไม่มี DEM ในชุดข้อมูลที่ดึงได้. ค่า elevation ใน catalog คือของโมเดล ไม่ใช่ค่ารับรองของสนาม
- Banking, camber, drainage, underpasses, pit geometry, bridge, อาคารและวิวรอบสนามเป็นแบบจำลองหรือภาพประกอบ โดยเฉพาะสนามเมืองและ Madrid; Nordschleife มี Karussell/Mini-Karussell ที่ทำทางเอียงและพื้นคอนกรีตแบบประมาณจากตำแหน่ง named OSM ways ไม่ใช่ข้อมูล cross-section จริง
- Start/finish และ corner ใช้ Track Atlas/OpenTrackData เมื่อมี; source first vertex เมื่อไม่มี ซึ่งยังไม่ยืนยัน; sector checkpoints เป็นตำแหน่งสมมติตามสัดส่วนระยะ ไม่ใช่ timing line ของ FIA
- waypoints เป็นเส้นกึ่งกลางสำหรับเริ่มทำ AI ไม่ใช่ optimal racing line; ไม่มี DRS/Straight Mode แบบ verified
- Nürburgring Nordschleife แบบ standalone ไม่มี pit garage จริงตามแบบสนาม GP; pit staging area เป็นสิ่งสมมติสำหรับเกม
- วัตถุ scenery แบบ Low-poly ออกแบบขึ้นใหม่ ตำแหน่ง/จำนวน/รูปร่างไม่ใช่สำเนาอาคารหรือสนามจริง ไม่ใช้โลโก้หรืองานจากเกมอื่น

## พิกัดและการใช้งานในเกม
- GLB: X ตะวันออก, Y สูง, Z ใต้, จุดกำเนิดที่ centerline บริเวณ start/finish โดยประมาณ; relative altitude (ไม่ใช่ sea level). pit line/road มีความสูงในพิกัดเดียวกัน
- Three.js: GLTFLoader โหลด <slug>.glb; โหลด track.json เพื่อสร้าง lap progress และ AI. ใช้ collision GLB เป็น static triangle mesh ใน physics engine โดยไม่ render ซ้ำ.
- Unity: import GLB (เช่น glTFast); ตั้ง axis conversion ให้สอดคล้องกับ model รถ, กำหนด scale=1, เพิ่ม MeshCollider (static non-convex), physics material และ spawn จาก Grid_01...Grid_22. ตรวจว่า engine แปลง forward axes ตามที่ต้องการ.
- Blender: File > Import > glTF 2.0. Blender เปลี่ยนพิกัดเป็น Z-up; สคริปต์ใน source ช่วยสร้าง/ตรวจ/เรนเดอร์ (ไม่ได้ส่ง .blend ทุกสนาม)
- แนะนำให้ทำ LOD/แบ่ง tile/streaming และทดสอบบนมือถือก่อนนำทั้งสนามเข้าฉาก เช่น Nordschleife มีขนาดใหญ่กว่า F1 layouts ทั่วไป

## ภาพประกอบ
previews/ แสดงโมเดลที่สร้างขึ้นจริงจาก Blender รวมภาพ close-up กับโมเดลรถจากชุด Diao เดิมในฉากทดสอบเท่านั้น (รถไม่ได้ฝังอยู่ใน GLB สนาม)

## สร้างไฟล์ใหม่
ในโฟลเดอร์ source:
```bash
pip install numpy scipy
python gen.py ../tracks
python validate.py ../tracks
```
ไฟล์ centerline และ source GIS เก็บอยู่ใน source; อย่าลบเครดิตและเงื่อนไขสิทธิ์ข้อมูลใน Sources.md และไฟล์ LICENSE/ATTRIBUTION.
