"""DIAO Fang GT. Run Blender -b --factory-startup -P tools/build_car.py."""
import bpy
from math import pi, sin, cos, sqrt
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
def paint(name, rgb, roughness=.38, metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb,1)
    m.use_backface_culling = False
    m.roughness = roughness
    m.metallic = metal
    return m

lime = paint("Fang Lime", (.095,.82,.004), .21,.24)
spot = paint("Jade", (.007,.24,.012))
glass = paint("Smoke", (.022,.036,.049),.13,.56)
black = paint("Carbon", (.009,.011,.014))
rubber = paint("Slick",(.014,.014,.016),.85)
alloy = paint("Gunmetal", (.09,.095,.105),.32,.72)
gold = paint("Lock", (.75,.43,.115),.3,.6)
red = paint("LED", (1,.008,.014))
ivory = paint("Fangs", (1,.845,.54))
white = paint("Lamp", (.92,.97,1))
ink = paint("Outline", (.06,.009,.005))

def finish(obj,mat):
    obj.data.materials.append(mat)
    return obj

def part(name,verts,faces,mat,smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    for face in mesh.polygons:
        face.use_smooth = smooth
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    return finish(obj,mat)

def box(pos,size,mat,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos,rotation=(angle,0,0))
    obj = finish(bpy.context.object,mat)
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=obj.modifiers.new("Edge highlights","BEVEL")
    bevel.width=min(.022,min(size)*.22)
    bevel.segments=1
    bevel.harden_normals=True
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return obj

def oval(pos,radii,mat,angle=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12,ring_count=6,location=pos,rotation=(angle,0,0))
    obj = finish(bpy.context.object,mat)
    obj.scale = radii
    for face in obj.data.polygons:
        face.use_smooth=True

def loft(name,rows,mat):
    n = len(rows[0])
    verts = sum(rows,[])
    faces = [(i,i+n,i+n+1,i+1) for i in range(len(verts)-n) if (i+1)%n]
    obj=part(name,verts,faces,mat,True)
    if name in ("Widebody","Panoramic glass","Roof"):
        sub=obj.modifiers.new("Crowned panels","SUBSURF")
        sub.levels=1
        bpy.context.view_layer.objects.active=obj
        bpy.ops.object.modifier_apply(modifier=sub.name)
    return obj

def tube(name,path,r,mat):
    from mathutils import Vector
    rings=[]
    for i,p in enumerate(path):
        axis=(Vector(path[min(i+1,len(path)-1)])-Vector(path[max(0,i-1)])).normalized()
        u=axis.cross(Vector((1,0,0))).normalized()
        v=axis.cross(u)
        rings.append([tuple(Vector(p)+r*(u*cos(j*pi/3)+v*sin(j*pi/3))) for j in range(7)])
    loft(name,rings,mat)


# y, half beam, central deck height, shoulder height
stations = [(-2.22,.83,.73,.69),(-2.1,.954,.79,.76),(-1.8,1,.83,.82),
    (-1.32,1.025,.88,.875),(-.86,.98,.85,.81),(-.53,.944,.81,.79),
    (.48,.944,.8,.78),(.9,.97,.755,.82),(1.31,1,.714,.855),
    (1.65,.984,.66,.80),(1.96,.922,.578,.675),(2.18,.824,.477,.50),(2.25,.68,.425,.425)]
def section(y):
    for a,b in zip(stations,stations[1:]):
        if y <= b[0]:
            t=(y-a[0])/(b[0]-a[0])
            return [x+(v-x)*t for x,v in zip(a[1:],b[1:])]
    return stations[-1][1:]

ys = sorted(set([row[0] for row in stations]+[c+.414*cos(i*pi/20) for c in (-1.32,1.31) for i in range(21)]))
rows=[]
for y in ys:
    w,h,f=section(y)
    d=min(abs(y+1.32),abs(y-1.31))
    sill=.139 if d>=.4139 else .354+sqrt(.414**2-d*d)
    half=[(w,y,sill),(w,y,max(sill,f-.083)),(.987*w,y,f-.033),(.90*w,y,f),
          (.78*w,y,f+.008),(.62*w,y,h-.012),(.32*w,y,h)]
    rows.append(half+[(0,y,h+.012)]+[(-x,y,z) for x,y,z in reversed(half)])
loft("Widebody",rows,lime)
for end in [rows[0],rows[-1]]:
    part("Apron",end,[tuple(range(len(end)))],lime)
box((0,0,.14),(1.64,4.38,.085),black)
# Wraparound glazing and a crowned fastback roof
roof=[(-1.74,.714,.822,.852),(-1.23,.757,.844,1.06),(-.83,.77,.846,1.227),
      (-.6,.778,.837,1.295),(-.24,.79,.824,1.32),(.105,.793,.815,1.286),
      (.26,.8,.802,1.22),(.57,.803,.795,1.05),(.84,.797,.782,.86),(.99,.779,.766,.778)]
rows=[]
for y,w,base,top in roof:
    rows.append([(w*k,y,base+(top-base)*z) for k,z in [(1,0),(.82,.87),(.71,.97),(0,1),(-.71,.97),(-.82,.87),(-1,0)]])
loft("Panoramic glass",rows,glass)
loft("Roof", [[(x,y,z+.012) for x,y,z in row[1:-1]] for row in rows[2:7]],lime)
for y,z in [(-.72,1.28),(-.47,1.325),(-.22,1.336),(.015,1.316)]:
    oval((0,y,z),(.285,.095,.016),spot)
    for s in (-1,1):
        oval((s*.432,y,z-.017),(.074,.088,.016),spot)
for s in (-1,1):
    tube("Window frame",[(s*x,y,z) for x,y,z in [
        (.76,-1.58,.855),(.70,-1.19,1.02),(.654,-.84,1.179),(.642,-.57,1.245),
        (.65,-.25,1.263),(.663,.073,1.216),(.699,.35,1.111),(.752,.61,.976),(.794,.889,.82)]],.029,lime)
    tube("B post",[(s*.789,-.37,.818),(s*.68,-.43,1.226)],.024,black)
    tube("Belt line",[(s*.761,-1.22,.868),(s*.794,-.3,.84),(s*.806,.55,.809)],.012,black)
    tube("Door shut",[(s*(section(y)[0]+.002),y,z) for y,z in [
        (-.53,.70),(-.54,.43),(-.49,.205),(-.41,.16),(.676,.16),(.734,.247),(.767,.703)]],.005,black)
    for center in (-1.32,1.31):
        lip=[]
        for i in range(29):
            y=center+.412*cos(i*pi/28)
            lip.append((s*section(y)[0],y,.354+.412*sin(i*pi/28)))
        tube("Arch flare",lip,.017,lime)
        tube("Wheel well",[(x*.99,y,.354+(z-.354)*.955) for x,y,z in lip],.015,black)
    for i in range(5):
        box((s*.822,1.18+i*.064,.866),(.144,.033,.014),black,-.025)
    for i in range(4):
        box((s*.679,-1.828-i*.049,.824-i*.007),(.218,.03,.016),black,.14)
    box((s*.86,.544,.873),(.24,.052,.041),black)
    oval((s*1.003,.57,.92),(.13,.094,.068),lime)
    box((s*.935,0,.123),(.125,1.815,.075),black)
    oval((s*.951,-.693,.57),(.033,.133,.178),glass,-.35)
    for i in range(3):
        y=.59-.257*i
        for scale,mat,offset in [(1.0,ink,.006),(.65,ivory,.012)]:
            points=[]
            for j in range(11):
                t=j/10
                yy=y-.76*t+.08*sin(t*pi)
                z=.205+.53*t
                radius=.049*scale*sin(pi*t)**.6
                points.append([(s*(section(yy)[0]+offset),yy,z+radius*k) for k in (-1,1)])
            loft("Claw",points,mat)
    for i in range(5):
        oval((s*.95,-.51+i*.212,.195),(.016,.105,.060),ivory)
    for y in [-1.99,-1.82,-.83,-.47,-.215,.053,.36,.72,1.84,2.02]:
        w,h,f=section(y)
        oval((s*w,y,f-.134),(.015,.073,.053),spot)
    for y in [-1.60,-1.28,-.99,1.12,1.38,1.62]:
        w,h,f=section(y)
        oval((s*w*.82,y,f+.004),(.077,.102,.016),spot)
    for y in (1.31,-1.32):
        start=set(bpy.context.scene.objects)
        def disc(x,radius,depth,mat):
            bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=radius,depth=depth,location=(s*x,y,.354),rotation=(0,pi/2,0))
            finish(bpy.context.object,mat)
        # Rounded slick shoulder, sidewall molding and machined rim lip.
        for rad,minor,x,mat in [(.315,.045,.963,rubber),(.27,.012,1.016,alloy),(.303,.004,1.014,rubber)]:
            bpy.ops.mesh.primitive_torus_add(major_segments=36,minor_segments=8,major_radius=rad,minor_radius=minor,location=(s*x,y,.354),rotation=(0,pi/2,0))
            ring=finish(bpy.context.object,mat)
            for f in ring.data.polygons:
                f.use_smooth=True
        disc(.852,.356,.245,rubber)
        disc(.98,.326,.055,rubber)
        disc(1.01,.273,.015,alloy)
        disc(1.021,.249,.013,black)
        disc(1.029,.198,.006,alloy)
        disc(1.034,.102,.006,black)
        box((s*1.038,y+.148,.354),(.017,.061,.168),gold)
        for i in range(10):
            a=i*pi/5
            box((s*1.047,y+.14*cos(a),.354+.14*sin(a)),(.024,.234,.029),black,a)
        disc(1.043,.057,.024,gold)
        disc(1.06,.035,.009,black)
        bpy.ops.object.select_all(action='DESELECT')
        for obj in set(bpy.context.scene.objects)-start:
            obj.select_set(True)
        bpy.ops.object.join()
        bpy.ops.object.origin_set(type='ORIGIN_GEOMETRY',center='BOUNDS')
        bpy.context.object.name="Wheel"
    oval((s*.682,1.922,.683),(.162,.21,.051),black,-.45)
    oval((s*.682,1.94,.704),(.141,.182,.042),alloy,-.45)
    oval((s*.682,1.951,.717),(.126,.167,.041),glass,-.45)
    for k in (-1,1):
        for j in (-1,1):
            oval((s*.682+k*.055,1.974+.051*j,.757-.025*j),(.032,.036,.016),white,-.45)
    loft("Hood extractor", [[(s*x,y,z) for x in (a,b)] for y,z,a,b in [
        (1.155,.753,.219,.448),(1.31,.736,.247,.426),(1.66,.679,.318,.391)]],black)
    oval((s*.48,1.798,.646),(.099,.034,.025),black,-.32)
    box((s*.591,-1.951,1.003),(.052,.175,.56),black,.32)
    box((s*1.017,-2.064,1.273),(.043,.411,.204),lime)
    for y in [-2.15,-1.99]:
        oval((s*1.04,y,1.28),(.01,.063,.053),spot)
    for i in range(4):
        box((s*(.244+i*.15),-2.159,.14),(.023,.34,.15),black)
    for rad,mat,depth in [(.076,alloy,.31),(.059,black,.329)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=rad,depth=depth,location=(s*.087,-2.199,.244),rotation=(pi/2,0,0))
        finish(bpy.context.object,mat)
