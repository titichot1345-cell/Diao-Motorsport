# Diao-Motorsport

เริ่มพัฒนาสไลซ์แนวตั้งขั้นต่ำแบบต้นฉบับแล้ว ตามคำอนุญาตเมื่อ 2026-12-27 งานนี้ยังเป็นการพัฒนาในสาขาเตรียมการ ไม่ใช่การเผยแพร่

Phase 4 มีต้นแบบเล่นได้ในเบราว์เซอร์แล้ว เลือกได้ 12 คันในโรงรถ ตั้งค่าการแข่ง กล้อง 5 มุม MFD 6 หน้า และตัวช่วยขับ ภาพสนามเป็นสเกล 1:1 ตามโทน look-dev ต้นฉบับ ค่าเรขาคณิต ยาง พลังงาน อากาศ และ RealRoad ยังเป็นค่าประมาณ ไม่ใช่สนามหรือรถที่สำรวจจริง Buriram ใช้เรขาคณิตประมาณต้นฉบับที่สเกลตามความยาวรอบ 4554 m ที่เผยแพร่

ผลตรวจ dependency ในขอบเขตที่สแกนผ่านแล้ว การเผยแพร่ยังถูกบล็อก ดู [สถานะความปลอดภัย](docs/agents/security-status.md)

- [สเปกสไลซ์ขั้นต่ำ](docs/spec/minimal-vertical-slice.md) และ [สัญญาเชื่อมต่อของทีม](docs/spec/team-interfaces.md)
- [บันทึกการตัดสินใจ](docs/adr/README.md)
- [การติดตั้งและทดสอบ](docs/agents/README-toolchain.md)
- [ผลตรวจในเครื่อง](evidence/tests.txt) และ [สถานะความปลอดภัย](docs/agents/security-status.md)
- [ระบบวิจัย](research/README.md) และ [รายการคำถาม](research/backlog.csv)
- [มาตรฐาน](docs/agents/development-standards.md) และ [ลำดับการใช้ Skills](docs/agents/skill-workflow.md)
- [ที่มาของข้อมูลสนาม](ATTRIBUTION.md)

เทคโนโลยีในมาตรฐานยังเป็นข้อเสนอ ยังไม่ล็อก และสไลซ์นี้ไม่เพิ่มแพ็กเกจใหม่

## Run the Phase 4 prototype

```sh
npm install
npm run dev
npm run test:web
npm run build
npm run preview
```

`dev` and `preview` bind to `0.0.0.0` and use `PORT` when it is set (`5173` / `4173` otherwise). The production build writes to `dist/` with relative asset paths.

`npm test` remains the Phase 0 Python checks. Vitest lives in `npm run test:web` / `npm run test:vitest`. Full local gates: `npm run test:all` and `npm run test:security`.

Desktop: WASD or arrows, Space handbrake, Q/Z or `[`/`]` shift, R reset, C camera, M MFD, E cycle ERS, H toggle headlights, Esc/P pause. Gamepad and mobile touch controls are supported.

## Architecture

- `src/core` — SI helpers and 120 Hz fixed timestep with bounded substeps
- `src/input` — keyboard and touch
- `src/data/tracks` — 7 WEC catalog circuits plus estimated Buriram
- `src/track` — metric centreline loader, surfaces, barriers, checkpoints
- `src/physics` — planar vehicle solver, selectable SI presets, estimated tyres / energy / aero / weather / RealRoad
- `src/race` — laps and timing
- `src/ui/vehicles` — Car Designer procedural claymation rigs
- `src/render` — Three.js WebGL2 claymation view
- `src/ui` — HUD and garage / race setup overlay

Physics owns simulation time. Rendering interpolates observed state. Switching track or car disposes the previous Three.js meshes and resets the session.

WEC-ported tracks are converted into Diao SI with `x_m = wec_x`, `y_m = -wec_z`. Real-world OSM/DEM approximations keep their ODbL attribution in `ATTRIBUTION.md` and in the garage.
