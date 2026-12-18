"""Two authored views of one synthetic mannequin, for transport/projection tests only."""
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector

folder = Path(sys.argv[sys.argv.index("--")+1])
folder.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
s=bpy.context.scene

def oval(loc, size, color, name):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,location=loc)
    obj=bpy.context.object
    obj.name=name
    obj.scale=size
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.use_smooth=True
    return obj

teal=(.04,.38,.42); tan=(.72,.49,.32); dark=(.07,.03,.022); blue=(.055,.13,.4)
oval((0,0,1.31),(.32,.25,.51),teal,"Coat")
oval((0,0,2.07),(.31,.25,.31),tan,"Head")
oval((0,.03,2.21),(.325,.235,.19),dark,"Hair")
oval((.045,-.232,2.05),(.069,.046,.057),tan,"Nose")
for x in (-.115,.115):
    oval((x,-.23,2.115),(.045,.032,.045),(.018,.019,.018),"Eye")
    X=x*1.35
    oval((X,.0,.59),(.142,.137,.39),blue,"Leg")
    oval((X,-.059,.24),(.161,.247,.105),(.047,.055,.079),"Boot")
for x,ang in ((-.34,-.22),(.34,.22)):
    a=oval((x,0,1.36),(.112,.13,.34),teal,"Sleeve")
    a.rotation_euler.y=ang
    oval((x-math.copysign(.068,-x),-.01,1.067),(.087,.087,.122),tan,"Mitten")
oval((0,0,1.731),(.274,.219,.109),(.8,.36,.045),"Scarf")
oval((.091,-.223,1.585),(.084,.04,.167),(.83,.40,.055),"Scarf tail (front)")
oval((.085,.232,1.37),(.144,.051,.135),(.78,.05,.12),"Patch visible from rear")
s.world.color=(.16,.16,.16)
bpy.ops.object.light_add(type="AREA", location=(1,-2,4))
bpy.context.object.data.energy=110;bpy.context.object.data.shape="DISK";bpy.context.object.data.size=5
bpy.ops.object.light_add(type="AREA", location=(-1,2,4))
bpy.context.object.data.energy=110;bpy.context.object.data.size=5
bpy.ops.object.camera_add()
camera=bpy.context.object
s.camera=camera
camera.data.type="ORTHO";camera.data.ortho_scale=2.85
s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=5;s.cycles.use_denoising=False
s.render.threads_mode="FIXED";s.render.threads=2
s.render.resolution_x=512;s.render.resolution_y=512;s.render.resolution_percentage=100
s.render.image_settings.file_format="PNG";s.render.image_settings.color_mode="RGBA"
s.render.film_transparent=True
for label,y in (("front",-5),("back",5)):
    camera.location=(0,y,1.29)
    camera.rotation_euler=(Vector((0,0,1.29))-camera.location).to_track_quat("-Z","Y").to_euler()
    s.render.filepath=str((folder/f"{label}.png").resolve())
    bpy.ops.render.render(write_still=True)
