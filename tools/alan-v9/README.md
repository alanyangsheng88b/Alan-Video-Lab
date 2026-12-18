# Rebuild Alan V9 offline

Use an authorized local **V8 Expression Pro** source (not the original public Alan). A valid V8 file has SHA-256 `a8ab2a7c3940d869e3f52c562ebbf3b747fea5a434581dcbc8103fb0189f3894`. All inputs and outputs are outside this Git repository, and no step overwrites an input. These commands are authored model operations and do not replace the editor's runtime.

```sh
export OPENBLAS_NUM_THREADS=1
python3 -B tools/alan-v9/v9_eyes.py "$OWNER_V8" "$PRIVATE_DIR/eyes.glb"
python3 -B tools/alan-v9/sculpt_oral.py "$PRIVATE_DIR/eyes.glb" "$PRIVATE_DIR/eyes-mouth.glb"
python3 -B tools/alan-v9/sculpt_contours.py "$PRIVATE_DIR/eyes-mouth.glb" "$PRIVATE_DIR/alan-v9.glb"
python3 -B tools/alan-v9/test_contours.py
blender -b -t 2 --factory-startup --disable-autoexec -noaudio --python-exit-code 12 \
  --python tools/alan-v9/check_v9_eyes.py -- "$PRIVATE_DIR/alan-v9.glb"
```

Python requires NumPy and SciPy for the complete build. Ocular and contour scripts need NumPy; the independent eye contact test uses Blender's Python and BVH. Compare hashes only with the same floating-point stack. Do not add `.glb`, poses, design attachments, recovery keys or render images to this public directory.

The two oral corrective maps are physically distinct vertex offsets for a silent open grin and a rounded opening. They are **not** counted as Apple channels, and the native editor bounds and disables them when audio/capture drives the mouth. Where these mechanisms differ, audit the actual browser presentation and unswapped rig, not arbitrary simultaneous largest slider settings.
