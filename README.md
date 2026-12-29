# DIAO Motorsport · Race Weekend

เกมแข่งรถอาร์เคด 3D และ 2.5D สำหรับผู้เล่นคนเดียว แข่งกับรถ AI 7 คันในเกมเดียว เลือกหมวดจากเมนูแล้วกด **เริ่มแข่ง** ได้ทันที

ดาวน์โหลด [index.html](https://github.com/titichot1345-cell/Diao-Motorsport/raw/refs/heads/main/index.html) แล้วเปิดไฟล์ในเบราว์เซอร์ ใช้งานออฟไลน์ได้ ไม่ต้องติดตั้งแพ็กเกจ

| รายการ | ประเภทรถ | ระยะต่อรอบ | รอบ |
|---|---|---:|---:|
| Harbour Street | GT3 | 2.04 กม. | 2 |
| Summit GP | F1 | 2.86 กม. | 3 |
| Cape Circuit | GT3 | 2.46 กม. | 2 |
| Midnight 24 | WEC | 3.94 กม. | 3 |
| Union Grand Prix | GT3 / F1 / WEC | 3.10 กม. | 3 |

ใช้ลูกศรหรือ WASD ควบคุมรถ กด Shift พร้อมเร่งเพื่อใช้บูสต์ของรถ WEC เบรกเพื่อเก็บพลังงานกลับ กด C เปลี่ยนระยะกล้อง 3D และ P หรือ Esc เพื่อพัก บนโทรศัพท์ใช้ปุ่มบนจอในแนวนอน ระบบบันทึกเวลารวมดีที่สุดแยกตามสนามและคลาสเมื่อเบราว์เซอร์อนุญาต

สนามสมมติและค่ารถออกแบบเพื่อการเล่น ระบบจำลองใช้เวลา 1/120 วินาทีต่อขั้น ทดสอบด้วย `node test.mjs` ซึ่งจำลองการเลือกเมนูและการขับจนจบทั้ง 7 แบบด้วย DOM และ Canvas จำลอง

## แนวทางการออกแบบ

- [Macau GP](https://github.com/awa486-nekorin/Macau-GP) สนามเมืองแคบ
- [APEX FORMULA](https://github.com/bridge-mind/apex-formula) รถสูตรและการจับเวลาต่อรอบ
- [Solstice Racing](https://github.com/SamG-Coder/solstice-racing) สนามชายฝั่ง
- [SARTHE 24 EVO](https://github.com/s87ngsr5f5-dotcom/sarthe24-evo) บูสต์ไฮบริด
- [Apex Grand Prix](https://github.com/WS-Games/apex-grand-prix) การเลือกประเภทรถและการแข่งขันหลายคลาส

โค้ด ภาพรถ และสนามสร้างขึ้นใหม่ทั้งหมด

## Phase 2 • 3D

เลือก 3D แล้วเริ่มแข่ง เมนูยังใช้ภาพตัวอย่าง 2D เมื่อเริ่มแข่งระบบจะสร้างสนาม 3D จากเส้นโค้งปิดและรถทรงเรขาคณิต เลือก 2.5D เมื่อใช้เครื่องที่ประสิทธิภาพจำกัด ระบบจะสลับกลับ 2.5D หากเริ่ม WebGL ไม่ได้

ใช้การขับขี่แบบอาร์เคดตามเส้นทาง มีการช่วยเลี้ยวตามแนวสนาม ยังไม่มีแบบจำลอง 6DOF หรือช่วงล่างรายล้อ

แก้ไข template.html และ scene.js แล้วใช้ `node build.mjs` เพื่อรวมเป็นไฟล์ index.html แบบออฟไลน์ ทดสอบทั้งสองโหมดด้วย `node test.mjs` และตรวจภาพ WebGL ใน Chrome ผ่าน `node browser-test.mjs`

ใช้ [Three.js r160](https://github.com/mrdoob/three.js/tree/r160) พร้อม [MIT License](vendor/LICENSE)
