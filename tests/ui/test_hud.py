"""HUD smoke: page loads, controls exist, combined physics readout is live."""
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = Path(__file__).resolve().parent / 'page-smoke.mjs'
CI_PLAYWRIGHT = ROOT / '.ci' / 'node_modules' / 'playwright'


class HudPageTest(unittest.TestCase):
    def test_page_smoke_with_physics_module(self):
        self.assertTrue((ROOT / 'src' / 'physics' / 'index.js').exists())
        self.assertTrue(SCRIPT.is_file())
        self.assertTrue(
            CI_PLAYWRIGHT.exists(),
            'Install Phase 0 Playwright with: npm ci --prefix .ci --ignore-scripts --no-audit',
        )
        result = subprocess.run(
            ['node', str(SCRIPT)],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        self.assertEqual(
            result.returncode,
            0,
            result.stdout + '\n' + result.stderr,
        )
        self.assertIn('PASS:', result.stdout)


if __name__ == '__main__':
    unittest.main()
