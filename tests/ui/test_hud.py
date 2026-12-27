"""HUD smoke: page loads with or without src/physics/index.js."""
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HARNESS = Path(__file__).resolve().parent / 'hud.test.mjs'
CI_PLAYWRIGHT = ROOT / '.ci' / 'node_modules' / 'playwright'


class HudPageTest(unittest.TestCase):
    def test_page_smoke_adapts_to_physics_presence(self):
        self.assertTrue(HARNESS.is_file())
        self.assertTrue(
            CI_PLAYWRIGHT.exists(),
            'Install Phase 0 Playwright with: npm ci --prefix .ci --ignore-scripts --no-audit',
        )
        result = subprocess.run(
            ['node', '--test', str(HARNESS)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=180,
            check=False,
        )
        self.assertEqual(
            result.returncode,
            0,
            result.stdout + '\n' + result.stderr,
        )


if __name__ == '__main__':
    unittest.main()
