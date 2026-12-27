# Diao-Motorsport

เริ่มพัฒนาสไลซ์แนวตั้งขั้นต่ำแบบต้นฉบับแล้ว ตามคำอนุญาตเมื่อ 2026-12-27 งานนี้ยังเป็นการพัฒนาในสาขาเตรียมการ ไม่ใช่การเผยแพร่

เปิดเกมในเบราว์เซอร์จากรากคลัง:

```sh
npm start
```

แล้วเปิด `http://127.0.0.1:4173/` กด `W` หรือปุ่มเร่งเพื่อขับบนลานตรงสังเคราะห์ ความเร็วและตำแหน่งมาจากโมดูลจำลอง ลานนี้ไม่ใช่ผังสนามสำรวจ และหน้านี้ยังไม่ใช่การเผยแพร่

ผลตรวจ dependency ในขอบเขตที่สแกนผ่านแล้ว การเผยแพร่ยังถูกบล็อก ดู [สถานะความปลอดภัย](docs/agents/security-status.md)

- [สเปกสไลซ์ขั้นต่ำ](docs/spec/minimal-vertical-slice.md) และ [สัญญาเชื่อมต่อของทีม](docs/spec/team-interfaces.md)
- [บันทึกการตัดสินใจ](docs/adr/README.md)
- [การติดตั้งและทดสอบ](docs/agents/README-toolchain.md)
- [ผลตรวจในเครื่อง](evidence/tests.txt) และ [สถานะความปลอดภัย](docs/agents/security-status.md)
- [ระบบวิจัย](research/README.md) และ [รายการคำถาม](research/backlog.csv)
- [มาตรฐาน](docs/agents/development-standards.md) และ [ลำดับการใช้ Skills](docs/agents/skill-workflow.md)

เทคโนโลยีในมาตรฐานยังเป็นข้อเสนอ ยังไม่ล็อก และสไลซ์นี้ไม่เพิ่มแพ็กเกจใหม่
