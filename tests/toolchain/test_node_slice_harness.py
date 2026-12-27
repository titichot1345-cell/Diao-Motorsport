"""Harness checks for optional Node slice test directories (physics, UI)."""
import subprocess
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / 'scripts/run-node-slice-tests.mjs'


class NodeSliceHarnessTest(unittest.TestCase):
    def _run(self, rel_dir):
        return subprocess.run(
            ['node', str(RUNNER), rel_dir],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=30,
        )

    def test_physics_slice_skips_when_absent(self):
        p = self._run('tests/physics')
        self.assertEqual(p.returncode, 0)
        self.assertIn('SKIP', p.stdout)
        self.assertIn('no slice tests executed', p.stdout)

    def test_ui_slice_skips_when_absent(self):
        p = self._run('tests/ui')
        self.assertEqual(p.returncode, 0)
        self.assertIn('SKIP', p.stdout)
        self.assertIn('no slice tests executed', p.stdout)


if __name__ == '__main__':
    unittest.main()