"""Generate our original, procedural GT3-inspired prototype model; run with Blender -b."""
import os
import bpy
from math import pi
bpy.ops.wm.read_factory_settings(use_empty=True)
def paint(name, color):
    mat=bpy.data.materials.new(name); mat.diffuse_color=(*color,1.0); return mat
body=paint("Teal",(.035,.55,.50)); window=paint("Glass",(.025,.055,.08)); rubber=paint("Rubber",(.02,.02,.02)); trim=paint("Metal",(.18,.21,.25))
def box(name, xyz, dimensions, mat):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz)
    obj=bpy.context.object; obj.name=name; obj.dimensions=dimensions
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    obj.data.materials.append(mat)
    bevel=obj.modifiers.new("Bevel","BEVEL"); bevel.width=.055; bevel.segments=2
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return obj
# Blender up Z, glTF up Y. Front faces Blender +Y -> Godot -Z.
box("Chassis",(0,0,.43),(1.86,4.42,.45),body)
box("Cockpit",(0,.15,.79),(1.38,1.76,.42),window)
box("Front splitter",(0,2.16,.23),(1.97,.34,.12),trim)
box("Rear wing",(0,-1.90,1.03),(1.97,.34,.10),body)
for x in (-.59,.59): box("Wing support",(x,-1.76,.78),(.10,.13,.46),trim)
for x in (-.92,.92):
    for y in (-1.34,1.34):
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.32,depth=.30,location=(x,y,.32),rotation=(0,pi/2,0))
        wheel=bpy.context.object; wheel.name="Wheel"; wheel.data.materials.append(rubber)
        bpy.ops.mesh.primitive_cylinder_add(vertices=20,radius=.19,depth=.32,location=(x,y,.32),rotation=(0,pi/2,0))
        hub=bpy.context.object; hub.name="Wheel hub"; hub.data.materials.append(trim)
out=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),"assets","gt3_prototype.glb")
bpy.ops.export_scene.gltf(filepath=out,export_format="GLB")
