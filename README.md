# Diao-Motorsport

เริ่มพัฒนาสไลซ์แนวตั้งขั้นต่ำแบบต้นฉบับแล้ว ตามคำอนุญาตเมื่อ 2026-12-27 งานนี้ยังเป็นการพัฒนาในสาขาเตรียมการ ไม่ใช่การเผยแพร่

Phase 1 มีต้นแบบเล่นได้ในเบราว์เซอร์แล้ว ขับรถสไตล์ claymation บนวงจร**สังเคราะห์** ค่าเรขาคณิตและตัวรถเป็นค่าประมาณ ไม่ใช่สนามหรือรถที่สำรวจจริง

ผลตรวจ dependency ในขอบเขตที่สแกนผ่านแล้ว การเผยแพร่ยังถูกบล็อก ดู [สถานะความปลอดภัย](docs/agents/security-status.md)

- [สเปกสไลซ์ขั้นต่ำ](docs/spec/minimal-vertical-slice.md) และ [สัญญาเชื่อมต่อของทีม](docs/spec/team-interfaces.md)
- [บันทึกการตัดสินใจ](docs/adr/README.md)
- [การติดตั้งและทดสอบ](docs/agents/README-toolchain.md)
- [ผลตรวจในเครื่อง](evidence/tests.txt) และ [สถานะความปลอดภัย](docs/agents/security-status.md)
- [ระบบวิจัย](research/README.md) และ [รายการคำถาม](research/backlog.csv)
- [มาตรฐาน](docs/agents/development-standards.md) และ [ลำดับการใช้ Skills](docs/agents/skill-workflow.md)

เทคโนโลยีในมาตรฐานยังเป็นข้อเสนอ ยังไม่ล็อก และสไลซ์นี้ไม่เพิ่มแพ็กเกจใหม่

## Run the Phase 1 prototype

```sh
npm install
npm run dev
npm run test:web
npm run build
npm run preview
```

`dev` and `preview` bind to `0.0.0.0` and use `PORT` when it is set (`5173` / `4173` otherwise). The production build writes to `dist/` with relative asset paths.

`npm test` remains the Phase 0 Python checks. Vitest lives in `npm run test:web` / `npm run test:vitest`.

Desktop: WASD or arrows, Space handbrake, R reset, C camera. Mobile: on-screen steer, pedals, camera, and reset.

## Architecture

- `src/core` — SI helpers and 120 Hz fixed timestep with bounded substeps
- `src/input` — keyboard and touch
- `src/track` — metric centreline, surfaces, barriers, checkpoints
- `src/physics` — planar vehicle solver
- `src/race` — laps and timing
- `src/render` — Three.js WebGL2 claymation view
- `src/ui` — HUD

Physics owns simulation time. Rendering interpolates observed state.
