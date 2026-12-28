# Diao-Motorsport

เริ่มพัฒนาสไลซ์แนวตั้งขั้นต่ำแบบต้นฉบับแล้ว ตามคำอนุญาตเมื่อ 2026-12-27 งานนี้ยังเป็นการพัฒนาในสาขาเตรียมการ ไม่ใช่การเผยแพร่

ชุดนี้ใช้รถ GLB ต้นฉบับ 77 คัน ฟิสิกส์ 6DOF ที่ 120 Hz สนาม Nürburgring GP / Nordschleife จากแพ็กที่แนบ เกียร์อัตโนมัติ/ธรรมดา ระดับความยากผู้เล่น 5 ระดับ ปุ่มช่วยขับแยก เส้นแข่งเปิด-ปิดได้ และ AI 5 ระดับ ค่าฟิสิกส์ เรขาคณิตพิท และจังหวะ AI ยังเป็นค่าประมาณ ไม่ใช่ค่าสำรวจ

ผลตรวจ dependency ในขอบเขตที่สแกนผ่านแล้ว การเผยแพร่ยังถูกบล็อก ดู [สถานะความปลอดภัย](docs/agents/security-status.md)

- [สเปกสไลซ์ขั้นต่ำ](docs/spec/minimal-vertical-slice.md) และ [สัญญาเชื่อมต่อของทีม](docs/spec/team-interfaces.md)
- [บันทึกการตัดสินใจ](docs/adr/README.md)
- [การติดตั้งและทดสอบ](docs/agents/README-toolchain.md)
- [ผลตรวจในเครื่อง](evidence/tests.txt) และ [สถานะความปลอดภัย](docs/agents/security-status.md)
- [ระบบวิจัย](research/README.md) และ [รายการคำถาม](research/backlog.csv)
- [มาตรฐาน](docs/agents/development-standards.md) และ [ลำดับการใช้ Skills](docs/agents/skill-workflow.md)
- [ที่มาของข้อมูลสนาม](ATTRIBUTION.md) และ [เครดิตเสียงเครื่องยนต์จริง](CREDITS.md)

เทคโนโลยีในมาตรฐานยังเป็นข้อเสนอ ยังไม่ล็อก และสไลซ์นี้ไม่เพิ่มแพ็กเกจใหม่

## Run the Phase 5 prototype

```sh
npm install
npm run dev
npm run test:web
npm run build
npm run preview
```

`dev` and `preview` bind to `0.0.0.0` and use `PORT` when it is set (`5173` / `4173` otherwise). The production build writes to `dist/` with relative asset paths (`vite` `base: "./"`), so the same folder works at `/`, under `/Diao-Motorsport/`, and from the downloaded build.

`.github/workflows/build-game.yml` builds that folder on pushes to `main`, uploads the `diao-motorsport-web-build` artifact, and deploys GitHub Pages. The repository must set the Pages source to GitHub Actions before the deploy job can publish `https://titichot1345-cell.github.io/Diao-Motorsport/`. Publishing that site is not a release authorization.

`npm test` remains the Phase 0 Python checks. Vitest lives in `npm run test:web` / `npm run test:vitest`. Full local gates: `npm run test:all` and `npm run test:security`.

Desktop: WASD or arrows, Space handbrake, Q/Z or `[`/`]` shift, R reset, C camera, M MFD, E cycle ERS, H toggle headlights, L pit limiter, T racing line, 1–6 assist toggles, Esc/P pause. Gamepad and mobile touch controls are supported.

## Architecture

- `src/core` — SI helpers and 120 Hz fixed timestep with bounded substeps
- `src/input` — keyboard and touch
- `src/data/tracks` — WEC catalog circuits, estimated Buriram, and all 27 Formula Circuits 2026 pack tracks
- `src/data/cars` — 77 GLB roster across Formula, WEC, SuperGT, Rally, and Stock
- `src/track` — metric centreline loader, surfaces, barriers, checkpoints, racing line
- `src/physics` — 6DOF rigid-body solver, class presets, auto/manual gearbox, assists
- `src/race` — laps, sessions, flags, pit service, track limits, penalties, standings, Time Trial records, Championship
- `src/ai` — estimated multi-class opponents with 60–120% skill
- `src/replay` — 24 Hz pose capture, 120 Hz input replay, Time Trial ghosts, and CSV telemetry
- `src/audio` — class-distinct procedural Web Audio engine and surface tire scrub
- `src/render` — Three.js WebGL2 view, lazy GLB cars/tracks, racing-line ribbon, pooled surface VFX
- `src/ui` — HUD, MFD, pit overlay, replay, results, and settings

Physics owns simulation time. Rendering interpolates observed state. Switching track or car disposes the previous Three.js meshes and resets the session.

WEC-ported tracks are converted into Diao SI with `x_m = wec_x`, `y_m = -wec_z`. Real-world OSM/DEM approximations keep their ODbL attribution in `ATTRIBUTION.md` and in the garage.
