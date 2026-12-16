"""Prove local edit/export/reload on the existing public Alan rig; no inferred animation claims."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import bpy


def digest(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def read_asset(path):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(path))
    rigs = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    if len(rigs) != 1 or len(rigs[0].data.bones) != 65:
        raise ValueError("public Alan fixture requires exactly 65 bones")
    return rigs[0]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=("author", "verify"))
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sha256", required=True)
    args = parser.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    source = args.source.resolve(strict=True)
    output = args.output.resolve()
    if output.exists() or digest(source) != args.sha256:
        raise ValueError("refusing to overwrite or operate on unexpected input")
    arm = read_asset(source)
    name = "mixamorig:RightForeArm"
    pose = arm.pose.bones[name]
    scene = bpy.context.scene
    if args.mode == "author":
        if output.suffix != ".glb":
            raise ValueError("GLB expected")
        scene.render.fps = 24
        scene.frame_start, scene.frame_end = 1, 25
        pose.rotation_mode = "XYZ"
        for frame, rotation in [(1, 0), (13, 0.6), (25, 0)]:
            pose.rotation_euler = (rotation, 0, 0)
            pose.keyframe_insert(data_path="rotation_euler", frame=frame, group=name)
        arm.animation_data.action.name = "Existing Alan: forearm edit smoke"
        flags = bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB",
                                          export_animations=True, export_frame_range=True)
        if "FINISHED" not in flags or not output.is_file():
            raise RuntimeError("export did not finish")
        return
    if output.suffix != ".json":
        raise ValueError("JSON report expected")
    animated = arm.animation_data
    if not animated or not (animated.action or len(animated.nla_tracks)):
        raise ValueError("no reloaded action clips")
    clip = animated.action or animated.nla_tracks[0].strips[0]
    bounds = clip.frame_range if animated.action else (clip.frame_start, clip.frame_end)
    frames = [int(round(f)) for f in bounds]
    frames.insert(1, (frames[0] + frames[1]) // 2)
    samples=[]
    for frame in frames:
        scene.frame_set(frame)
        bpy.context.view_layer.update()
        evaluated = arm.evaluated_get(bpy.context.evaluated_depsgraph_get())
        samples.append(evaluated.pose.bones[name].matrix.to_quaternion())
    offset = min(samples[0].rotation_difference(samples[1]).angle,
                 samples[1].rotation_difference(samples[2]).angle)
    if not 0.4 < offset < 0.85:
        raise ValueError("keyed motion not observed after independent reload")
    output.write_text(json.dumps({"sha256": args.sha256, "rigJoints": 65,
        "animationReloaded": True, "samples": frames, "forearmRadians": offset,
        "fixture": "existing-public-alan-not-neural-output",
        "visualQualityOrNewAvatarBindingVerified": False,
        "blender": bpy.app.version_string}, indent=2)+"\n")


if __name__ == '__main__':
    main()
