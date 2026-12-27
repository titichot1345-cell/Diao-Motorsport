# Diao-Motorsport

เริ่มพัฒนาสไลซ์แนวตั้งขั้นต่ำแบบต้นฉบับแล้ว ตามคำอนุญาตเมื่อ 2026-12-27 งานนี้ยังเป็นการพัฒนาในสาขาเตรียมการ ไม่ใช่การเผยแพร่

Phase 5 มีระบบแข่ง Endurance ในเบราว์เซอร์แล้ว ตั้งค่า AI หลายคลาส 0–15 คัน เซสชัน Practice / Qualifying / Race พิทและตัวจำกัดความเร็ว ธง ขอบสนาม รีเพลย์ ส่งออก CSV และเสียงสังเคราะห์ ค่าเรขาคณิตพิท จังหวะ AI โทษ และโทนเสียงยังเป็นค่าประมาณ ไม่ใช่สนามหรือรถที่สำรวจจริง Buriram ใช้เรขาคณิตประมาณต้นฉบับที่สเกลตามความยาวรอบ 4554 m ที่เผยแพร่

ผลตรวจ dependency ในขอบเขตที่สแกนผ่านแล้ว การเผยแพร่ยังถูกบล็อก ดู [สถานะความปลอดภัย](docs/agents/security-status.md)

- [สเปกสไลซ์ขั้นต่ำ](docs/spec/minimal-vertical-slice.md) และ [สัญญาเชื่อมต่อของทีม](docs/spec/team-interfaces.md)
- [บันทึกการตัดสินใจ](docs/adr/README.md)
- [การติดตั้งและทดสอบ](docs/agents/README-toolchain.md)
- [ผลตรวจในเครื่อง](evidence/tests.txt) และ [สถานะความปลอดภัย](docs/agents/security-status.md)
- [ระบบวิจัย](research/README.md) และ [รายการคำถาม](research/backlog.csv)
- [มาตรฐาน](docs/agents/development-standards.md) และ [ลำดับการใช้ Skills](docs/agents/skill-workflow.md)
- [ที่มาของข้อมูลสนาม](ATTRIBUTION.md)

เทคโนโลยีในมาตรฐานยังเป็นข้อเสนอ ยังไม่ล็อก และสไลซ์นี้ไม่เพิ่มแพ็กเกจใหม่

## Run the Phase 5 prototype

```sh
npm install
npm run dev
npm run test:web
npm run build
npm run preview
```

`dev` and `preview` bind to `0.0.0.0` and use `PORT` when it is set (`5173` / `4173` otherwise). The production build writes to `dist/` with relative asset paths.

`npm test` remains the Phase 0 Python checks. Vitest lives in `npm run test:web` / `npm run test:vitest`. Full local gates: `npm run test:all` and `npm run test:security`.

Desktop: WASD or arrows, Space handbrake, Q/Z or `[`/`]` shift, R reset, C camera, M MFD, E cycle ERS, H toggle headlights, L pit limiter, Esc/P pause. Gamepad and mobile touch controls are supported.

## Architecture

- `src/core` — SI helpers and 120 Hz fixed timestep with bounded substeps
- `src/input` — keyboard and touch
- `src/data/tracks` — 7 WEC catalog circuits plus estimated Buriram
- `src/track` — metric centreline loader, surfaces, barriers, checkpoints
- `src/physics` — planar vehicle solver, selectable SI presets, estimated tyres / energy / aero / weather / RealRoad
- `src/race` — laps, sessions, flags, pit service, track limits, penalties, standings
- `src/ai` — estimated multi-class kinematic-hybrid opponents
- `src/replay` — 24 Hz ring-buffer replay and CSV telemetry
- `src/audio` — procedural Web Audio engine
- `src/ui/vehicles` — 12-car 1:1 PBR roster
- `src/render` — Three.js WebGL2 view with player and AI cars
- `src/ui` — HUD, MFD, pit overlay, replay, results, and settings

Physics owns simulation time. Rendering interpolates observed state. Switching track or car disposes the previous Three.js meshes and resets the session.

WEC-ported tracks are converted into Diao SI with `x_m = wec_x`, `y_m = -wec_z`. Real-world OSM/DEM approximations keep their ODbL attribution in `ATTRIBUTION.md` and in the garage.
