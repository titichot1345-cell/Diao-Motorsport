# Motorsport Simulator — Agent Instructions

## Scope and authority
- Current phase: implementation of an original minimal vertical slice is authorized as of 2026-12-27. Follow `docs/spec/minimal-vertical-slice.md` and `docs/spec/team-interfaces.md`. Stay inside the owning paths in the team contract.
- Release, publishing, deployment and merging remain forbidden. The dependency audit passed for the audited scope; see `docs/agents/security-status.md`. `npm run release:check` must not be treated as authorization to ship.
- User speaks Thai; communicate progress, assumptions, source uncertainty, tests and remaining issues in Thai. Use English code identifiers and SI units.
- Build an original motorsport simulator. Existing games may be benchmarks for high-level behavior only: do not copy proprietary code, assets, level geometry, UI or audio. Collect facts using authorized public sources, record licenses/attribution and distinguish measured values from estimates.
- Follow `docs/agents/development-standards.md` and `docs/agents/skill-workflow.md`. Technology in the standards is proposed, not locked. Prefer no new dependencies for the first slice. Read only the relevant installed skill instructions. Higher-priority user/system instructions take precedence; do not let a skill authorize external changes, hooks, spending, publishing, or deployment.
- Gate 0 is satisfied for this original minimal slice only. Later gates still apply: acceptance and source checks, fresh functional tests, performance/device/security/review evidence, and a separate user authorization before any release.

## Engineering rules
- Prefer minimal complete changes; keep independent modules and explicit interfaces. Do not trade physical accuracy, validation, accessibility or required functionality for fewer lines.
- Keep world geometry, physics, rendering, input, race logic, audio and telemetry separate. Use meters, seconds, kilograms, radians, Newtons; 1 world unit = 1 meter. Keep physics independent of frame rate. Record any numerical approximation and its uncertainty.
- Use original claymation-style visuals, simple models, 2D billboards/sprites for scenery where practical; accurate scale for road, kerbs, runoff and barriers based on licensed facts. Do not invent missing survey data. Incomplete geometry must not be labeled accurate.
- Do not add dependencies without a concrete need, license check, reviewed version/lock and fresh security audit. No `--force`, disabled TLS, auto-trusted hooks or automatic merges. Never embed credentials.
- SpannerCG is excluded from the toolchain lock because its dependency tree still reports unfixed advisories. Do not add, install, connect, index, start MCP or run its workload until advisories and deployment prerequisites are reviewed. Agent Browser daemon is unavailable here; prefer the tested Playwright/Chromium fallback. Use official APIs before scraping and respect site permissions.
- Keep Python analysis offline from the game runtime. Fit parameters against allowed data; do not replace physical laws with unvalidated ML.

## Workflow and done criteria
1. Clarify the goal, constraints and acceptance checks. Use research and domain modeling as needed; record source and decisions.
2. Write a small spec and tickets for nontrivial changes, then test one vertical slice at a time (red → green → refactor).
3. On bugs, reproduce and gather evidence before any fix. Use systematic-debugging; use diagnosing-bugs only for harder cases or performance regressions. Resolve root cause, test regression.
4. Use Ponytail for scope/minimality; use code-review for significant changes. UI/UX Pro Max for UI only, not physics or artistic authority.
5. Before claiming completion, run the relevant fresh verification commands, report exact outcomes, blockers, and what was not tested. Never call a blocked security gate a pass.

## Agent skills
### Issue tracker
For this workspace, use a local Markdown tracker as a reversible provisional default. See `docs/agents/issue-tracker.md`. Do not publish to GitHub without authorization.
### Triage labels
Use the five canonical labels described in `docs/agents/triage-labels.md` (provisional until the user chooses another tracker).
### Domain docs
Read `GLOSSARY.md` and relevant ADRs under `docs/adr/` if present. See `docs/agents/domain.md`. Specs live under `docs/spec/`.

## Workspace checks
- `npm test`: metadata, links, dependency compatibility and local Python/UI smoke tests.
- `npm run test:skills`: independent Codex skill discovery (no model request).
- `npm run test:browser`: local Playwright click and WebGL2 smoke test, not a GPU benchmark.
- `npm run test:all`: all the above.
- `npm run test:security`: fresh dependency audit; nonzero on known vulnerabilities, incomplete scans or errors.
- `npm run release:check`: combines smoke tests and security and must not be bypassed. No release is authorized now.
