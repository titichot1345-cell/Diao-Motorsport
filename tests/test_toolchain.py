"""Pre-game smoke tests. No protected assets, network, or game code."""
import json
import re
import subprocess
import sys
import unittest
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
SKILLS = ROOT / '.agents/skills'

class SkillsTest(unittest.TestCase):
    def test_manifest_and_metadata(self):
        manifest = json.loads((ROOT/'docs/agents/skill-manifest.json').read_text())
        files = sorted(SKILLS.glob('*/SKILL.md'))
        self.assertEqual(set(manifest), {f.parent.name for f in files})
        names = []
        for p in files:
            with self.subTest(skill=p.parent.name):
                s = p.read_text()
                self.assertTrue(s.startswith('---\n'))
                d = yaml.safe_load(s.split('---', 2)[1])
                name = d['name']
                self.assertRegex(name, r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
                self.assertEqual(name, p.parent.name)
                self.assertEqual(name, manifest[p.parent.name])
                self.assertTrue(isinstance(d['description'], str) and d['description'].strip())
                names.append(name)
        self.assertEqual(len(names), len(set(names)))

    def test_relative_markdown_links(self):
        for p in sorted(SKILLS.glob('*/SKILL.md')):
            for link in re.findall(r'\]\(([^\s)]+)\)', p.read_text()):
                loc = link.split('#')[0]
                if loc and not (':' in loc or loc.startswith(('/', '<'))) and re.search(r'\.(md|py|sh|csv|json|yaml|yml|txt)$', loc):
                    self.assertTrue((p.parent/loc).exists(), f'{p}: {loc}')

    def test_documents_and_scope(self):
        for p in ['AGENTS.md','GLOSSARY.md','docs/agents/skill-workflow.md','docs/agents/development-standards.md','docs/agents/issue-tracker.md','docs/agents/triage-labels.md','docs/agents/domain.md']:
            self.assertTrue((ROOT/p).is_file(), p)
        agents = (ROOT / 'AGENTS.md').read_text()
        self.assertIn('No release is authorized now', agents)
        phase0_gate = 'Do not create or change playable game code'
        slice_auth = (
            'implementation of an original minimal vertical slice is authorized as of 2026-12-27'
        )
        release_blocked = (
            'Release, publishing, deployment and merging remain forbidden'
        )
        if slice_auth in agents:
            self.assertIn(release_blocked, agents)
        elif phase0_gate in agents:
            pass
        else:
            self.fail(f'AGENTS.md must contain either {phase0_gate!r} or {slice_auth!r}')

class ToolchainTest(unittest.TestCase):
    def test_python_dependency_compatibility(self):
        subprocess.run([sys.executable,'-m','pip','check'], cwd=ROOT, check=True, timeout=30)

    def test_scikit_learn_regression(self):
        from sklearn.linear_model import LinearRegression
        m=LinearRegression().fit([[1],[2],[3]],[2,4,6])
        self.assertAlmostEqual(float(m.predict([[4]])[0]),8.0,places=7)

    def test_scrapling_css_and_xpath(self):
        from scrapling.parser import Selector
        p=Selector('<html><p class="track">Synthetic Circuit</p></html>')
        self.assertEqual(p.css('.track::text').get(),'Synthetic Circuit')
        self.assertEqual(p.xpath('//p/text()').get(),'Synthetic Circuit')

    def test_ui_search(self):
        p=subprocess.run([sys.executable,str(SKILLS/'ui-ux-pro-max/scripts/search.py'),'racing dashboard','--design-system'],cwd=ROOT,capture_output=True,text=True,check=True,timeout=30)
        self.assertIn('RECOMMENDED DESIGN SYSTEM',p.stdout)

    def test_public_dataset_catalog(self):
        p=ROOT/'.tools/references/awesomedata/awesome-public-datasets/README.rst'
        self.assertIn('OpenStreetMap',p.read_text())

    def test_tools_lock_excludes_quarantined_spannercg(self):
        manifest=json.loads((ROOT/'.tools/package.json').read_text())
        lock=json.loads((ROOT/'.tools/package-lock.json').read_text())
        self.assertNotIn('@google-cloud/spannercg', manifest.get('dependencies', {}))
        self.assertNotIn('@google-cloud/spannercg', lock['packages'].get('', {}).get('dependencies', {}))
        self.assertFalse(any('spanner' in key for key in lock['packages']))

if __name__=='__main__': unittest.main()
