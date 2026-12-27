"""Restore only manifest skills and the source catalog from pinned upstream archives."""
import hashlib, io, json, os, urllib.request, zipfile, stat
from pathlib import Path
root=Path(__file__).resolve().parents[1]
expected=set(json.loads((root/'docs/agents/skill-manifest.json').read_text()))
cache=Path(os.environ.get('SOURCE_CACHE',root/'.scratch'))
cache.mkdir(exist_ok=True)
found=set()
for repo,info in json.loads((root/'sources.lock.json').read_text()).items():
    archive=cache/(info['sha256']+'.zip')
    if not archive.exists():
        with urllib.request.urlopen(f"https://codeload.github.com/{repo}/zip/{info['commit']}",timeout=100) as r:
            data=r.read(100_000_000)
    else:
        data=archive.read_bytes()
    if hashlib.sha256(data).hexdigest()!=info['sha256']:
        raise ValueError('Unexpected upstream archive, review before updating lock: '+repo)
    archive.write_bytes(data)
    z=zipfile.ZipFile(io.BytesIO(data))
    for item in z.infolist():
        rel=item.filename.partition('/')[2]
        if repo.startswith('matt'):rel=rel.replace('skills/productivity/','skills/engineering/',1)
        if item.is_dir() or not rel or stat.S_ISLNK(item.external_attr>>16):continue
        if '..' in Path(rel).parts or rel.startswith('/') or '\\' in rel: raise ValueError(rel)
        if rel.startswith('LICENSE') and '/' not in rel:
            out=root/'.tools/licenses'/repo/rel
        elif repo.startswith('awesomedata/') and rel=='README.rst':
            out=root/'.tools/references'/repo/rel
        elif repo.startswith('runesleo/') and (rel=='SKILL.md' or rel.startswith('docs/') or rel.startswith('README')):
            out=root/'.agents/skills/systematic-debugging'/rel
        elif (not repo.startswith('obra') or rel.startswith('skills/verification-before-completion/')) and rel.startswith(info['prefix']) and rel[len(info['prefix']):].split('/')[0] in expected:
            out=root/'.agents/skills'/rel[len(info['prefix']):]
        else:continue
        content=z.read(item)
        if out.name=='SKILL.md':
            found.add(out.parent.name)
            if out.parent.name=='systematic-debugging':
                content=content.replace(b'name: Systematic Debugging\n',b'name: systematic-debugging\n',1)
        out.parent.mkdir(parents=True,exist_ok=True)
        if out.exists() and out.read_bytes()!=content:raise ValueError('Local changes: '+str(out))
        out.write_bytes(content)
print(len(found),'skills restored')
if found!=expected:raise ValueError(expected^found)
