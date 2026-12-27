# Phase 0 — Diao Motorsport

Linux x64, Node 24, Python 3.12, npm 11. No game code. Awaiting the full MASTER PROMPT and attachments. Local evidence under evidence/ covers the 2026-12-26 preparation run only. No release.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --only-binary=:all: -r requirements.txt
npm ci --prefix .ci --ignore-scripts --no-audit
.venv/bin/python scripts/restore.py
npm run test:all
.venv/bin/python scripts/research.py
npm --prefix .ci audit
npm run test:security
```

The installer restores 43 skills into .agents/skills and a public dataset catalog into .tools/references from six commits. It verifies ZIP SHA-256 before extracting and refuses conflicting local content. Repacked upstream archives may require manual review. Licenses go in .tools/licenses. Source selection follows the manifest. The verification-before-completion source is provisionally obra/superpowers. No automatic hook trust. Codex CLI discovery uses a temporary home. The tests exercise metadata, links, UI search, synthetic browser interaction, Python tools and research validation. Discovery does not execute each skill. Browser checks do not measure device performance.

The .tools lock is audited with `npm audit --package-lock-only` and is not installed in CI. SpannerCG is excluded from that lock because its upstream dependency tree still reports unfixed advisories. Do not add or use SpannerCG. CI dependencies live in .ci. The security check exits nonzero on known vulnerabilities, incomplete scans or errors. Python versions are pinned without hashes. See research/README.md for the research process.
