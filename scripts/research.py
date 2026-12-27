import csv, json, math, re
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1] / 'research'
with (ROOT / 'backlog.csv').open() as f:
    TOPICS = {row['topic'] for row in csv.DictReader(f)}

def validate(rows):
    if not isinstance(rows, list):
        raise ValueError('Expected array')
    seen = set()
    for r in rows:
        for key in 'id topic subject field url accessed license attribution method kind unit confidence status'.split():
            if not isinstance(r.get(key), str) or not r[key].strip():
                raise ValueError(key)
        u = urlsplit(r['url'])
        if u.scheme != 'https' or not u.hostname or u.username is not None:
            raise ValueError('url')
        if date.fromisoformat(r['accessed']) > date.today():
            raise ValueError('accessed')
        if r['id'] in seen or r['topic'] not in TOPICS:
            raise ValueError('duplicate or invalid topic')
        seen.add(r['id'])
        if r['kind'] not in ('measured','estimated','unknown') or r['confidence'] not in ('low','medium','high'):
            raise ValueError('classification')
        for key in ('value','uncertainty'):
            v = r[key]
            if v is not None and (type(v) not in (int,float) or not math.isfinite(v)):
                raise ValueError(key)
        if (r['kind']=='unknown') != (r['value'] is None) or (r['uncertainty'] is not None and r['uncertainty']<0):
            raise ValueError('measurement')
        if r['status']=='reviewed':
            if r['kind']=='unknown' or r['license'].strip().lower() in ('unknown','pending') or not all(r.get(k,'').strip() for k in ('reviewer','review_note')):
                raise ValueError('review incomplete')
        elif r['status']!='pending':
            raise ValueError('status')
    return len(seen)

if __name__=='__main__':
    rows=json.loads((ROOT/'records.json').read_text())
    print(len(TOPICS),'topics,',validate(rows),'records,',sum(r['status']=='reviewed' for r in rows),'reviewed')
