# รายงานวิจัยยางและผิวทาง — Chang International Circuit / Buriram และ Tatuus T-421 Formula 4

**วันที่เข้าถึงแหล่งข้อมูล:** 2026-12-27  
**หัวข้อ:** `surface`, `tyres`  
**ไฟล์บันทึกโครงสร้าง:** `research/records-tyres-surface.json` (44 รายการ, สถานะ `pending` ทั้งหมด)  
**ขอบเขต:** เฉพาะข้อเท็จจริงสาธารณะที่อ้างอิงได้และสามารถบันทึกสิทธิ์ได้ — ไม่มีข้อมูลสำรวจสนามที่สร้างขึ้นเอง และไม่คัดลอกไฟล์เกมหรือชุดข้อมูลที่ข้อจำกัดสิทธิ์ไม่ชัด

---

## สรุปผู้บริหาร

1. **สนาม Chang International Circuit (บุรีรัมย์)** — ผัง Grand Prix ยาว **4554 m**, เกรด FIA **1**, ความกว้างอ้างอิง FIA **13 m**, จำนวนโค้ง **12** (แหล่งรอง Wikipedia/Wikidata สอดคล้อง FIA) ผิวทางระบุเป็น **ลาดยางมะตอย** ระดับเชิงคุณภาพ แต่ **ไม่มี** ค่าสัมประสิทธิ์ยึดเกาะ โปรไฟล์ความสูง/ความเอียง หรือมิติขอบ/curb แบบสำรวจที่เปิดสิทธิ์ชัดในชุดแหล่งที่ตรวจ
2. **รถ Tatuus T-421 (FIA F4)** — ขอบเขตยาง/ล้อจาก **FIA Appendix J Art. 274** และคู่มือ T-421 (มิติล้อ 8×13 นิ้วหน้า, 10×13 นิ้วหลัง, แรงบิดน็อตล้อ 220 N·m) มวล homologation รวมชุดล้อยาง **30 kg** สำหรับการชั่งตามกฎ
3. **บริบทการแข่ง F4 ที่บุรีรัมย์ (2025)** — **Formula 4 South East Asia (F4 SEA)** ใช้ T-421 และยางควบคุม **Giti GitiCompete GTR1** ขนาด **180/550-13** (หน้า) และ **240/570-13** (หลัง) — **ต่างจาก** แพ็กเกจ **Pirelli P Zero DMA / Cinturato WSA** (200/540-13 / 250/575-13) ที่ใช้ใน F4 ยุโรปหลายแชมป์ จำเป็นต้องเลือกโปรไฟล์ยางให้ตรงกับชุดแข่งที่จำลอง

---

## 1. ผิวทางและสนาม (topic: `surface`)

### 1.1 ข้อมูลที่วัด/ยืนยันจากแหล่งปฐมภูมิ

