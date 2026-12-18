"""Matched Blender CPU evaluation. Supply V3.1 receipt and V3.2 material receipt.
For normal PBR testing use compare_v31_blender.py, same units and light rig.
"""
import argparse
import json
import math
import os
import runpy
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

os.umask(0o077)
p = argparse.ArgumentParser()
for k in ("helper","before","after","out"):
    p.add_argument("--"+k, type=Path, required=True)
p.add_argument("--size", type=int, default=384)
p.add_argument("--samples", type=int, default=10)
p.add_argument("--glasses", action="store_true")
a = p.parse_args(sys.argv[sys.argv.index("--")+1:])
lib = runpy.run_path(str(a.helper))
require, sha = lib["require"], lib["digest"]
a.out.mkdir(mode=0o700,parents=True,exist_ok=False)
doc = dict(blender=bpy.app.version_string, size=a.size, samples=a.samples,
           rig="compare_v31_blender; mirror reverses key across X", frames=[])
for label, path in [("before", a.before), ("after", a.after)]:
    receipt = json.loads(path.with_suffix(".json").read_text())
    require(receipt["inputSha256"] == doc.setdefault("inputSha256", receipt["inputSha256"]), "Different input")
    doc[label] = lib["parse_glb"](path, receipt["glbSha256"])
    s = lib["reset"]()
    require('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(path.resolve())), "Import failed")
    s.frame_set(0)
    bpy.context.view_layer.update()
    lo, hi = lib["evaluated_bounds"](s)
    meshes = lib["render_meshes"](s)
    if a.glasses:
        glasses = next(o for o in meshes if "Eyewear" in o.name)
    if label == "before":
        center, h = (hi+lo)*.5, hi.z-lo.z
        focus = center
        if a.glasses:
            focus = sum((glasses.matrix_world @ Vector(v) for v in glasses.bound_box), Vector()) / 8
            focus += Vector((0, .024*h, -.01*h))
        doc.update(center=list(center), focus=list(focus), height=h)
    else:
        require(abs(hi.z-lo.z-h) < h*.001, "Mismatched heights")
    s.world = bpy.data.worlds.new('Studio')
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (.7,.74,.82,1)
    bg.inputs[1].default_value = .7
    lights = {}
    for name, pos, power, radius, color in [
            ('key', [-1.4,-1.6,1.1],71,1.75,[1,.92,.88]),
            ('fill',[1.4,-1.5,.42],38,1.8,[.89,.93,1]),
            ('rim',[1.25,1.1,1.1],76,1.2,[.87,.91,1])]:
        lamp = bpy.data.lights.new(name,"AREA")
        lamp.shape = 'DISK'
        lamp.energy = power*h*h
        lamp.size = radius*h
        lamp.color = color
        o = bpy.data.objects.new(name,lamp)
        s.collection.objects.link(o)
        o.location = center+Vector(pos)*h
        o.rotation_euler = (center-o.location).to_track_quat('-Z','Y').to_euler()
        lights[name] = o
    camera = bpy.data.cameras.new('Review')
    camera.type = 'ORTHO'
    camera.ortho_scale = (.303 if a.glasses else 1.20)*h
    camera.clip_start = .01*h
    camera.clip_end = 100*h
    c = bpy.data.objects.new("Review",camera)
    s.collection.objects.link(c)
    s.camera = c
    s.render.resolution_x = s.render.resolution_y = a.size
    s.render.film_transparent = True
    s.render.image_settings.color_mode = 'RGBA'
    s.cycles.samples = a.samples
    s.cycles.max_bounces = 1
    s.cycles.use_denoising = False
    s.cycles.diffuse_bounces = s.cycles.glossy_bounces = 1
    def render(deg, kind):
        angle = math.radians(deg)
        c.location = focus + Vector((3*math.sin(angle), -3*math.cos(angle), 0))*h
        c.rotation_euler = (focus-c.location).to_track_quat("-Z","Y").to_euler()
        bpy.context.view_layer.update()
        filename = a.out/f"{label}-{kind}-{deg}.png"
        s.render.filepath = str(filename.resolve())
        start = time.monotonic()
        require('FINISHED' in bpy.ops.render.render(write_still=True) and filename.is_file(), "Render failed")
        doc["frames"].append(dict(file=filename.name,sha256=sha(filename),seconds=round(time.monotonic()-start,3)))
    for angle in ([0,45,90] if a.glasses else [0]):
        render(angle,"studio")
    if a.glasses:
        glasses.hide_render = True
        render(0,"detached")
        render(45,"detached")
    else:
        key = lights["key"]
        key.location.x = 2*center.x - key.location.x
        key.rotation_euler = (center-key.location).to_track_quat('-Z','Y').to_euler()
        render(0,"reverse")
lib["report"](a.out/"renders.json", doc)
