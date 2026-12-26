"""Verify workspace skill discovery using an isolated Codex app server, no model call."""
import json, os, queue, subprocess, tempfile, threading
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
REPORT=ROOT/'.tools/audit/skill-discovery.json'
EXPECTED=json.loads((ROOT/'docs/agents/skill-manifest.json').read_text())

def main():
    with tempfile.TemporaryDirectory(prefix='motorsport-codex-') as home:
        env=dict(os.environ,CODEX_HOME=home)
        with tempfile.TemporaryFile(mode='w+t') as errors:
            p=subprocess.Popen([str(ROOT/'.ci/node_modules/.bin/codex'),'app-server','--listen','stdio://'],cwd=ROOT,env=env,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=errors,text=True,bufsize=1)
            q=queue.Queue()
            def reader():
                for line in p.stdout: q.put(line)
                q.put(None)
            threading.Thread(target=reader,daemon=True).start()
            def send(x): p.stdin.write(json.dumps(x)+'\n');p.stdin.flush()
            def recv(i):
                while True:
                    line=q.get(timeout=20)
                    if line is None: raise RuntimeError('App server closed before responding')
                    msg=json.loads(line)
                    if msg.get('id')==i:
                        if 'error' in msg: raise RuntimeError(str(msg['error']))
                        return msg['result']
            try:
                send({'id':1,'method':'initialize','params':{'clientInfo':{'name':'motorsport-skill-check','version':'1.0'},'capabilities':{'experimentalApi':True}}});recv(1)
                send({'method':'initialized'})
                send({'id':2,'method':'skills/list','params':{'cwds':[str(ROOT)],'forceReload':True}})
                result=recv(2); actual={}; problems=[]
                for row in result['data']:
                    for s in row.get('skills',[]):
                        path=Path(s['path'])
                        if path.is_relative_to(ROOT/'.agents/skills'):
                            actual[path.parent.name]={'name':s['name'],'enabled':s['enabled'],'path':str(path.relative_to(ROOT))}
                    problems.extend(e for e in row.get('errors',[]) if str(e.get('path','')).startswith(str(ROOT)))
                missing=sorted(set(EXPECTED)-set(actual)); extra=sorted(set(actual)-set(EXPECTED)); invalid=sorted(k for k,v in actual.items() if not v['enabled'] or v['name']!=EXPECTED.get(k))
                report={'probe':'isolated Codex app-server skills/list','skills':list(actual.values()),'missing':missing,'extra':extra,'invalid':invalid,'errors':problems}
                REPORT.parent.mkdir(parents=True,exist_ok=True);REPORT.write_text(json.dumps(report,indent=2)+'\n')
                print(f'Project skills: {len(actual)}/{len(EXPECTED)}; enabled: {sum(v["enabled"] for v in actual.values())}; errors: {len(problems)}')
                if missing or extra or invalid or problems: raise RuntimeError(f'Discovery mismatch: {missing=}, {extra=}, {invalid=}, {problems=}')
            finally:
                p.terminate()
                try:p.wait(timeout=3)
                except subprocess.TimeoutExpired:p.kill();p.wait()
                p.stdin.close();p.stdout.close()
if __name__=='__main__': main()
