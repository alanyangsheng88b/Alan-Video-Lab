# Alpha 9.8: local CAD mesh and PBR maps

- GLB import is local, self-contained, static glTF 2.0 without compression, texture, morph or skin. Limits: 8 MiB, 6000 vertices, 6000 triangles, 50 meshes; original meter-to-mm bounds recorded in review. Mesh transforms are baked into independent mesh objects and normalized to a 3-unit display envelope; original hierarchy and B-rep not retained. Users must verify model origin/licensing; no third-party files are bundled.
- STEP/STP is not directly supported. Use licensed local CAD conversion (e.g. FreeCAD/Blender workflow), simplify and export untextured GLB.
- PNG/JPEG/WebP maps embedded as 128px maximum RGBA, 512 KiB decoded per-scene budget. Base/emissive sRGB, data maps linear; ORM RGB channels reused, height uses bump rather than displacement. Imported mesh must have UVs. Textures are persisted in project JSON and IndexedDB and freed when switching scenes.
- Material swatch rendering, high-resolution compression, original CAD hierarchy and exact CAD dimensions/measurement UI remain future work.
