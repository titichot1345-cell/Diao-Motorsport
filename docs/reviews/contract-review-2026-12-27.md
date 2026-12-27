# Contract review — 2026-12-27

ผู้ตรวจ: contract reviewer  
วันที่: 2026-12-27 (Asia/Bangkok)  
ฐาน: `phase-0/preparation` ที่ `f88d519`  
สัญญาที่ใช้ตรวจ: `docs/spec/team-interfaces.md` และ `docs/spec/minimal-vertical-slice.md` บน `cursor/architecture-contracts-2cb0` ที่ `72fd4e0`

การตรวจนี้ไม่ merge, ไม่ publish, ไม่ deploy, ไม่โพสต์ความเห็นบน GitHub และไม่เรียกด่านความปลอดภัยว่าผ่าน

ด่านความปลอดภัยยังถูกบล็อกบนทุก PR ที่ตรวจ: `npm run test:security` จบด้วย `SECURITY GATE BLOCKED` เพราะล็อก `.tools` ยังมี 13 รายการ (2 low, 11 moderate) งาน Phase 0 `validation` จึงแดงแม้ชุดทดสอบฟังก์ชันจะผ่าน นี่ไม่ใช่ใบผ่านของด่าน

## สรุปคำตัดสิน

| PR | สาขา | SHA | คำตัดสิน |
|---|---|---|---|
| [#1](https://github.com/titichot1345-cell/Diao-Motorsport/pull/1) | `cursor/toolchain-harness-ci-0ae2` | `ce0fa09` | ผ่านตามสัญญาแบบมีเงื่อนไข |
| [#2](https://github.com/titichot1345-cell/Diao-Motorsport/pull/2) | `cursor/architecture-contracts-2cb0` | `72fd4e0` | ผ่านตามสัญญาแบบมีเงื่อนไข |
| [#3](https://github.com/titichot1345-cell/Diao-Motorsport/pull/3) | `cursor/physics-minimal-slice-fbc0` | `b8a3fe9` | ผ่านตามสัญญาแบบมีเงื่อนไข |
| [#4](https://github.com/titichot1345-cell/Diao-Motorsport/pull/4) | `cursor/research-track-vehicle-identity-f51e` | `bfec73a` | ต้องแก้ก่อนรวม |
| [#5](https://github.com/titichot1345-cell/Diao-Motorsport/pull/5) | `cursor/original-ui-hud-ef6f` | `9c499e4` | ต้องแก้ก่อนรวม |

การรวมทีละคู่กับฐานปัจจุบันไม่มี conflict ของไฟล์ แต่มีช่องว่างตอนรวมสไลซ์ โดยเฉพาะชุดทดสอบ UI ที่บังคับว่าฟิสิกส์ต้องไม่มี และ harness ของ toolchain ที่ไม่เก็บชื่อไฟล์ทดสอบของ UI

ห้าม merge PR เหล่านี้จากรายงานนี้ การเผยแพร่ยังถูกห้าม

## เกณฑ์ที่ใช้

- อยู่ในพาธที่สไลซ์เป็นเจ้าของ ตามตาราง Ownership
- หน่วย SI และชื่อฟิลด์ `time_s`, `speed_m_s`, `heading_rad`, `position_m`, `mass_kg`
- API ฟิสิกส์ที่รับแล้ว: `createState`, `step(state, input, dt)`, `getSpeed`, `getReadout`
- หน้าโฮสต์โหลดได้เมื่อไม่มีฟิสิกส์ และต้องไม่พังเมื่อโมดูลหาย
- UI เป็นเจ้าของลูปเรนเดอร์ เรียก `step` ด้วยเวลาจริง อ่าน `getReadout` interpolate สอง readout ล่าสุด และแสดงเมื่อ `step_budget_exceeded`
- ข้อมูลวิจัยอยู่ใน `research/**` ติดป้าย `measured` / `estimated` / `unknown` ค่า unknown เป็น `null` และเรขาคณิตไม่ครบห้ามติดป้าย accurate
- ไม่เพิ่มแพ็กเกจรันไทม์ ไม่ล็อก Three.js / Vite
- ด่านความปลอดภัยที่ถูกบล็อกห้ามเรียกว่าผ่าน

---

## PR #1 — Toolchain harness

**คำตัดสิน: ผ่านตามสัญญาแบบมีเงื่อนไข**

ขอบเขตส่วนใหญ่ตรงเจ้าของ toolchain: `package.json`, `scripts/run-node-slice-tests.mjs`, `tests/test_toolchain.py`, `tests/toolchain/**`, `evidence/**` ไม่แตะ `src/physics`, UI, หรือบันทึกวิจัย ไม่เพิ่ม dependency

สิ่งที่ตรงสัญญา:

- `npm run test:physics` และ `test:ui` เรียก Node test runner เมื่อมีไฟล์ `*.test|spec.(mjs|cjs|js)`
- ถ้าไดเรกทอรีหายหรือว่าง จะ `SKIP` และพิมพ์ว่าไม่ใช่การผ่านของโค้ดที่ยังไม่ทำ ตามข้อ “absence of a neighbour is a degraded but valid state”
- `test:all` รวมสไลซ์แล้ว โดยไม่ต้องแก้ workflow
- `test_documents_and_scope` รับได้ทั้งประโยค Phase 0 เดิมและประโยคอนุญาตสไลซ์ของ PR #2 จึงไม่ล็อกการลงของสถาปัตยกรรม
- หลักฐานความปลอดภัยยังเขียนว่าถูกบล็อก ไม่เรียกด่านว่าผ่าน

เงื่อนไขและช่องว่าง:

1. Harness จับเฉพาะ `*.test|spec.(mjs|cjs|js)` แต่ PR #5 ส่ง `tests/ui/page-smoke.mjs` ถ้า #1 และ #5 ลงด้วยกัน `npm run test:ui` จะ `SKIP` ทั้งที่มีชุดทดสอบ UI อยู่ ชุด Python `tests/ui/test_hud.py` ยังถูก `npm test` เก็บได้ แต่คำสั่งสไลซ์ของ toolchain จะรายงานข้ามอย่างไม่ตรงความจริง
2. `docs/agents/security-status.md` ไม่อยู่ในพาธที่ตาราง Ownership ให้ toolchain เนื้อหายังคงสถานะบล็อก แต่การแก้ไฟล์นี้ควรอยู่ในรายงาน ไม่ใช่ถือเอาเอง
3. `evidence/toolchain-agent-2026-12-27-tests.txt` ยังโชว์เทสต์ harness ชุดเก่า (`test_physics_slice_skips_when_absent`) ซึ่งไม่ตรงกับ `tests/toolchain/test_node_slice_harness.py` บน HEAD
4. CI ของ HEAD ผ่าน `npm run test:all` แล้วแดงที่ `test:security` ตามที่คาด ห้ามนับ CI แดงนี้เป็นความล้มเหลวของ harness และห้ามนับเป็นด่านผ่าน

ต้องทำก่อนถือว่า toolchain พร้อมรับสไลซ์: ให้ harness รันชุดทดสอบ UI จริงของ #5 หรือให้ #5 ตั้งชื่อไฟล์ให้ตรงแพทเทิร์น แล้วอัปเดตหลักฐานให้ตรง HEAD

---

## PR #2 — Architecture contracts

**คำตัดสิน: ผ่านตามสัญญาแบบมีเงื่อนไข**

สไลซ์สถาปัตยกรรมทำครบเกณฑ์รับของ `minimal-vertical-slice.md`:

- มี `docs/spec/minimal-vertical-slice.md`, `docs/spec/team-interfaces.md` และ ADR 0001–0003
- `README.md` บอกว่าเริ่มพัฒนาสไลซ์ขั้นต่ำแล้ว และยังถูกบล็อกด้วยด่านความปลอดภัย
- `AGENTS.md` บันทึกว่าอนุญาตให้ทำสไลซ์ต้นฉบับเมื่อ 2026-12-27 และยังห้ามเผยแพร่ / merge / เรียกด่านว่าผ่าน
- รับ API ของ PR #3 ตามที่สัญญาเขียน และถอนชื่อร่าง `createSimulation` / `stepSimulation` / `readState`
- Three.js, Vite และรายการเทคโนโลยีอื่นยังเป็นข้อเสนอ ไม่ล็อก และไม่เพิ่มแพ็กเกจ
- แก้ `docs/agents/skill-workflow.md` กับ `docs/agents/development-standards.md` ตามที่สัญญาระบุว่าสถาปัตยกรรมจัดแนวสองไฟล์นี้ได้

เงื่อนไข:

1. CI ของ #2 แดงที่ `test_documents_and_scope` เพราะ `tests/test_toolchain.py` บนฐานยังบังคับประโยค `Do not create or change playable game code` สัญญาบอกว่าไฟล์เทสต์นี้เป็นของ toolchain สถาปัตยกรรมจึงไม่ควรแย่งแก้ ช่องนี้ปิดได้เมื่อ #1 ลงก่อนหรือพร้อมกัน เพราะ #1 รับทั้งสองถ้อยคำแล้ว
2. หลัง `npm test` ผ่านแล้ว CI ยังแดงที่ด่านความปลอดภัย ห้ามเรียกว่างานนี้ทำให้ด่านผ่าน
3. สัญญานี้เป็นเอกสารของสาขานี้ ยังไม่ได้อยู่บน `phase-0/preparation` การตรวจ PR อื่นใช้เอกสารบนสาขานี้ตามที่มอบหมาย

ไม่มีตัวบล็อกด้านเนื้อหาสัญญา สิ่งที่ค้างคือการลงคู่กับ toolchain และการคงสถานะด่านถูกบล็อก

---

## PR #3 — Physics minimal slice

**คำตัดสิน: ผ่านตามสัญญาแบบมีเงื่อนไข**

พาธอยู่ใน `src/physics/**` และ `tests/physics/**` ไม่แตะ UI, วิจัย, `package.json` ราก, หรือ CI การมี `src/physics/package.json` และ `tests/physics/package.json` เป็นการประกาศ ES module ในพาธของตัวเอง เพื่อไม่ต้องแก้สคริปต์ราก

API ตรงสัญญาที่รับแล้ว:

- ส่งออก `PHYSICS_HZ = 120`, `FIXED_DT_S`, `MAX_SUBSTEPS = 16`, `UNITS`
- `createState`, `step(state, input, dt)`, `getSpeed`, `getReadout`
- ฟิลด์ SI ตามชื่อที่สัญญาบังคับ
- `step` ไม่กลายพันธุ์สถานะเดิม, `dt` ต้อง finite และ `>= 0`
- สะสมเวลาแล้วอินทิเกรตทีละ `FIXED_DT_S` ทิ้งติ๊กส่วนเกิน บันทึก `dropped_time_s` และ `step_budget_exceeded`
- ไม่มีโมเดลเลี้ยว heading คงที่ตาม `createState`
- ไม่แตะ DOM, `requestAnimationFrame`, หรือนาฬิกาผนัง นอกจาก `dt`
- พารามิเตอร์เริ่มต้นติดป้าย estimated ใน `PARAM_PROVENANCE` และไม่คัดลอกค่าวิจัยมาเป็นค่าคงที่ไร้ป้าย มวลเริ่มต้น 800 kg ไม่ใช่ค่า T-421

การตรวจในเครื่องของผู้ตรวจ: `node --test tests/physics/*.test.js` ได้ 15 ผ่าน 0 ไม่ผ่าน

ช่องว่างที่ไม่ถึงขั้นปฏิเสธ API แต่ควรปิดก่อนถือว่าชุดทดสอบครบสัญญา:

1. ชุดทดสอบยังไม่เรียก `getReadout` โดยตรง ทั้งที่ UI ต้องใช้ snapshot นี้
2. ยังไม่มีเทสต์ว่า `dt` ที่ไม่ finite หรือติดลบต้องโยน และยังไม่มีเทสต์ว่าเกิน `MAX_SUBSTEPS` แล้วตั้ง `step_budget_exceeded` กับ `dropped_time_s`
3. CI ปัจจุบันยังไม่รันเทสต์ Node ของฟิสิกส์ เพราะฐานยังไม่มี harness ของ #1 ตามลำดับรวมที่สัญญาเขียนไว้
4. CI แดงที่ด่านความปลอดภัยหลัง `npm test` ผ่าน ห้ามเรียกด่านว่าผ่าน

โมเดลนี้เป็นจุดมวลประมาณการ ไม่ใช่รถที่สหสัมพันธ์แล้ว และ PR ระบุข้อจำกัดนี้ไว้ ตรงกับสไลซ์ขั้นต่ำ

---

## PR #4 — Research track and vehicle identity

**คำตัดสิน: ต้องแก้ก่อนรวม**

ส่วนที่ตรงสัญญาข้อมูล:

- `research/records.json` มี 38 รายการ สถานะ `pending` ทั้งหมด
- ทุกเรคคอร์ดมี `kind` เป็น `measured` / `estimated` / `unknown`
- ค่า `unknown` เป็น `null`
- ความยาวรอบ FIA ของ BURIRAM เก็บเป็น 4554 m แบบ measured พร้อมแหล่ง ใบอนุญาต การอ้างอิง วิธี หน่วย ความไม่แน่นอน และความเชื่อมั่น
- มวลขั้นต่ำ British F4 2026 = 605 kg กับ Spanish F4 2025 = 603 kg เก็บแยก ไมเฉลี่ย
- ความกว้าง FIA 13 m กับ MotoGP 12 m เก็บแยก
- พิกัด OSM ติด `estimated` และมี CRS `EPSG:4326` กับ datum `WGS84`
- เรขาคณิตเส้นกึ่งกลางเป็น unknown และไม่ติดป้าย accurate
- ไม่มีฟิสิกส์หรือ UI ใน PR นี้

ตัวบล็อก:

1. **เจ้าของพาธ:** สัญญาให้วิจัยเป็นเจ้าของแค่ `research/**` แต่ PR นี้เพิ่ม `data/identity.json` ซึ่งอยู่นอก `research/` และให้ `research/README.md` ชี้ไปที่ไฟล์นั้น สัญญายังบอกว่าข้อมูลวิจัยต้องอยู่ใน `research/` ห้ามคัดลอกไปที่อื่นแบบไม่มีป้าย การส่งออกเครื่องอ่านได้ต้องย้ายเข้า `research/` หรือให้สถาปัตยกรรมขยายพาธก่อน
2. **เจ้าของเทสต์:** `tests/test_research_records.py` อยู่นอก `research/**` และตาราง Ownership ให้ toolchain เป็นเจ้าของ `tests/**` ยกเว้นไดเรกทอรีเทสต์ของฟิสิกส์กับ UI วิจัยต้องไม่แก้ไฟล์ toolchain ถ้าต้องการให้ `npm test` เก็บเทสต์นี้ ต้องให้ toolchain รับไปทำ หรือย้ายเทสต์เข้าพาธที่สัญญายอม

ข้อสังเกตที่ไม่ใช่ตัวบล็อกหลัก: ค่าจากข้อบังคับการแข่งขันหลายรายการติด `estimated` ขณะที่ระยะรอบ FIA ติด `measured` ทั้งที่มาจากเอกสารทางการเช่นกัน ควรทำให้เกณฑ์ `kind` สม่ำเสมอตอนทบทวน แต่เรคคอร์ดยัง `pending` จึงยังไม่ถูกล็อกเป็นพารามิเตอร์ซิม

CI ของ #4 ผ่านชุดฟังก์ชัน 16 เทสต์ แล้วแดงที่ด่านความปลอดภัย ห้ามเรียกด่านว่าผ่าน

---

## PR #5 — Original UI HUD

**คำตัดสิน: ต้องแก้ก่อนรวม**

ส่วนที่ตรงสัญญาหน้าโฮสต์:

- มี `index.html`, `src/ui/**`, `public/**`, `tests/ui/**`
- โหลดแบบ static ES module ไม่มี bundler และไม่เพิ่มแพ็กเกจ
- ใช้ dynamic `import()` ไปที่ `/src/physics/index.js`
- ถ้าโมดูลหาย โหลดไม่สำเร็จ หรือ export ไม่ครบ หน้ายังเปิดได้ มีแบนเนอร์ภาษาไทย และไม่โชว์ความเร็วสมมติ
- เรียกเฉพาะ `createState`, `step`, `getSpeed`, `getReadout` ไม่เรียกชื่อร่างที่ถูกถอน
- ส่ง `throttle` / `brake` ในช่วง `[0, 1]` และ `dt` เป็นวินาที
- ไม่คำนวณท่าทางรถเองบนหน้า และไม่อ้างว่าลานปั้นเป็นผังสนามสำรวจ
- ภาพเป็นงานต้นฉบับโทนดินเหนียว ไม่ลอก HUD จากเกมอื่น
- CI รัน `tests/ui/test_hud.py` ผ่าน แล้วแดงที่ด่านความปลอดภัย

ตัวบล็อกตามสัญญา UI:

1. **ไม่ interpolate สอง readout ล่าสุดเพื่อวาด** สัญญาเขียนว่า UI เป็นเจ้าของลูปเรนเดอร์ เก็บสถานะ เรียก `step(state, input, frameDtS)` อ่าน `getReadout` แล้ว interpolate สองค่าล่าสุด `src/ui/main.js` อ่าน readout ปัจจุบันอย่างเดียว และก้อนดินบนลานไม่ขยับตามฟิสิกส์
2. **ไม่แสดงเมื่อซิมตามไม่ทัน** สัญญาบังคับว่าถ้า `step_budget_exceeded` เป็นจริง ต้องคงหน้าให้ตอบสนองและบอกว่าซิมตกเฟรม หน้านี้จำกัด `dt` ที่ 0.25 s ซึ่งยาวกว่า 16 ติ๊กที่ 120 Hz (`16/120 ≈ 0.133 s`) จึงเกิดงบเกินได้ แต่ไม่ได้อ่านธงนี้จากสถานะเลย
3. **ชุดทดสอบบังคับว่าฟิสิกส์ต้องไม่มี** `tests/ui/page-smoke.mjs` และ `tests/ui/test_hud.py` assert ว่า `src/physics/index.js` ต้องไม่มี สัญญาบอกว่าการไม่มีเพื่อนบ้านเป็นสถานะเสื่อมที่ยังใช้ได้ แต่เมื่อฟิสิกส์ลงแล้วหน้าและเทสต์ต้องทำงานต่อได้ ถ้า #3 กับ #5 ลงด้วยกัน `npm test` จะล้มที่ assertion นี้
4. **เจ้าของพาธ:** `docs/art/visual-direction.md` ไม่อยู่ใน `index.html`, `src/ui/**`, `public/**`, `tests/ui/**` ตามสัญญาต้องรายงานความต้องการนี้ ไม่ถือไฟล์นอกพาธ

ช่องว่างเพิ่ม: ชื่อ `page-smoke.mjs` ไม่ตรงแพทเทิร์น harness ของ #1 ตามข้อ PR #1

---

## การรวมข้าม PR

ลำดับที่สัญญาเขียน: สถาปัตยกรรม → ฟิสิกส์ → UI → วิจัยต่อเนื่อง → toolchain ต่อสายหลังมีไฟล์ สไลซ์ลงก่อนเพื่อนบ้านได้

| คู่ | ไฟล์ชนกัน | ความเสี่ยงตอนรวม |
|---|---|---|
| #1 + #2 | ไม่ชน | #1 ทำให้ `npm test` รับ `AGENTS.md` ใหม่ของ #2 ได้ |
| #1 + #3 | ไม่ชน | หลังมีทั้งคู่ harness จะรัน `tests/physics/*.test.js` ได้ |
| #1 + #5 | ไม่ชน | `test:ui` จะ SKIP เพราะชื่อ `page-smoke.mjs` |
| #3 + #5 | ไม่ชน | เทสต์ UI ของ #5 จะล้มเพราะบังคับว่าฟิสิกส์ต้องไม่มี และหน้ายังไม่ครบสัญญา interpolate / `step_budget_exceeded` |
| #4 กับสไลซ์อื่น | ไม่ชน | ยังติดพาธ `data/` และ `tests/test_research_records.py` |

ด่านความปลอดภัยยังบล็อกทุกชุดรวม ห้ามใช้ผลรวมสไลซ์เป็นเหตุเรียกด่านว่าผ่าน

## สิ่งที่รายงานนี้ไม่ทำ

- ไม่ merge PR ใด
- ไม่ publish, deploy, หรือเรียก `release:check` ว่าอนุญาตให้ส่งมอบ
- ไม่โพสต์ความเห็นบน PR #1–#5
- ไม่ทบทวนแหล่ง FIA / Tatuus ซ้ำทั้งฉบับในฐานะผู้ตรวจแหล่ง ตรวจเฉพาะป้าย หน่วย ความขัดแย้ง และการไม่ติดป้าย accurate
- ไม่ได้เปิดหน้า UI ในเบราว์เซอร์ของผู้ตรวจในรอบนี้ ใช้สัญญา โค้ด บันทึก CI และผล `node --test` ของฟิสิกส์

## คำสั่งที่ผู้ตรวจรัน

- อ่านสัญญาบน `72fd4e0` และ diff ของ PR #1–#5 เทียบ `phase-0/preparation`
- `node --test tests/physics/*.test.js` บน `b8a3fe9`: 15 ผ่าน 0 ไม่ผ่าน
- อ่านบันทึก GitHub Actions `validation` ของทั้งห้า PR: ฟังก์ชันของ #1, #3, #4, #5 ผ่านในส่วนที่ฐานรันได้; #2 ล้มที่ประโยค `AGENTS.md` เก่า; ทุก PR ล้มขั้น `test:security` ด้วย `SECURITY GATE BLOCKED`

## หมายเหตุหลังภาพตรวจ

คำตัดสินด้านบนเป็นภาพ ณ ตอนตรวจ เทียบ `phase-0/preparation` ที่ `f88d519` และ SHA ของแต่ละ PR ตามตาราง

หลังภาพนั้น มีการรวม PR #1, #2, #3 และ #4 เข้า `phase-0/preparation` แล้ว PR #5 ยังเปิดอยู่ ตัวบล็อกของ #5 จึงยังใช้ได้ โดยเฉพาะเทสต์ที่บังคับว่าฟิสิกส์ต้องไม่มี เพราะฟิสิกส์ลงฐานแล้ว

รายงานนี้ไม่ทบทวน PR #6 และไม่เรียกด่านความปลอดภัยว่าผ่าน การเผยแพร่ การติดตั้งใช้งานจริง และการ merge ยังอยู่นอกขอบเขตรายงานนี้
