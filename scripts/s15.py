"""Convert original S15 GLB from -X forward to +X, retaining the UVs and wheel pivots."""
import json, struct, sys
from pathlib import Path
src=Path(sys.argv[1]).read_bytes()
end=20+struct.unpack_from('<I',src,12)[0]
doc=json.loads(src[20:end])
buf=bytearray(src[end+8:])
assert doc['nodes'][0]['name']=='S15' and 'rotation' not in doc['nodes'][0]
wheels=[n['translation'][0] for n in doc['nodes'] if n['name'] in ('Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR')]
assert len(wheels)==4 and wheels[0]!=0
mid=sum(wheels)/4
assert next(n for n in doc['nodes'] if n['name']=='Wheel_FL')['translation'][0]<mid
for node in doc['nodes'][1:]:
    x,y,z=node['translation']
    node['translation']=[mid-x,y,-z]
for idx in {p['attributes'][key] for mesh in doc['meshes'] for p in mesh['primitives'] for key in ('POSITION','NORMAL')}:
    acc=doc['accessors'][idx]
    view=doc['bufferViews'][acc['bufferView']]
    assert acc['componentType']==5126 and acc['type']=='VEC3'
    for i in range(acc['count']):
        offset=view.get('byteOffset',0)+acc.get('byteOffset',0)+i*view.get('byteStride',12)
        x,y,z=struct.unpack_from('<fff',buf,offset)
        struct.pack_into('<fff',buf,offset,-x,y,-z)
    if 'min' in acc:
        for j in (0,2):
            acc['min'][j],acc['max'][j]=-acc['max'][j],-acc['min'][j]
raw=json.dumps(doc,separators=(',',':')).encode()
raw+=b' '*(-len(raw)%4)
Path('assets/S15.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(raw)+len(buf),len(raw),b'JSON')+raw+src[end:end+8]+buf)
