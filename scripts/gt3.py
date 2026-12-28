"""blender -b -t 4 -P scripts/gt3.py from project root. Original concept, SI."""
import bpy as b, math as m, os
from mathutils import Vector
b.ops.wm.read_factory_settings(use_empty=True)
def mat(name,h,metal=0):
    a=b.data.materials.new(name)
    a.diffuse_color=[(int(h[i:i+2],16)/255)**2.2 for i in (0,2,4)]+[1]
    a.metallic=metal
    a.roughness=.35
    return a
red=mat('Vermilion','fa391c',.22)
black=mat('Carbon','202632')
glass=mat('Smoked glass','203446',.35)
tire=mat('Slick','10121a')
silver=mat('Alloy','acb7c2',.65)
white=mat('Ice LED','eaffff')
tail=mat('Tail','ff1032')
gold=mat('Amber','ffb619')
def empty(n,p,parent=None):
    o=b.data.objects.new(n,None)
    b.context.collection.objects.link(o)
    o.parent=parent
    o.location=p
    return o
root=empty('DIAO_GT3',(0,0,0))
body=empty('Chassis',(0,0,0),root)
def finish(o,n,c,p=body):
    o.name=n
    o.parent=p
    o.data.materials.append(c)
    return o
def box(n,x,y,z,l,w,h,c,tilt=0,p=body):
    b.ops.mesh.primitive_cube_add(size=1,location=(x,y,z))
    o=finish(b.context.object,n,c,p)
    o.scale=(l,w,h)
    o.rotation_euler.y=tilt
    return o
def loft(n,rows,c):
    v=[]; f=[]
    for x,y,w,lo,hi in rows:
        k=len(v)
        for a,d in [(-.89,0),(.89,0),(1,.23),(1,.74),(.77,1),(-.77,1),(-1,.74),(-1,.23)]:
            v.append((x,y+w*a,lo+d*(hi-lo)))
        if k:
            for i in range(8):
                j=(i+1)%8
                f.append((k-8+i,k-8+j,k+j,k+i))
    f+=[tuple(reversed(range(8))),tuple(range(k,k+8))]
    mesh=b.data.meshes.new(n)
    mesh.from_pydata(v,[],f)
    o=b.data.objects.new(n,mesh)
    b.context.collection.objects.link(o)
    finish(o,n,c)
loft('Shell',[(x,0,w,.14,z) for x,w,z in [(-2.29,.89,.71),(-2.05,.97,.8),(-1.35,.98,.83),(-.7,.91,.73),(.72,.89,.68),(1.46,.97,.65),(2.06,.94,.52),(2.34,.83,.39)]],red)
loft('Canopy',[(x,0,w,.61,z) for x,w,z in [(-1.81,.74,.78),(-.91,.79,1.17),(-.66,.79,1.23),(.14,.78,1.21),(1.02,.77,.67)]],glass)
loft('Roof',[(-.98,0,.61,1.15,1.2),(-.68,0,.645,1.19,1.26),(.14,0,.6,1.18,1.24),(.26,0,.58,1.14,1.17)],red)
box('Front splitter',2.12,0,.113,.57,1.94,.055,black)
box('Intake',2.348,0,.254,.04,1.03,.207,tire)
box('Diffuser',-2.19,0,.18,.37,1.86,.15,black)
box('Tail panel',-2.295,0,.56,.035,1.76,.18,black)
box('Wing',-2.12,0,1.094,.35,1.99,.055,black,.10)
for i in range(-4,5):box('Fin',-2.24,i*.19,.14,.36,.022,.13,tire)
for s in (-1,1):
    box('Wing stay',-2.01,s*.5,.92,.075,.047,.37,black,.3)
    box('Endplate',-2.12,s*.993,1.065,.405,.022,.2,red,.1)
    box('Tail light',-2.319,s*.55,.59,.024,.59,.045,tail)
    box('Skirt',0,s*.928,.137,1.94,.14,.09,black)
    box('Side duct',-.686,s*.91,.408,.32,.029,.248,black,-.31)
    box('Mirror stalk',.55,s*.84,.861,.055,.34,.037,black)
    box('Mirror',.54,s*1.02,.89,.17,.15,.086,red)
    box('Pillar',-.53,s*.789,.936,.065,.03,.4,black)
    box('Hood vent',1.45,s*.29,.64,.395,.24,.024,black,.124)
    box('Brake duct',2.326,s*.694,.25,.071,.268,.165,black)
    box('Blade',2.371,s*.695,.255,.02,.256,.02,gold)
    for x in (-1.36,1.36):
        loft('Fender',[(x+d,s*.795,w,lo,hi) for d,w,lo,hi in [(-.58,.128,.44,.62),(-.33,.194,.58,.751),(0,.205,.68,.805),(.32,.19,.575,.749),(.58,.145,.435,.57)]],red)
        p=empty('Wheel_'+('F' if x>0 else 'R')+('L' if s>0 else 'R'),(x,s*.88,.345),root)
        def disc(n,y,r,w,c):
            b.ops.mesh.primitive_cylinder_add(vertices=28,radius=r,depth=w,location=(0,y*s,0),rotation=(m.pi/2,0,0))
            finish(b.context.object,n,c,p)
        disc('Rubber',0,.345,.292,tire)
        disc('Rim',.147,.254,.009,silver)
        disc('Barrel',.153,.237,.008,black)
        disc('Rotor',.158,.174,.006,glass)
        for j in range(5):box('Spoke',0,s*.166,0,.48,.016,.030,silver,j*m.pi/5,p)
        disc('Lock',.18,.051,.028,gold)
    box('Lamp housing',2.078,s*.668,.514,.33,.368,.044,black,.416)
    for d in (-.06,.06):box('Headlight',2.09+d,s*.668,.54-d*.44,.034,.31,.016,white,.416)
# Leave space for tire travel inside the body.
for x in (-1.36,1.36):
  for side in (-1,1):
    b.ops.mesh.primitive_cylinder_add(vertices=32,radius=.374,depth=.75,location=(x,side*.996,.345),rotation=(m.pi/2,0,0))
    cutter=b.context.object
    for part in body.children:
        if part.name.startswith(('Shell','Fender')):
            b.context.view_layer.objects.active=part
            mod=part.modifiers.new('Arch','BOOLEAN')
            mod.object=cutter
            b.ops.object.modifier_apply(modifier=mod.name)
    b.data.objects.remove(cutter,do_unlink=True)
b.ops.export_scene.gltf(filepath=os.path.abspath('assets/DIAO-GT3.glb'),export_format='GLB',export_yup=True)
# Standalone WebGL turntable baked from the same geometry.
import json
from pathlib import Path
data=[]
for obj in b.context.scene.objects:
    if obj.type!='MESH': continue
    mesh=obj.data
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        normal=(obj.matrix_world.to_3x3().inverted().transposed() @ tri.normal).normalized()
        light=.64+.38*max(0,normal.dot(Vector((.4,-.35,.84))))+.12*normal.z
        rgb=[v**(1/2.2)*light for v in obj.active_material.diffuse_color[:3]]
        for i in tri.vertices:
            data.extend(round(v,4) for v in [*(obj.matrix_world @ mesh.vertices[i].co),*rgb])
Path('index.html').write_text(Path('scripts/viewer.html').read_text().replace('MODEL_DATA',json.dumps(data,separators=(',',':'))))
