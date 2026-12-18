"""Inspect an actual authorized GLB in Blender CPU; do not change raw geometry or rig."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
import struct
import sys
from time import perf_counter

import bpy
from mathutils import Matrix, Vector
import numpy as np

os.umask(0o077)
MAX_BYTES=500*1024*1024
MAX_TRIANGLES=2000000
SEMANTIC='alan-v3-blender-phase-a/1'

def require(ok,msg):
    if not ok: raise ValueError(msg)
def digest(path):
    with path.open('rb') as fd: return hashlib.file_digest(fd,'sha256').hexdigest()
def report(path,value):
    p=path.with_suffix('.part')
    p.write_text(json.dumps(value,ensure_ascii=False,allow_nan=False,indent=2)+'\n')
    p.replace(path)

def parse_glb(path,expected):
    require(path.is_file() and path.suffix.lower()=='.glb','Provide the actual generated GLB file')
    sha=digest(path)
    require(sha==expected,'GLB bytes do not match the signed-off source')
    raw=path.read_bytes() if 20<=path.stat().st_size<=MAX_BYTES else b''
    require(len(raw)>=20 and raw[:4]==b'glTF','Not a supported GLB v2 file')
    _,vers,size=struct.unpack_from('<III',raw)
    require(vers==2 and size==len(raw),'Invalid GLB header')
    chunks={};i=12
    while i<len(raw):
        require(i+8<=len(raw),'Truncated chunk header')
        n,k=struct.unpack_from('<I4s',raw,i); i+=8
        require(n%4==0 and i+n<=len(raw) and k not in chunks,'Invalid GLB chunk layout')
        chunks[k]=(i,n);i+=n
    require(list(chunks) and next(iter(chunks))==b'JSON' and b'BIN\0' in chunks,'Require self-contained JSON + BIN chunks')
    jsize=chunks[b'JSON'][1]
    require(jsize<=12*1024*1024,'Oversized GLB JSON')
    off=chunks[b'JSON'][0]
    g=json.loads(raw[off:off+jsize])
    buffers=g.get('buffers',[])
    require(len(buffers)==1 and not buffers[0].get('uri'),'External or secondary buffers disallowed')
    b,n=chunks[b'BIN\0']; payload=memoryview(raw)[b:b+n]
    vs=g.get('bufferViews',[])
    require(0<=buffers[0]['byteLength']<=n and n-buffers[0]['byteLength']<=3,'Invalid embedded buffer size')
    images=[]
    for ii,img in enumerate(g.get('images',[])):
        require(not img.get('uri'),'External image references disallowed; require embedded GLB')
        view_index=img.get('bufferView',-1)
        require(isinstance(view_index,int) and 0<=view_index<len(vs),'Invalid embedded image view')
        v=vs[view_index]; op=v.get('byteOffset',0); ln=v.get('byteLength',0)
        require(v.get('buffer',0)==0 and ln>0 and 0<=op<op+ln<=n,'Invalid embedded image allocation')
        blob=payload[op:op+ln]; magic=bytes(blob[:16])
        kind='image/png' if magic.startswith(b'\x89PNG\r\n\x1a\n') else 'image/jpeg' if magic.startswith(b'\xff\xd8\xff') else 'image/webp' if magic[:4]==b'RIFF' and magic[8:12]==b'WEBP' else 'unsupported'
        require(kind!='unsupported' and img.get('mimeType',kind)==kind,'Unsupported image or incorrect MIME')
        images.append({'imageIndex':ii,'mime':kind,'byteCount':ln,'sha256':hashlib.sha256(blob).hexdigest()})
    ts=g.get('textures',[])
    material_uses=[]; primitives=[]
    for mi,m in enumerate(g.get('materials',[])):
        pbr=m.get('pbrMetallicRoughness',{})
        for channel,v in {'baseColor':pbr.get('baseColorTexture'),'metallicRoughness':pbr.get('metallicRoughnessTexture'),
                          'normal':m.get('normalTexture'),'occlusion':m.get('occlusionTexture'),'emissive':m.get('emissiveTexture')}.items():
            if v:
                ti=v.get('index',-1); require(0<=ti<len(ts),'Invalid texture index')
                t=ts[ti];si=t.get('source',t.get('extensions',{}).get('EXT_texture_webp',{}).get('source',-1))
                require(0<=si<len(images),'No verified texture source')
                material_uses.append({'material':mi,'channel':channel,'image':si,'uvSet':v.get('texCoord',0)})
    for mesh in g.get('meshes',[]):
        for p in mesh.get('primitives',[]):
            a=p.get('attributes',{})
            primitives.append(dict(mode=p.get('mode',4),hasPosition='POSITION' in a,hasNormal='NORMAL' in a,
                                   hasUV='TEXCOORD_0' in a,hasVertexColor='COLOR_0' in a,
                                   material=p.get('material'),morphs=len(p.get('targets',[]))))
    require(primitives and any(p['hasPosition'] for p in primitives),'No positioned mesh')
    require(not any('uri' in entity for entity in buffers+g.get('images',[])),'URIs not allowed')
    print('Original GLB SHA-256:',sha,flush=True)
    return {'sha256':sha,'bytes':len(raw),'generator':g.get('asset',{}).get('generator'),
            'meshes':len(g.get('meshes',[])),'nodes':len(g.get('nodes',[])),'skins':len(g.get('skins',[])),
            'animations':len(g.get('animations',[])),'textures':len(ts),'embeddedImages':images,
            'extensionsUsed':g.get('extensionsUsed',[]),'materialBindings':material_uses,
            'primitives':primitives}

def mesh_arrays(obj):
    m=obj.data; m.calc_loop_triangles()
    xyz=np.empty(len(m.vertices)*3,dtype=np.float32);m.vertices.foreach_get('co',xyz)
    w=np.asarray(obj.matrix_world,dtype=np.float64)
    v=xyz.reshape(-1,3)@w[:3,:3].T+w[:3,3]
    tri=np.empty(len(m.loop_triangles)*3,dtype=np.int32)
    m.loop_triangles.foreach_get('vertices',tri)
    tri=tri.reshape(-1,3)
    uv=m.uv_layers.active
    uvinfo=None
    if uv and tri.size:
        flat=np.empty(2*len(uv.data),dtype=np.float32)
        uv.data.foreach_get('uv',flat)
        flat=flat.reshape(-1,2)
        l=np.empty(len(tri)*3,dtype=np.int32);m.loop_triangles.foreach_get('loops',l)
        q=flat[l].reshape(-1,3,2)
        z=(q[:,1,0]-q[:,0,0])*(q[:,2,1]-q[:,0,1])-(q[:,1,1]-q[:,0,1])*(q[:,2,0]-q[:,0,0])
        require(np.isfinite(flat).all(),'Imported GLB contains non-finite UVs')
        uvinfo={'uvCorners':int(len(flat)), 'degenerateUvTriangles':int((np.abs(z)<=1e-12).sum()),
                'min':flat.min(0).tolist(),'max':flat.max(0).tolist()}
    require(np.isfinite(v).all(),'Imported GLB contains nonfinite mesh coordinates')
    return v,tri,uvinfo

def imported_info():
    result={'meshObjects':[],'images':[],'materials':[],'armatures':[],'animationActions':len(bpy.data.actions)}
    verts=[]; ts=[]; offsets=0;tri_total=0
    items=render_meshes(bpy.context.scene)
    require(items,'Native Blender importer returned no meshes')
    for obj in sorted(items,key=lambda o:o.name):
        v,tri,uv=mesh_arrays(obj)
        if not len(v) or not len(tri): continue
        tri_total+=len(tri)
        require(tri_total<=MAX_TRIANGLES,'Native QA budget exceeded; geometry is not certified')
        morphs=list(obj.data.shape_keys.key_blocks)[1:] if obj.data.shape_keys else []
        result['meshObjects'].append({'name':obj.name,'vertices':len(v),'triangles':len(tri),'uv':uv,
             'colorLayers':len(obj.data.color_attributes),'morphTargets':len(morphs),
             'materialSlots':[m.name if m else None for m in obj.data.materials]})
        verts.append(v);ts.append(tri+offsets);offsets+=len(v)
    require(verts and tri_total>0,'Native importer produced no initialized triangles')
    v=np.vstack(verts);t=np.vstack(ts)
    lo=v.min(0);hi=v.max(0); span=(hi-lo)
    max_side=float(max(span))
    require(max_side>1e-9 and span[2]>1e-9,'Mesh lacks measurable extent')
    p0=v[t[:,0]]
    p1=v[t[:,1]]
    p2=v[t[:,2]]
    area=np.linalg.norm(np.cross(p1-p0,p2-p0),axis=1)*.5
    result.update(vertices=len(v),triangles=len(t),degenerateTriangles=int((area<=max_side**2*1e-12).sum()),
                  worldBounds=[lo.tolist(),hi.tolist()],axisSpans=span.tolist())
    # Temporary positional welding only for diagnostic adjacency; UV seams may duplicate vertices.
    q=np.rint((v-lo)/(max_side*1e-6)).astype(np.int64)
    w,inv=np.unique(q,axis=0,return_inverse=True)
    f=inv[t]
    ok=(f[:,0]!=f[:,1])&(f[:,1]!=f[:,2])&(f[:,2]!=f[:,0])&(area>max_side**2*1e-12)
    f=f[ok]
    require(len(f)>0,'All mesh triangles degenerate')
    edges=np.sort(np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]),axis=1)
    u,c=np.unique(edges,axis=0,return_counts=True)
    idx=np.arange(len(w),dtype=np.int32)
    def root(x):
        while idx[x]!=x:
            idx[x]=idx[idx[x]]
            x=idx[x]
        return x
    for i,j in u.tolist():
        a,b=int(root(i)),int(root(j))
        if a!=b:
            if a>b: a,b=b,a
            idx[b]=a
    roots=np.asarray([root(int(i)) for i in f[:,0]])
    component_counts=np.unique(roots,return_counts=True)[1]
    face_counts=np.sort(component_counts)[::-1].tolist()
    result['topologyAfterDiagnosticWeld']={'weldToleranceInModelUnits':max_side*1e-6,'vertices':len(w),
       'openBoundaryEdges':int((c==1).sum()),'nonmanifoldOverTwoFacesEdges':int((c>2).sum()),
       'duplicateUnorientedFaces':int(len(f)-len(np.unique(np.sort(f,axis=1),axis=0))),
       'componentsWithFaces':len(face_counts),'topComponentTriangleCounts':face_counts[:16],
       'largestComponentTriangleShare':float(face_counts[0]/len(f)),
       'note':'Model untouched; duplicate coordinates quantized only for diagnostics. Boundary edges can be intentional.'}
    for obj in sorted(bpy.context.scene.objects,key=lambda o:o.name):
        if obj.type=='ARMATURE': result['armatures'].append({'name':obj.name,'bones':len(obj.data.bones)})
    used_images=set()
    for mesh in items:
        for m in mesh.data.materials:
            if not (m and m.use_nodes): continue
            row={'name':m.name,'textureOnBaseColorLinks':[],
                 'textureOnOtherLinks':[],'vertexColorNodes':[],
                 'connectedToSurface':[]}
            by_output=[n for n in m.node_tree.nodes if n.bl_idname=='ShaderNodeOutputMaterial' and n.is_active_output]
            reachable=set(); stack=[lk.from_node for n in by_output for lk in n.inputs['Surface'].links]
            while stack:
                n=stack.pop()
                if n.name in reachable: continue
                reachable.add(n.name); stack.extend(lk.from_node for inp in n.inputs for lk in inp.links)
            if not by_output: continue
            for n in m.node_tree.nodes:
                if n.name not in reachable: continue
                row['connectedToSurface'].append(n.bl_idname)
                if n.bl_idname=='ShaderNodeVertexColor': row['vertexColorNodes'].append(n.name)
                if n.bl_idname=='ShaderNodeTexImage' and n.image:
                    used_images.add(n.image.name)
                    target=[(lk.to_node.bl_idname,lk.to_socket.name) for op in n.outputs for lk in op.links]
                    if any(kind=='ShaderNodeBsdfPrincipled' and name=='Base Color' for kind,name in target):
                        row['textureOnBaseColorLinks'].append(n.image.name)
                    else: row['textureOnOtherLinks'].append({'name':n.image.name,'targets':[list(z) for z in target]})
            if row not in result['materials']: result['materials'].append(row)
    for im in sorted(bpy.data.images,key=lambda im:im.name):
        if im.name not in used_images: continue
        width,height=tuple(im.size)
        require(width>0 and height>0,'Embedded active texture did not decode')
        require(width*height<=32*1024*1024,'Embedded image exceeds CPU QA limits')
        f=np.empty(len(im.pixels),dtype=np.float32); im.pixels.foreach_get(f)
        q=f.reshape(-1,im.channels)[::max(1,len(f)//(4096*im.channels))]
        require(np.isfinite(q).all(),'Native texture contains nonfinite values')
        result['images'].append({'name':im.name,'size':[width,height],'channels':im.channels,
              'packedSha256':hashlib.sha256(im.packed_file.data).hexdigest() if im.packed_file else None,
              'samples':len(q),'rgbaMin':q.min(0).tolist(),'rgbaMax':q.max(0).tolist(),
              'channelStdev':q.std(0).tolist()})
    return result

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version=0
    s=bpy.context.scene
    s.name='Alan Character Studio V3 · raw asset review'
    s.unit_settings.system='NONE'  # GLB coordinates, no claimed real-world body size
    s.render.engine='CYCLES';s.cycles.device='CPU';s.render.use_persistent_data=True
    s.cycles.max_bounces=4;s.cycles.diffuse_bounces=2;s.cycles.glossy_bounces=2
    s.cycles.seed=123;s.cycles.use_animated_seed=False;s.cycles.use_adaptive_sampling=False
    s.render.resolution_percentage=100
    s.render.image_settings.file_format='PNG'
    s.render.image_settings.color_mode='RGB'
    s.render.image_settings.color_depth='8'
    s.view_settings.view_transform='AgX'
    s.view_settings.look='AgX - Medium High Contrast'
    return s

def render_meshes(s):
    # The glTF importer adds hidden bone custom shapes in glTF_not_exported.
    # Include objects present in at least one visible render collection.
    seen=set(); result=[]
    def collect(coll):
        if coll.hide_render: return
        for o in coll.objects:
            if o.type=='MESH' and not o.hide_render and not o.get('alanV3Review') and o.name not in seen:
                result.append(o);seen.add(o.name)
        for c in coll.children: collect(c)
    collect(s.collection)
    return result

def evaluated_bounds(s):
    q=[]
    graph=bpy.context.evaluated_depsgraph_get()
    for obj in render_meshes(s):
        o=obj.evaluated_get(graph)
        if not o.data.vertices: continue
        xyz=np.empty(len(o.data.vertices)*3,dtype=np.float32)
        o.data.vertices.foreach_get('co',xyz)
        m=np.asarray(o.matrix_world,dtype=np.float64)
        v=xyz.reshape(-1,3)@m[:3,:3].T+m[:3,3]
        q.append((v.min(0),v.max(0)))
    require(q,'No evaluated mesh for matched framing')
    return Vector(np.min(np.array([x[0] for x in q]),axis=0)),Vector(np.max(np.array([x[1] for x in q]),axis=0))

def setup_render(s,info,a):
    # Leave the model transforms untouched. Animated V2.5 is evaluated in a
    # deliberately disclosed bind stance; its raw vertex datablock is not
    # evidence of displayed skinned height or actual ground contact.
    for o in s.objects:
        if o.type=='ARMATURE': o.data.pose_position='REST'
        for ad in [o.animation_data,getattr(getattr(o.data,'shape_keys',None),'animation_data',None)]:
            if ad:
                ad.action=None
                for nl in ad.nla_tracks: nl.mute=True
    s.frame_set(0); bpy.context.view_layer.update()
    lo,hi=evaluated_bounds(s)
    center=Vector(((lo.x+hi.x)*.5,(lo.y+hi.y)*.5,lo.z))
    h=hi.z-lo.z
    require(math.isfinite(h) and h>1e-8,'No height in evaluated scene')
    angle=math.radians(-a.front_turn)
    r=Matrix.Rotation(angle,3,'Z')
    def world(x): return center+r@Vector(x)*h
    s.world=bpy.data.worlds.new('V3 fixed skylight')
    s.world.use_nodes=True
    bg=s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value=(.31,.38,.55,1);bg.inputs[1].default_value=.50
    for name,loc,energy,size,color in [('Key',(-1.27,-1.52,1.73),74,1.5,(1,.84,.72)),
      ('Fill',(1.3,-1.6,1.03),42,1.4,(.77,.86,1)),('Edge',(1,1.25,1.68),108,1.1,(.71,.83,1))]:
        ld=bpy.data.lights.new(name,'AREA');ld.shape='DISK';ld.energy=energy*h*h;ld.size=size*h;ld.color=color
        o=bpy.data.objects.new(name,ld);s.collection.objects.link(o);o.location=world(loc)
        o.rotation_euler=(world((0,0,.54))-o.location).to_track_quat('-Z','Y').to_euler()
    bpy.ops.mesh.primitive_plane_add(size=200*h,location=world((0,0,-.0002)))
    floor=bpy.context.object;floor.name='Review ground only';floor['alanV3Review']=True
    dm=bpy.data.materials.new('Review ground only');dm.use_nodes=True
    bs=dm.node_tree.nodes['Principled BSDF'];bs.inputs['Base Color'].default_value=(.14,.18,.27,1)
    bs.inputs['Roughness'].default_value=.82;floor.data.materials.append(dm)
    co=bpy.data.cameras.new('Review camera');co.type='ORTHO';co.clip_start=.001*h;co.clip_end=500*h;co.ortho_scale=1.33*h
    c=bpy.data.objects.new('Review camera',co);s.collection.objects.link(c);s.camera=c
    s.render.resolution_x=s.render.resolution_y=a.size
    s.cycles.samples=a.samples
    s.cycles.use_denoising=a.denoise
    if a.denoise:
        s.cycles.denoiser='OPENIMAGEDENOISE';s.cycles.denoising_prefilter='FAST';s.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'
    def point(rotation):
        turn=math.radians(rotation)
        direction=Vector((math.sin(turn),-math.cos(turn),.055))*2.7
        focus=Vector((0,0,.51))
        c.location=world(focus+direction)
        c.rotation_euler=(world(focus)-c.location).to_track_quat('-Z','Y').to_euler()
        bpy.context.view_layer.update()
    # Held invariant between every subject without writing a transform to it.
    floor_offset=abs(floor.location.z-lo.z)/h
    require(abs(co.ortho_scale/h-1.33)<1e-6 and abs(floor_offset-.0002)<1e-6,'Mismatched evaluated camera/ground')
    q=[]
    for side,rotation in [('front',0),('quarter',45),('side',90),('back',180)]:
        point(rotation)
        out=a.out/(side+'.png');s.render.filepath=str(out)
        t=perf_counter()
        require('FINISHED' in bpy.ops.render.render(write_still=True) and out.stat().st_size>0,'Native view failed')
        q.append({'file':out.name,'azimuthDegrees':rotation,'sha256':digest(out),'seconds':round(perf_counter()-t,3)})
    mask=None
    if getattr(a,'mask',False):
        floor.hide_render=True
        s.render.film_transparent=True
        s.render.image_settings.color_mode='RGBA'
        s.cycles.samples=4
        point(0)
        out=a.out/'front-rgba.png';s.render.filepath=str(out)
        require('FINISHED' in bpy.ops.render.render(write_still=True) and out.stat().st_size>0,'Native alpha view failed')
        mask={'file':out.name,'sha256':digest(out),'sceneGroundVisible':False,
              'filmTransparent':True,'thresholdAdvice':'Use alpha >= 128 as foreground; not pose-corrected.'}
    return {'fixedWorld':'same three lights/AgX in evaluated height units for all subjects','orthographicSize':1.33,'resolution':a.size,
       'samples':a.samples,'denoise':a.denoise,'holdPose':'raw static geometry; actual rigged baseline displayed at bind rest only',
       'sourceUpAfterGlbImport':'Blender +Z','sourceFrontCorrectionDegrees':a.front_turn,
       'evaluatedHeightInNativeUnits':float(h),'evaluatedDisplayedHeightUnits':1.0,
       'normalizedGroundOffset':floor_offset,'displayRecipe':'v2: cameras/lights in evaluated height units; do not transform subject',
       'doesNotChangeSavedNativeScene':True,'captures':q,'mask':mask}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input',required=True,type=Path)
    p.add_argument('--expected-sha256',required=True)
    p.add_argument('--source',required=True,type=Path)
    p.add_argument('--source-sha256',required=True)
    p.add_argument('--out',required=True,type=Path)
    p.add_argument('--provider',required=True,choices=['triposr','triposr-plus-visible-projection','v25-independent-cpu','synthetic-contract-fixture'])
    p.add_argument('--front-turn',type=int,choices=[0,90,180,270],default=0)
    p.add_argument('--samples',type=int,default=16,choices=range(1,65))
    p.add_argument('--size',type=int,default=512,choices=[256,384,512,640,768])
    p.add_argument('--denoise',action='store_true')
    p.add_argument('--skip-views',action='store_true')
    a=p.parse_args(sys.argv[sys.argv.index('--')+1:])
    require(bpy.app.background and '--disable-autoexec' in sys.argv[:sys.argv.index('--')],'Use headless Blender with --disable-autoexec')
    require(a.source.is_file() and digest(a.source)==a.source_sha256,'Authorized synthetic source does not match its receipt')
    a.out.mkdir(mode=0o700,parents=False,exist_ok=False)
    path=a.out/'inspection.json'
    r={'schema':SEMANTIC,'declaredProvider':a.provider,'sourceSha256':a.source_sha256,'status':'started',
       'blender':bpy.app.version_string,'environment':'Dot Cloud CPU',
       'riggingPerformed':False,'reconstructionOrLikenessCertified':False,
       'humanVisualReview':'not performed by this script','physicalDeviceTest':False,
       'sourceImageIncluded':False,'realWorldDimensionsCertified':False,
       'visibleSourcePixelsProjectedIntoTexture':a.provider=='triposr-plus-visible-projection'}
    try:
        r['glb']=parse_glb(a.input,a.expected_sha256)
        if a.provider.startswith('triposr'):
            require(not r['glb']['skins'] and not r['glb']['animations'] and not any(x['morphs'] for x in r['glb']['primitives']),
                    'Claimed raw TripoSR glb unexpectedly declares rigs/animations; verify provenance')
        s=reset()
        require('FINISHED' in bpy.ops.import_scene.gltf(filepath=str(a.input),import_pack_images=True),'GLB import not finished')
        bpy.context.view_layer.update()
        if not bpy.data.filepath: bpy.ops.file.pack_all()
        r['blenderImport']=imported_info()
        if r['glb']['embeddedImages']:
            imported=r['blenderImport']
            node_uses=any(x['textureOnBaseColorLinks'] or x['textureOnOtherLinks'] for x in imported['materials'])
            require(node_uses and imported['images'] and all(x['packedSha256'] for x in imported['images']),
                    'Embedded texture not actively bound and packed in imported node graph')
        r['materialsReadback']={'activeImages':len(r['blenderImport']['images']),
          'hasUsableUv':any(x['uv'] and x['uv']['degenerateUvTriangles']<x['triangles'] for x in r['blenderImport']['meshObjects']),
          'importedPackedSourceImageMatches':sorted(set(x['packedSha256'] for x in r['blenderImport']['images'])&
              set(x['sha256'] for x in r['glb']['embeddedImages'])),
          'hasVertexColors':any(x['colorLayers'] for x in r['blenderImport']['meshObjects']),
          'constantActiveImageNames':[x['name'] for x in r['blenderImport']['images'] if max(x['channelStdev'][:3])<.002]}
        master=a.out/('Raw-neural-review.blend' if a.provider=='triposr' else 'Texture-projection-diagnostic.blend' if a.provider=='triposr-plus-visible-projection' else 'Comparison-source-review.blend')
        s['Review provider as declared, not proven by file bytes']=a.provider
        s['Review source GLB SHA-256']=a.expected_sha256
        require('FINISHED' in bpy.ops.wm.save_as_mainfile(filepath=str(master),compress=True),'Save native scene failed')
        r['nativeBlend']={'file':master.name,'sha256':digest(master),'bytes':master.stat().st_size}
        require('FINISHED' in bpy.ops.wm.open_mainfile(filepath=str(master),load_ui=False,use_scripts=False),'Could not reopen native file')
        require(imported_info()==r['blenderImport'],'Reopened .blend did not reproduce mesh/texture measurements')
        r['nativeBlend']['passedReopen']=True
        if not a.skip_views:
            r['views']=setup_render(bpy.context.scene,r['blenderImport'],a)
        r['status']='import-reopened-and-rendered' if not a.skip_views else 'import-reopened'
    except Exception as e:
        r['status']='failed';r['reason']=f'{type(e).__name__}: {e}'
        raise
    finally: report(path,r)

if __name__=='__main__': main()