box((0,-2.06,1.287),(2.04,.305,.054),lime,-.09)
for i in range(-5,6):
    oval((i*.174,-2.06,1.315),(.073,.109,.011),spot,-.09)
box((0,-2.3,.178),(1.28,.035,.072),black)
box((0,-2.235,.626),(1.665,.062,.105),black)
box((0,-2.271,.638),(1.595,.019,.029),red)
for i in range(3):
    oval((0,1.043+i*.25,.755-i*.039),(.22,.086,.018),spot,-.149)
for s in (-1,1):
    # Wrap the tooth line around a crowned intake.
    lip=[]
    mouth=[]
    for i in range(-20,21):
        x=.925*i/20
        edge=(x/.925)**4
        y=2.305-.144*edge
        lip.append([(x,s*(y+d),z) for d,z in [(-.264,.076),(.056,.076),(.067,.102),(.05,.136),(-.255,.145)]])
        mouth.append([(x,s*(y-.014),.125),(x,s*y,.435-.176*edge)])
    loft("Splitter",lip,black)
    loft("Intake",mouth,black)
    for i in (-1,1):
        box((i*.61,s*2.24,.23),(.055,.096,.215),black,-s*.24)
    for i in range(-5,6):
        x=i*.141
        z=.435-.092*(i/5)**4
        bend=.144*(x/.925)**4
        if s>0:
            for width,mat,dist in [(.079,ink,2.29),(.064,ivory,2.302)]:
                verts=[(x+width*k,dist+.029-.144*((x+width*k)/.925)**4,z+v*width) for k,v in [(-1,0),(-.85,.38),(0,.53),(.85,.38),(1,0),(.76,-.96),(0,-2.33),(-.76,-.96)]]
                part("Fang",verts,[tuple(range(8))],mat)
        else:
            for radius,mat,depth in [(.082,ink,-2.29),(.071,ivory,-2.298)]:
                oval((x,depth+bend-.024,z-.091), (radius,.012,radius),mat)
# Batch fixed surfaces by material to reduce draw calls.
for s in (-1,1):
    for y,z in [(-2.01,.432),(-1.939,.316),(1.874,.316),(1.957,.438)]:
        oval((s*section(y)[0],y,z),(.017,.062,.058),spot)
    for i in range(3):
        oval((s*(.30+i*.184),-2.227,.527),(.071,.011,.041),spot)
    box((s*.536,-1.908,.826),(.074,.241,.027),black,.172)
for mat in bpy.data.materials:
    group=[o for o in bpy.context.scene.objects if not o.name.startswith("Wheel") and o.active_material==mat]
    if group:
        bpy.ops.object.select_all(action='DESELECT')
        for obj in group:
            obj.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        if len(group)>1:
            bpy.ops.object.join()
        group[0].name=mat.name
out=Path(__file__).resolve().parents[1]/"assets"/"gt3_prototype.glb"
bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_texcoords=False,export_apply=True,export_yup=True)
