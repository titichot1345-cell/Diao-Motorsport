"""Checks for the Phase 0 track/vehicle identity slice. Does not claim source review."""
import json
import unittest
from pathlib import Path

from scripts.research import ROOT, validate

REPO = Path(__file__).resolve().parents[1]
KINDS = {'measured', 'estimated', 'unknown'}


def _numeric_fields(node, acc=None):
    if acc is None:
        acc = []
    if isinstance(node, dict):
        if 'kind' in node and 'field' in node:
            acc.append(node)
        for value in node.values():
            _numeric_fields(value, acc)
    elif isinstance(node, list):
        for item in node:
            _numeric_fields(item, acc)
    return acc


class ResearchRecordsTest(unittest.TestCase):
    def test_records_validate(self):
        rows = json.loads((ROOT / 'records.json').read_text())
        self.assertGreaterEqual(len(rows), 30)
        self.assertEqual(validate(rows), len(rows))
        self.assertTrue(all(r['status'] == 'pending' for r in rows))
        self.assertTrue(any(r['id'] == 'buriram-fia-20261104-lap-distance' for r in rows))
        self.assertTrue(any(r['id'] == 't421-british-f4-2026-regs-min-mass' for r in rows))

    def test_conflicting_masses_not_averaged(self):
        rows = {r['id']: r for r in json.loads((ROOT / 'records.json').read_text())}
        self.assertEqual(rows['t421-british-f4-2026-regs-min-mass']['value'], 605)
        self.assertEqual(rows['t421-spanish-f4-2025-min-mass']['value'], 603)

    def test_unknowns_have_null_values(self):
        rows = json.loads((ROOT / 'records.json').read_text())
        unknown = [r for r in rows if r['kind'] == 'unknown']
        self.assertGreaterEqual(len(unknown), 5)
        for row in unknown:
            self.assertIsNone(row['value'])

    def test_identity_export_keeps_kind_labels(self):
        payload = json.loads((REPO / 'data' / 'identity.json').read_text())
        self.assertFalse(payload['track']['geometry']['accurate'])
        fields = _numeric_fields(payload)
        self.assertGreaterEqual(len(fields), 10)
        for item in fields:
            self.assertIn(item['kind'], KINDS)
            self.assertEqual((item['kind'] == 'unknown'), (item['value'] is None))
            self.assertIn(item['status'], {'pending', 'reviewed'})
            self.assertIn('unit', item)
            self.assertIn('record_id', item)
