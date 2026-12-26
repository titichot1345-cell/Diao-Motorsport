import json, unittest
from scripts.research import ROOT, validate, TOPICS

sample=dict(id='fixture',topic='track',subject='Synthetic',field='width',url='https://example.org/fixture',
            accessed='2020-01-01',license='unknown',attribution='fixture',method='synthetic',
            kind='estimated',value=2,unit='m',uncertainty=None,confidence='low',status='pending')

class ResearchTest(unittest.TestCase):
    def test_register(self):
        self.assertEqual(len(TOPICS),12)
        validate(json.loads((ROOT/'records.json').read_text()))
    def test_estimate(self):
        self.assertEqual(validate([sample]),1)
    def test_invalid(self):
        for change in [dict(value=float('nan')),dict(kind='unknown'),dict(uncertainty=-1),dict(status='reviewed'),dict(url='file:///test')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                validate([sample | change])
    def test_duplicate(self):
        with self.assertRaises(ValueError):
            validate([sample,sample])
