# Security review 2026-12-27

The Phase 0 dependency gate passed for the audited scope. See evidence/ for the local scans.

The `.tools` lock no longer includes `@google-cloud/spannercg`. That package is unused in CI, remains forbidden, and its upstream tree still reports unfixed advisories, including a Babel pin and OpenTelemetry 1.x packages with no compatible patched release. `npm update` and a fresh install of the previous lock could not clear those findings. Removing the unused quarantined package left 0 npm advisories in `.tools`.

The separate CI lock has zero reported findings. The Python project closure has 56 packages with zero reported findings and zero skips. Scans do not cover unknown issues, every upstream script, the host environment or browser binaries. Agent Browser version was checked only. Playwright is used for browser tests.

Release remains forbidden until the later gates and user authorization are complete.