| สนาม/ฟิลด์ | ค่า (SI) | kind | แหล่งหลัก |
| --- | --- | --- | --- |
| ความยาวรอบ GP | 4554 m | measured | [รายชื่อสนาม FIA (2026-03-31)](https://www.fia.com/system/files/documents/circuits_fia20260331_0.pdf) |
| เกรดใบอนุญาต | 1 (Grade 1) | measured | เอกสาร FIA เดียวกัน |
| ความกว้างอ้างอิง | 13 m | measured | เอกสาร FIA เดียวกัน |
| จำนวนโค้ง GP | 12 | measured | [Wikipedia — Buriram International Circuit](https://en.wikipedia.org/wiki/Buriram_International_Circuit) (CC BY-SA 4.0) |
| ความยาวผัง D | 3126 m | measured | Wikipedia (CC BY-SA 4.0) |
| พิกัด WGS84 | 14.962844°N, 103.084998°E | measured | [Wikidata Q16307503](https://www.wikidata.org/wiki/Q16307503) (CC0) |

หมายเหตุ: เอกสาร FIA ระบุฝั่ง pole position เป็น **Left** สำหรับ Buriram; ทิศวิ่งแข่งขัน clockwise ตามแหล่งรอง (Wikipedia / FIA ข่าว F4/SEA)

### 1.2 สิ่งที่ยัง `unknown` (ค่า null ใน JSON)

| ฟิลด์ | เหตุผล |
| --- | --- |
| `peak_grip_friction_coefficient` | ไม่พบแผนที่ grip / ค่า μ ที่แจกจ่ายสาธารณะภายใต้สิทธิ์ชัด |
| `longitudinal_grade_profile` | ไม่มีสำรวจความสูง+CRS/datum สาธารณะจากผู้จัดสนาม |
| `transverse_banking_profile` | เช่นเดียวกัน — ไม่มีมุม banking รายสถานี |
| `kerb_height_profile` | ไม่มี CAD/as-built curb สาธารณะ |
| `pavement_material_class` | ทราบเชิงคุณภาพว่าเป็น asphalt แต่ไม่มีรหัสผสม/ความแข็งที่อ้างอิงเป็นเลข SI ได้ |

---

## 2. ยางและล้อ — Tatuus T-421 / FIA F4 (topic: `tyres`)

### 2.1 กรอบกฎ FIA (ใช้ร่วมกับทุกแชมป์ F4 บนตัวถัง T-421)

| ฟิลด์ | ค่า (SI) | kind | แหล่ง |
| --- | --- | --- | --- |
| มวลชุดล้อ+ยาง (สภาพชั่ง homologation) | 30.0 kg | measured | [FIA F4 Homologation Regulations (2025-12-10)](https://www.fia.com/system/files/documents/2026_fia_formula_4_homologation_regulations_issue_1.0_-_2025.12.10.pdf) |
| มวลรถไม่รวมนักแข่ง (ขอบเขต) | 500–575 kg | measured | เอกสาร homologation |
| ความกว้างล้อพร้อมยางหน้า (ขั้นต่ำ–สูงสุด) | 0.20–0.25 m | measured | [FIA Appendix J Art. 274 (2026)](https://www.fia.com/system/files/documents/2026_fia_formula_4_technical_regulations_app.j_-_art.274a_-_issue_1.1_-_2025.12.10.pdf) |
| ความกว้างล้อพร้อมยางหลัง | 0.24–0.29 m | measured | เอกสาร FIA |
| เส้นผ่านศูนย์กลาง bead | 0.33 m (±0.0025 m) | measured | เอกสาร FIA |
| มวลขั้นต่ำของ rim | 5 kg | measured | เอกสาร FIA |

### 2.2 มิติตัวถังที่เกี่ยวกับยาง (Tatuus T-421 User Manual v4.0.0)

| ฟิลด์ | ค่า (SI) | kind |
| --- | --- | --- |
| ฐานล้อ (wheelbase) | 2.8 m | measured |
| สนามหน้า (front track) | 1.515 m | measured |
| สนามหลัง (rear track) | 1.47 m | measured |
| ขนาด rim | 0.2032 m × 13 in (หน้า), 0.254 m × 13 in (หลัง) | measured |
| แรงบิดน็อตล้อ | 220 N·m | measured |

แหล่ง: [T-421 User Manual (ACI Sport hosting)](https://www.acisport.it/public/2026/pdf/F4/2026_8370System.String%5B%5D/T421_User_Manual_v4.0.0_t421_user_manual_v4.0.0.pdf) — **สิทธิ์: unknown** (โฮสต์สมาคมกีฬา; ใช้เฉพาะตัวเลขที่เผยแพร่)

### 2.3 แพ็กเกจยาง Pirelli (F4 ยุโรป / อ้างอิงมาตรฐาน T-421 + Pirelli)

| รายการ | ค่า | หมายเหตุ |
| --- | --- | --- |
| ขนาด slick แห้ง | 200/540-13 (หน้า), 250/575-13 (หลัง) | [British F4 Technical Regulations 2026](https://txweb.blob.core.windows.net/files-barc/championship%20regulations/british%20f4/2026-Published-British-F4-Technical-Regulations.pdf) — compound P Zero DMA / wet WSA |
| ความดันขั้นต่ำ (หน้า/หลัง) | 120000 Pa / 110000 Pa | [Pirelli F4 CEZ 2026 Technical Booklet](https://www.f4-cez.com/wp-content/uploads/2026/01/Pirelli-Data-Package-F4-CEZ-2026_P_Book-F4-CEZ-2026.pdf) (1.2 bar / 1.1 bar) |
| เป้าหมายความดันร้อน | 140000 Pa | เอกสารเดียวกัน (1.4 bar) |
| camber สถิติติดลบสูงสุด (หน้า) | 4.0 deg | เอกสารเดียวกัน |
| มวลขั้นต่ำรถ+นักแข่ง (ตัวอย่างแชมป์) | 605 kg | British F4 Technical Regs |

**ข้อจำกัดสิทธิ์:** แผ่นข้อมูลยางรายละเอียดของ Pirelli บางไฟล์ประทับ **Confidential** — รายงานนี้ **ไม่** คัดลอกเส้นโค้ง indoor test; บันทึกเป็น `unknown` ใน `tyre-pirelli-007`

### 2.4 แพ็กเกจยาง Giti — F4 SEA / F4 Middle East (บริบทไทยที่ Buriram 2025)

| รายการ | ค่า | kind | แหล่ง |
| --- | --- | --- | --- |
| ผู้จัดหายาง F4 SEA | Giti | ข้อความ (บันทึก `unknown` ค่าตัวเลข) | [f4sea.com ข่าว 2025-05-02](https://www.f4sea.com/NEWS/11897) |
| ขนาด slick | 180/550-13 / 240/570-13 | measured | [Giti news — F4 2023](https://www.giti.com/news/returning-to-a-familiar-track-giti-tire-spotted-as-official-race-tires-at-the-2023-formula-4-races) |
| ความดันสูงสุดผู้ผลิต (ตัวอย่างขนาด) | 120000 Pa | measured | [GitiCompete GTR1 spec table](https://cn.giti.com/pattern/ChinaPattern000635) |
| น้ำหนักบรรทุกสูงสุด (240/570-13) | 300 kg | measured | ตาราง Giti |
| มวลขั้นต่ำรถ+นักแข่ง (ไม่มีน้ำมัน) | 600 kg | **estimated** | อนุมานจาก [F4 ME Sporting Regulations 2025](https://www.emso.ae/wp-content/uploads/2025/09/2025-F4-ME-Sporting-Regulations_Clean_V1_Dec.9.pdf) รอบเดียวกับโปรโมเตอร์ TopSpeed — **ยังไม่มี SR F4 SEA 2025 ที่เผยแพร่สาธารณะให้ยืนยันโดยตรง** |

รายละเอียดรถ F4 SEA (ล้อ O.Z. 8×13 / 10×13): [หน้า CAR — f4sea.com](https://www.f4sea.com/saichejieshao)

---

## 3. การแยกบริบทสำหรับ Diao-Motorsport

| เป้าหมายจำลอง | ยางที่ควรอ้างอิง | เหตุผล |
| --- | --- | --- |
| F4 SEA รอบ Buriram (2025) | Giti GTR1 180/550-13 & 240/570-13 | ยางควบคุมจริงของแชมป์ที่วิ่งที่ Chang Circuit |
| เส้นทาง FIA F4 / British F4 / F4 CEZ | Pirelli DMA/WSA 200/540-13 & 250/575-13 | มาตรฐาน T-421 + Pirelli ที่มีพารามิเตอร์ความดันเผยแพร่ |
| TSS GT3/GT4 ที่สนามเดียวกัน | Pirelli (คนละหมวด) | SRO/TSS 2025 — **นอกขอบเขต F4** |

---

## 4. สิทธิ์และความเชื่อมั่น

- **สิทธิ์ชัด:** Wikipedia/Wikidata (CC BY-SA 4.0 / CC0), เอกสาร FIA ที่เผยแพร่บน fia.com (ลิขสิทธิ์ FIA — อ้างอิงข้อเท็จจริง)
- **สิทธิ์ไม่ชัด (`unknown` ใน JSON):** คู่มือ Tatuus บน acisport.it, ระเบียบแชมป์บน txweb/emso, แพ็กเกจ Pirelli/Giti บนเว็บโปรโมเตอร์ — ใช้เป็น **pending** เท่านั้น จนกว่าทีมจะตรวจสิทธิ์รายชุด
- **ไม่นำเข้า:** ไฟล์เกม, telemetrry ส่วนตัว, หรือสำรวจสนามที่ไม่มีใบอนุญาต

---

## 5. รายการ `unknown` ที่ยังต้องปิด (สรุป)

### ผิวทาง (Buriram GP)
- โปรไฟล์ความสูงและความเอียงตามสถานี `s`
- มุม banking และความกว้างผิวจราจรจริงรายจุด
- มิติ curb/run-off และสัมประสิทธิ์ยึดเกาะ (แห้ง/เปียก/สึกหรอ)
- ชนิดผสมยางมะตอยและอุณหภูมิผิวจากการวัด

### ยาง (F4 ที่ไทย)
- ความดันขั้นต่ำ/เป้าหมายร้อนของ **Giti** สำหรับ event (ไม่มี booklet สาธารณะเทียบเท่า Pirelli CEZ)
- โมเดลกำลังด้านข้าง/ยาว (Pacejka หรือเทียบเท่า) และความสัมพันธ์อุณหภูมี–ความดัน–การสึก
- ขีดจำกัด camber สำหรับ Giti ใน F4 SEA
- ยืนยันมวลขั้นต่ำ **โดยตรง** จาก Sporting Regulations F4 SEA 2025 (ปัจจุบันอนุมานจาก F4 ME)

### ยาง (Pirelli F4)
- เส้นโค้ง indoor test ที่เอกสารระบุ Confidential — ต้องขอใบอนุญาตจาก Pirelli/แชมป์หากต้องใช้ในสิม

---

## 6. ขั้นตอนถัดไปที่แนะนำ (Phase 0)

1. ขอ/ดาวน์โหลด **Sporting + Technical Regulations F4 SEA 2025** จากโปรโมเตอร์เพื่อยืนยันมวลและข้อห้าม pre-heat ยาง
2. สอบถาม **BRIC** หรือแหล่งสำรวจที่อนุญาตสำหรับ DSM/ผิวทาง + CRS (เช่น WGS84 + ระดับอ้างอิง)
3. ตัดสินใจ **ADR** ว่าจำลอง F4 SEA (Giti) หรือ F4 FIA generic (Pirelli) เป็นค่าเริ่มต้นของผลิตภัณฑ์
4. นำรายการที่ `reviewed` แล้วเข้า `records.json` หลักตามกระบวนการใน `research/README.md` (งานแยกจาก PR นี้)

---

*รายงานจัดทำโดย agent วิจัยยางและผิวทาง Diao-Motorsport — Phase 0*