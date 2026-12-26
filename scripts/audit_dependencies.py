"""Fresh read-only audits of installed project deps; nonzero on findings or scan failures."""
import json, subprocess, sys
from pathlib import Path
from importlib import metadata
from packaging.requirements import Requirement
from packaging.utils import canonicalize_name
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'.tools/audit'; OUT.mkdir(parents=True, exist_ok=True)

def python_closure():
    seen={}; visited=set(); todo=[('scikit-learn',''),('scrapling',''),('scrapling','fetchers'),('pip-audit',''),('PyYAML','')]
    while todo:
        name,extra=todo.pop();name=canonicalize_name(name)
        if (name,extra) in visited:continue
        visited.add((name,extra));d=metadata.distribution(name);seen[name]=d.version
        for raw in d.requires or []:
            r=Requirement(raw)
            if r.marker and not r.marker.evaluate({'extra':extra}):continue
            todo.extend((r.name,x) for x in (r.extras or ['']))
    return ''.join(f'{n}=={v}\n' for n,v in sorted(seen.items()))

def main():
    npm_file=OUT/'npm-audit.json';py_file=OUT/'python-audit.json';req=OUT/'python-audit-input.txt'
    # Remove old result files before fresh audits so a failed audit cannot reuse stale evidence.
    for f in [npm_file,py_file]:f.unlink(missing_ok=True)
    npm=subprocess.run(['npm','--prefix','.tools','audit','--package-lock-only','--json','--omit=dev','--fetch-retries=0','--fetch-timeout=15000'],cwd=ROOT,capture_output=True,text=True,timeout=90)
    npm_file.write_text(npm.stdout)
    nj=json.loads(npm.stdout)
    if 'error' in nj or 'metadata' not in nj:raise RuntimeError(f'npm audit was incomplete: exit {npm.returncode}')
    v=nj['metadata']['vulnerabilities'];print(f'NPM {v}',flush=True)
    req.write_text(python_closure())
    py=subprocess.run([sys.executable,'-m','pip_audit','-r',str(req),'--no-deps','--disable-pip','--format','json','--output',str(py_file),'--timeout','15','--progress-spinner','off'],cwd=ROOT,timeout=300)
    pj=json.loads(py_file.read_text()); deps=pj['dependencies']; skipped=[d for d in deps if 'skip_reason' in d]; findings=sum(len(d.get('vulns',[])) for d in deps)
    print(f'Python {len(deps)} packages, {findings} known findings, {len(skipped)} skipped',flush=True)
    if npm.returncode or py.returncode or v['total'] or findings or skipped:
        print('SECURITY GATE BLOCKED: review advisories or audit failures; do not release.',flush=True);return 1
    print('Security gate passed for audited dependency scope only.');return 0
if __name__=='__main__':sys.exit(main())
