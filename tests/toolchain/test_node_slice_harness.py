"""Contract tests for scripts/run-node-slice-tests.mjs (optional physics/UI slices)."""
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RUNNER = ROOT / 'scripts/run-node-slice-tests.mjs'
SKIP_NOT_PASS = 'not a pass of unimplemented code'


class NodeSliceHarnessTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls._tmpdir = tempfile.TemporaryDirectory(prefix='slice-harness-', dir=ROOT / 'tests/toolchain')
        base = Path(cls._tmpdir.name)
        cls.rel_missing = base.relative_to(ROOT).joinpath('no-such-dir').as_posix()
        cls.rel_empty = (base / 'empty').relative_to(ROOT).as_posix()
        cls.rel_with_tests = (base / 'with-tests').relative_to(ROOT).as_posix()
        (base / 'empty').mkdir()
        with_tests = base / 'with-tests'
        with_tests.mkdir()
        (with_tests / 'harness.fixture.test.mjs').write_text(
            "import test from 'node:test';\n"
            "import assert from 'node:assert/strict';\n"
            "test('harness fixture', () => assert.equal(1, 1));\n",
            encoding='utf-8',
        )

    @classmethod
    def tearDownClass(cls):
        cls._tmpdir.cleanup()

    def _run(self, rel_dir):
        return subprocess.run(
            ['node', str(RUNNER), rel_dir],
            cwd=ROOT,
            capture_output=True,
            text=True,
            timeout=60,
        )

    def test_missing_directory_skips_with_contract_message(self):
        p = self._run(self.rel_missing)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn('SKIP', p.stdout)
        self.assertIn('absent', p.stdout)
        self.assertIn('no slice tests executed', p.stdout)
        self.assertIn(SKIP_NOT_PASS, p.stdout)

    def test_empty_directory_skips_without_claiming_implemented_tests(self):
        p = self._run(self.rel_empty)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertIn('SKIP', p.stdout)
        self.assertIn('no Node test files', p.stdout)
        self.assertIn('no slice tests executed', p.stdout)
        self.assertNotIn('RUN: node --test', p.stdout)

    def test_present_test_files_run_node_test_not_skip(self):
        p = self._run(self.rel_with_tests)
        self.assertEqual(p.returncode, 0, p.stderr)
        self.assertNotIn('SKIP', p.stdout)
        self.assertIn('RUN: node --test', p.stdout)
        self.assertRegex(p.stdout, r'RUN: node --test 1 file\(s\)')


if __name__ == '__main__':
    unittest.main()