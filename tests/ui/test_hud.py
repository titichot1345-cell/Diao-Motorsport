"""Phase 1 browser smoke: page loads, drive input works, sources stay independent."""
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = Path(__file__).resolve().parent / 'page-smoke.mjs'
CI_PLAYWRIGHT = ROOT / '.ci' / 'node_modules' / 'playwright'
VITE = ROOT / 'node_modules' / 'vite'


class HudPageTest(unittest.TestCase):
    def test_page_smoke_phase1_prototype(self):
        self.assertTrue((ROOT / 'index.html').is_file())
        self.assertTrue(SCRIPT.is_file())
        self.assertTrue(
            CI_PLAYWRIGHT.exists(),
            'Install Phase 0 Playwright with: npm ci --prefix .ci --ignore-scripts --no-audit',
        )
        self.assertTrue(VITE.exists(), 'Install app packages with: npm ci')
        result = subprocess.run(
            ['node', str(SCRIPT)],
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
        self.assertIn('PASS:', result.stdout)


if __name__ == '__main__':
    unittest.main()
