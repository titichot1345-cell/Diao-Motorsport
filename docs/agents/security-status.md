# Security review 2026-12-26

Blocked. See evidence/ for the local scans. npm reports 13 affected entries (2 low and 11 moderate) in the original tool lock including the SpannerCG dependency chain. This count includes indirect effects. SpannerCG remains isolated from automation. No MCP, indexing or cloud access. No forced downgrades. Recheck upstream fixes and rerun audits before any release.

Separate CI lock has zero reported findings. Python project closure has 56 packages with zero reported findings and zero skips. Scans do not cover unknown issues, every upstream script, the host environment or browser binaries. Agent Browser version was checked only. Playwright is used for browser tests.
