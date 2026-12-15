"""Common SI staging for the offline G4/cloth review pipeline (Blender 4.3.2)."""
import hashlib
import json
import os
import time
from mathutils import Vector
import bpy


def sha(path):
    with path.open('rb') as src:
        return hashlib.file_digest(src, 'sha256').hexdigest()


def write_report(path, value):
    tmp = path.with_suffix('.partial')
    tmp.write_text(json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(',', ':'))+'\n')
    os.replace(tmp, path)


def reset(name, fps=30):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    s = bpy.context.scene
    s.name = name
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1.0
    s.render.fps = fps
    s.render.fps_base = 1
    s.render.engine = 'CYCLES'
    s.render.use_persistent_data = True
    s.cycles.device = 'CPU'
    s.cycles.use_denoising = False  # Debian 4.3.2 lacks OpenImageDenoise
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = .06
    s.cycles.max_bounces = 4
    s.cycles.diffuse_bounces = 2
    s.cycles.glossy_bounces = 2
    s.cycles.seed = 123
    s.render.resolution_percentage = 100
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGB'
    s.render.image_settings.color_depth = '8'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    return s


def tint(name, base, rough=.6, metallic=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    shader = m.node_tree.nodes['Principled BSDF'].inputs
    shader['Base Color'].default_value = (*base, 1)
    shader['Roughness'].default_value = rough
    shader['Metallic'].default_value = metallic
    return m


def aim(obj, at):
    obj.rotation_euler = (Vector(at) - obj.location).to_track_quat('-Z','Y').to_euler()


def lookdev(scale=1, ground=True):
    s = bpy.context.scene
    s.world = bpy.data.worlds.new('Skylight')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.31, .38, .55, 1)
    bg.inputs[1].default_value = .5
    for label, pos, watts, size, color in [
        ('Warm key',(-1.27, -1.52, 1.73), 74, 1.5, (1, .84, .72)),
        ('Broad fill',(1.3, -1.6, 1.03), 42, 1.4, (.77, .86, 1)),
        ('Edge',(1, 1.25, 1.68), 108, 1.1, (.71, .83, 1))
    ]:
        light = bpy.data.lights.new(label, 'AREA')
        light.shape = 'DISK'
        light.color = color
        light.energy = watts*scale**2
        light.size = size*scale
        obj = bpy.data.objects.new(label, light)
        s.collection.objects.link(obj)
        obj.location = Vector(pos)*scale
        aim(obj, (0,0,.55*scale if ground else 0))
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.0002))
        floor = bpy.context.object
        floor.name = 'Studio floor (render only)'
        floor.data.materials.append(tint('Slate',(.14,.18,.27), .82))
    cam = bpy.data.cameras.new('Review camera')
    cam.type = 'ORTHO'
    cam.clip_start = .001
    s.camera = bpy.data.objects.new('Review camera', cam)
    s.collection.objects.link(s.camera)


def view(pos, at, span):
    c = bpy.context.scene.camera
    c.location = pos
    c.data.ortho_scale = span
    aim(c, at)
    bpy.context.view_layer.update()


def shot(path, size, samples):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y = size
    s.cycles.samples = samples
    s.render.filepath = str(path)
    t = time.perf_counter()
    result = bpy.ops.render.render(write_still=True)
    if 'FINISHED' not in result or not path.is_file():
        raise RuntimeError(f'Cycles did not render {path.name}')
    s.render.filepath = '//frames/'
    return {'image': path.name, 'pixels': size, 'samples': samples,
            'seconds': round(time.perf_counter()-t, 4), 'sha256': sha(path)}


def save(path):
    bpy.context.scene.render.filepath = '//frames/'
    if 'FINISHED' not in bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True):
        raise RuntimeError('Could not save '+path.name)
