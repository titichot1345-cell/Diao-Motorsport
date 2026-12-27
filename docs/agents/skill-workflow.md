# Skill Workflow (สถานะ: แนวทางที่กำหนดสำหรับ workspace)

| ขั้นตอน | ตัวหลัก | ตัวเสริม | หลักฐานก่อนผ่าน |
|---|---|---|---|
| 1. Discovery | grill-me / grill-with-docs | research, domain-modeling | เป้าหมาย, ข้อจำกัด, แหล่งข้อมูล |
| 2. Design | to-spec | codebase-design, to-tickets | spec, acceptance criteria, dependency graph |
| 3. Data research | research | Scrapling, scikit-learn, public datasets | origin, date, license, measured/estimated flag |
| 4. UI design | ui-ux-pro-max | design-system, ui-styling, design | accessibility, input, mobile layouts; original art |
| 5. Implementation (หลังอนุญาต) | tdd | ponytail, implement | failing test → minimal passing change → regression |
| 6. Debug | systematic-debugging | diagnosing-bugs for hard issues | reproduction, root cause, targeted fix |
| 7. Review | code-review | ponytail-review, ponytail-audit as appropriate | spec and standards checks; no duplicate review by default |
| 8. Verification | verification-before-completion | browser smoke tests, audit | fresh outputs and actual pass/fail |
| 9. Handoff | handoff / retro | pr when repo exists | change summary, limitations, next steps |

ทุกครั้งเลือกเฉพาะ Skill ที่เกี่ยวข้อง ไม่เรียกทั้ง 43 ตัวพร้อมกัน; user-invoked skills remain manual where marked; activating an automated hook is not implied by installing a SKILL.md. No automatic PR/merge, external issue, cloud setup or subagent work without applicable authorization. `setup-matt-pocock-skills` formal interactive setup remains optional; this workspace has provisional local defaults rather than a confirmed remote tracker.

## Development gates
- Gate 0: satisfied on 2026-12-27 for the original minimal slice. Implementation of that slice may proceed. Release remains blocked.
- Gate 1: acceptance criteria and source/license checks.
- Gate 2: implementation and fresh functional tests.
- Gate 3: performance, device, security and review evidence.
- Gate 4: user authorizes release. Fail or incomplete security scans block release.
