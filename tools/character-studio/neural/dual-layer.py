"""V3.1 offline dual-layer torso motion experiment; requires Blender 4.3, NumPy.

Only accepts the single primitive, embedded, upright TripoSR export verified
by the operator. No job runner executes this experimental code automatically.
See dual-layer.md for the procedure and known limits.
"""
import argparse
import heapq
import json
import os
from pathlib import Path
import runpy
import struct
import sys
import time

import bpy
from mathutils import Vector, Quaternion, geometry
from mathutils.bvhtree import BVHTree
import numpy as np

os.umask(0o077)
SIBLING = Path(__file__).resolve().parent
inspect = runpy.run_path(str(SIBLING / 'inspect-v3.py'))
require = inspect['require']
digest = inspect['digest']


def read_mesh(path, expected):
    audit = inspect['parse_glb'](path, expected)
    require(audit['meshes'] == 1 and len(audit['primitives']) == 1 and
            not audit['skins'] and not audit['animations'] and len(audit['embeddedImages']) == 1,
            'require a raw static TripoSR export with one embedded image')
    blob = path.read_bytes()
    n, = struct.unpack_from('<I', blob, 12)
    doc = json.loads(blob[20:20+n])
    require(len(doc['nodes']) == 2 and doc['nodes'][1]['mesh'] == 0 and
            doc['nodes'][0]['children'] == [1] and
            all(not set(x).intersection(['translation','rotation','scale','matrix']) for x in doc['nodes']),
            'Unexpected coordinate transform')
    data = bytearray(blob[n+28:])
    mesh = doc['meshes'][0]['primitives'][0]
    require(not mesh.get('targets') and mesh.get('mode',4)==4 and
            {'POSITION','TEXCOORD_0','NORMAL'} <= set(mesh['attributes']), 'Unexpected layout')

    def array(index, comp, kind, channels, dtype):
        a = doc['accessors'][index]
        v = doc['bufferViews'][a['bufferView']]
        count = a['count']
        require(a['componentType']==comp and a['type']==kind and 'sparse' not in a and
                v.get('buffer',0)==0 and 'byteStride' not in v and 0<count<=1200000 and
                0<=a.get('byteOffset',0) and a.get('byteOffset',0)+count*channels*4<=v['byteLength']
                and 0<=v.get('byteOffset',0)<=len(data)-v['byteLength'], 'Invalid accession')
        return np.frombuffer(data, dtype, count*channels,
                            v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,channels).copy()
    xyz = array(mesh['attributes']['POSITION'],5126,'VEC3',3,'<f4')
    faces = array(mesh['indices'],5125,'SCALAR',1,'<u4').reshape(-1,3)
    require(len(xyz)<300000 and len(faces)<300000 and faces.max()<len(xyz) and np.isfinite(xyz).all(),
            'Bad or excessive geometry')
    return xyz, faces, doc, data, audit['embeddedImages'][0]['sha256']


def normalize(v):
    n = np.linalg.norm(v)
    require(n > 1e-8,'Ill-conditioned joint direction')
    return v/n


def ease(x, a, b):
    t = np.clip((x-a)/(b-a),0,1)
    return t*t*(3-2*t)


def adjacency(x, faces):
    adj = [set() for _ in x]
    for a,b,c in faces.tolist():
        adj[a].update([b,c]); adj[b].update([a,c]); adj[c].update([a,b])
    return adj


def armpath(side, points, adj, center, shoulder, clav, hip, depth):
    """Geodesic transverse rings: follow bent sleeves into depth, not x alone."""
    x,y,z = points.T
    dx = (x-center)*side
    region = ((dx>shoulder*.87) | ((dx>shoulder*.4)&(np.abs(z-depth)>.15)))
    region &= (y>hip-.21)&(y<clav+.042)
    origin = np.array([center+side*shoulder,clav,depth])
    src = np.flatnonzero(region & (np.linalg.norm(points-origin,axis=1)<.075))
    require(len(src)>2,'Shoulder not resolved')
    dist=np.full(len(x),np.inf)
    heap=[]
    for i in src:
        dist[i] = np.linalg.norm(points[i]-origin)
        heapq.heappush(heap,(dist[i],i))
    while heap:
        d,i = heapq.heappop(heap)
        if d>dist[i]: continue
        for j in adj[i]:
            if not region[j]: continue
            nd = d+np.linalg.norm(points[i]-points[j])
            if nd < dist[j]:
                dist[j] = nd
                heapq.heappush(heap,(nd,j))
    dmax=np.quantile(dist[np.isfinite(dist)],.99)
    require(.18<dmax<.8,'Cannot isolate arm from trunk')
    def ring(frac):
        idx = np.isfinite(dist) & (np.abs(dist-dmax*frac) < .036)
        require(idx.sum()>=3,'Unreliable sleeve cross-section')
        return points[idx].mean(0)
    fore, wrist, tip = ring(.47),ring(.83),ring(.98)
    require(min(np.linalg.norm(fore-origin), np.linalg.norm(wrist-fore))>.054,
            'Cannot place chain on merged sleeve')
    return origin,fore,wrist,tip


def fit(points, faces, bridge):
    """Limited to front-facing, full-height, unclipped, separated limbs."""
    y0 = points[:,1].min()
    height = np.ptp(points[:,1])
    base = np.array([0.,y0,0.])
    require(.15<height<4.,'Unknown mesh scale')
    p = (points-base)/height
    x,y,z = p.T
    require(.22<np.ptp(x)<1.3 and np.ptp(z)<.84,'Unexpected axis or framing')
    adj = adjacency(p,faces)
    ref = {j['name']:np.array(j['xyz']) for j in bridge['joints']}
    require(len(ref)==65,'Unexpected V2.5 rig')
    center = np.median(x[(y>.4)&(y<.65)])
    def core(t,r=.1,hh=.028):
        group = p[(np.abs(y-t)<hh)&(np.abs(x-center)<r)]
        require(len(group)>4,'Sparse slice')
        return np.array([np.median(group[:,0]),t,np.median(group[:,2])])
    widths=[]
    for t in np.linspace(.62,.85,33):
        section = p[np.abs(y-t)<.015]
        if len(section)>6:
            widths.append((np.ptp(section[:,0]),t))
    require(widths,'No head/neck transition')
    neck = min(widths)[1]
    head = core(.5*(neck+1),.21)
    center = (core(.56,.16)[0]+head[0])*.5
    leg = np.clip(neck*.56,.30,.49)
    clav = neck-.058
    torso = core((leg+clav)*.5,.14,.065)
    root = np.array([center,leg,torso[2]])
    torso[0] = center
    joints = dict(Hips=root,Spine=torso*.57+root*.43,
                  Spine1=torso*.59+core(clav)*.41,Spine2=core(clav),Neck=core(neck),
                  Head=head,HeadTop_End=core(.975,.2))
    # A small vertical trunk tilt is preserved; avoid moving the center with a bag.
    for name in ('Spine','Spine1','Spine2','Neck'): joints[name][0]=center
    torso_x = np.abs(x-center)
    mid = (np.abs(y-(clav+leg)*.5)<.060) & (torso_x < .16)
    shoulder = float(np.clip(np.quantile(torso_x[mid],.92),.069,.158))
    for sign, side in ((1,'Left'),(-1,'Right')):
        dx = (x-center)*sign
        def lower(t):
            part = p[(dx>.007)&(dx<.158)&(np.abs(y-t)<.028)]
            require(len(part)>3,'Foot or leg missing')
            return np.array([np.median(part[:,0]),t,np.median(part[:,2])])
        foot = lower(.069)
        knee = lower(leg*.47)
        thigh = np.array([knee[0],leg-.013,root[2]])
        toe = lower(.03)
        toe[2] = max(toe[2],foot[2]+.025)
        a,e,w,h = armpath(sign,p,adj,center,shoulder,clav,leg,torso[2])
        for key,value in dict(UpLeg=thigh,Leg=knee,Foot=foot,ToeBase=toe,
                              Toe_End=toe+[0,-.005,.018],
                              Shoulder=.5*(a+joints['Spine2']),Arm=a,ForeArm=e,Hand=w).items():
            joints[side+key]=value
        # Keep finger axes for hierarchy interchange only: no digit weighting on
        # the mitten-like surface. Never advertise a solved grasp from this.
        axis = normalize(h-w)
        rotate = np.array(Vector((sign,0,0)).rotation_difference(Vector(axis)).to_matrix())
        reach = np.linalg.norm(h-w) / np.linalg.norm(ref[side+'HandMiddle4']-ref[side+'Hand'])
        for name in ref:
            if name.startswith(side+'Hand') and name!=side+'Hand':
                joints[name]=w+rotate@(ref[name]-ref[side+'Hand'])*reach
    return {name:q*height+base for name,q in joints.items()},height


def skin(p,tri,joints,height,ids,regional=None):
    # Blend nearest anatomical segments, then diffuse *on the cage* to avoid
    # leaking down a Euclidean gap from a sleeve to a different garment.
    d = np.full((len(p),len(ids)),np.inf)
    for chain in (['Hips','Spine','Spine1','Spine2','Neck','Head','HeadTop_End'],
                  *[[s+k for k in ['Shoulder','Arm','ForeArm','Hand']] for s in ['Left','Right']],
                  *[[s+k for k in ['UpLeg','Leg','Foot','ToeBase','Toe_End']] for s in ['Left','Right']]):
        for a,b in zip(chain,chain[1:]):
            start = joints[a]
            v = joints[b]-start
            if a=='Neck': v*=.35
            if a=='Head': start = .68*joints['Neck']+.32*start
            if a.endswith('ForeArm'): v*=.87
            q = p-start
            t = np.clip(q@v/max(np.dot(v,v),1e-12),0,1)
            d[:,ids.index(a)] = np.linalg.norm(q-t[:,None]*v,axis=1)/height
    for side in ['Left','Right']:
        d[:,ids.index(side+'Hand')] = np.linalg.norm(p-joints[side+'Hand'],axis=1)/height
    w=np.exp(-(d*d - np.min(d*d,axis=1,keepdims=True))/.00145)
    w/=w.sum(1,keepdims=True)
    adj=adjacency(p,tri)
    if regional is not None:
        region = runpy.run_path(str(SIBLING / 'v32' / 'regional_skin.py'))
        fence, rows = region['arm_fences'](p,adj,joints,height,ids)
        regional.update(rows)
        return top4(region['constrained_diffuse'](w,adj,fence))
    for _ in range(3):
        avg=np.array([w[list(neighbors)].mean(0) if neighbors else w[i] for i,neighbors in enumerate(adj)])
        w=w*.40+avg*.60
    return top4(w)


def top4(w):
    idx = np.argsort(-w,axis=1)[:,:4]
    keep = np.zeros_like(w)
    np.put_along_axis(keep,idx,np.take_along_axis(w,idx,axis=1),axis=1)
    keep/=keep.sum(1,keepdims=True)
    require(np.isfinite(keep).all(),'Invalid transferred weights')
    return keep


def cage_mesh(v,f,target):
    unique, inv = np.unique(v,axis=0,return_inverse=True)
    welded = inv.reshape(-1)[f]
    me=bpy.data.meshes.new('Decimated control topology')
    me.from_pydata(unique.tolist(),[],welded.tolist())
    me.update()
    obj=bpy.data.objects.new('Control · derived from TripoSR',me)
    bpy.context.scene.collection.objects.link(obj)
    obj.select_set(True)
    bpy.context.view_layer.objects.active=obj
    dec=obj.modifiers.new('Collapse','DECIMATE')
    dec.ratio=np.clip(target/len(f),.015,.74)
    dec.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier=dec.name)
    me.calc_loop_triangles()
    cage=np.array([tuple(v.co) for v in me.vertices])
    tri=np.array([tuple(t.vertices) for t in me.loop_triangles])
    bpy.data.objects.remove(obj,do_unlink=True)
    require(len(tri)<len(f),'Need a lower resolution control layer')
    return cage,tri,unique,inv.reshape(-1)


def transfer(cage,tri,weights,unique,inv):
    tree=BVHTree.FromPolygons(cage.tolist(),tri.tolist(),all_triangles=True)
    dst=np.empty((len(unique),weights.shape[1]))
    residual=[]
    for i,p in enumerate(unique):
        contact,_,face,dist=tree.find_nearest(Vector(p))
        require(contact is not None,'No control surface')
        a,b,c=tri[face]
        uvw=geometry.barycentric_transform(contact,*map(Vector,cage[[a,b,c]]),
                     Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1)))
        dst[i]=np.clip(np.array(uvw),0,1)@weights[[a,b,c]]
        residual.append(dist)
    return top4(dst)[inv],max(residual)


def rotations(clip,joints):
    """Transfer V2.5's root-relative *increments*, never its T-pose rotations."""
    raw = {t['name'].split('.')[0]:t for t in clip['tracks'] if t['name'].endswith('.quaternion')}
    times = raw['Head']['times']
    wave = clip['name']=='wave'
    ids = ['Spine','Spine2','Head','LeftArm','LeftForeArm','LeftHand']
    if not wave:
        ids.extend(['RightArm','RightForeArm','RightHand'])
    def get(track,index):
        x,y,z,w = track['values'][index*4:index*4+4]
        return Quaternion((w,x,y,z)).normalized()
    # Motion is masked to the upper body. Preserve the neural rest geometry.
    shoulder,elbow,hand = [joints['Left'+n] for n in ['Arm','ForeArm','Hand']]
    upper,lower = normalize(elbow-shoulder),normalize(hand-elbow)
    shoulder_delta = Vector(upper).rotation_difference(Vector((.91,-.18,.37)).normalized())
    elbow_delta = (shoulder_delta@Vector(lower)).rotation_difference(Vector((.14,.92,.37)).normalized())
    local_elbow = shoulder_delta.inverted() @ elbow_delta @ shoulder_delta
    ident = Quaternion()
    result = {}
    for joint in ids:
        t=raw[joint]
        first=get(t,0)
        out=[]
        for i,sec in enumerate(times):
            # In/out envelope; added arc retargets a canonical T-pose gesture
            # onto the observed sleeve. No grasp or contact is inferred.
            u=sec/clip['duration']
            arc=float(ease(u,0,.27)*(1-ease(u,.73,1)))
            q=get(t,i)@first.inverted()
            if wave and joint.startswith('Left'):
                target = {'LeftArm':shoulder_delta,'LeftForeArm':local_elbow,'LeftHand':ident}[joint]
                q=ident.slerp(target,arc) @ ident.slerp(q,arc)
            if out and q.dot(out[-1])<0:q.negate()
            out.append(q)
        result[joint]=[[q.x,q.y,q.z,q.w] for q in out]
    return times,result


def export_glb(doc,data,bridge,joints,weights,path):
    ids = [r['name'] for r in bridge['joints']]
    def append(values,kind,comp=5126):
        values=np.asarray(values,dtype='<f4' if comp==5126 else '<u2')
        require(np.isfinite(values).all(),'Nonfinite buffer values')
        data.extend(bytes(-len(data)%4))
        doc['bufferViews'].append({'buffer':0,'byteOffset':len(data),'byteLength':values.nbytes})
        data.extend(values.tobytes())
        acc={'bufferView':len(doc['bufferViews'])-1,'componentType':comp,'count':len(values),'type':kind}
        if kind=='SCALAR': acc.update(min=[float(values.min())],max=[float(values.max())])
        doc['accessors'].append(acc)
        return len(doc['accessors'])-1
    indices = np.argsort(-weights,axis=1)[:,:4]
    attributes = doc['meshes'][0]['primitives'][0]['attributes']
    attributes['JOINTS_0']=append(indices,'VEC4',5123)
    attributes['WEIGHTS_0']=append(np.take_along_axis(weights,indices,axis=1),'VEC4')
    # Use pure translations in source coordinates to keep animation conventions
    # consistent with V2.5 canonicalRig. Bone children are NOT a T-stance.
    node = {name:i+len(doc['nodes']) for i,name in enumerate(ids)}
    ibm=[]
    for row in bridge['joints']:
        key,parent = row['name'],row['parent']
        offset = joints[key] - (joints[parent] if parent else 0)
        item = {'name':key,'translation':offset.tolist()}
        children = [node[j['name']] for j in bridge['joints'] if j['parent']==key]
        if children: item['children']=children
        doc['nodes'].append(item)
        inv=np.eye(4)
        inv[:3,3]=-joints[key]
        ibm.append(inv.T.reshape(-1))
    doc['nodes'][0]['children'].append(node['Hips'])
    doc['nodes'][1]['skin']=0
    doc['nodes'][1]['name']='Neural appearance · experimental skin'
    doc['skins']=[{'skeleton':node['Hips'],'joints':[node[k] for k in ids],
                   'inverseBindMatrices':append(ibm,'MAT4')}]
    doc['animations']=[]
    for clip in sorted(bridge['clips'],key=lambda c:c['name']):
        times,transforms=rotations(clip,joints)
        clip_doc={'name':'experimental-'+clip['name'],'channels':[],'samplers':[]}
        sample_times=append(times,'SCALAR')
        for key,values in transforms.items():
            sampler=len(clip_doc['samplers'])
            clip_doc['samplers'].append({'input':sample_times,'output':append(values,'VEC4'),
                                         'interpolation':'LINEAR'})
            clip_doc['channels'].append({'sampler':sampler,'target':{'node':node[key],'path':'rotation'}})
        doc['animations'].append(clip_doc)
    doc['asset']['extras']={'alanV31':'experimental upper-body transfer only; no finger or face tracking'}
    data.extend(bytes(-len(data)%4))
    doc['buffers'][0]['byteLength']=len(data)
    meta=json.dumps(doc,ensure_ascii=False,allow_nan=False,separators=(',',':')).encode()
    meta+=b' '*(-len(meta)%4)
    path.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(meta)+len(data),len(meta),b'JSON')+
                     meta+struct.pack('<I4s',len(data),b'BIN\0')+data)


def to_blender(points):
    return points[:,[0,2,1]]*np.array([1,-1,1])


def read_evaluated(obj):
    ev=obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    coords=np.empty(len(ev.data.vertices)*3,dtype=np.float32)
    ev.data.vertices.foreach_get('co',coords)
    matrix=np.asarray(ev.matrix_world,dtype=float)
    return coords.reshape(-1,3)@matrix[:3,:3].T+matrix[:3,3]


def maxdist(a,b):
    return float(np.max(np.linalg.norm(a-b,axis=1)))


def bind_master(input_glb,v,cage,tri,weights,ids,out):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    scene.render.fps=20
    bpy.ops.import_scene.gltf(filepath=str(input_glb),merge_vertices=False)
    bpy.context.view_layer.update()
    rig,=[o for o in scene.objects if o.type=='ARMATURE']
    require(set(rig.data.bones.keys())==set(ids),'Reimport changed joint names')
    shell,=[o for o in scene.objects if o.type=='MESH' and o.data.uv_layers and any(m.type=='ARMATURE' for m in o.modifiers)]
    require(shell.data.shape_keys is None and len(shell.data.vertices)==len(v),
            'Unexpected topology change during import')
    for tr in rig.animation_data.nla_tracks:tr.mute=True
    actions={name:next(a for a in bpy.data.actions if name in a.name)
             for name in ['experimental-explain','experimental-wave']}
    for act in actions.values():act.use_fake_user=True
    rig.animation_data.action=None
    rig.data.pose_position='REST'
    scene.frame_set(0)
    x=read_evaluated(shell)
    require(maxdist(x,to_blender(v))<1e-5,'Unexpected world transform or source reordering')
    # Keep the portable skin only as an in-memory comparator, not a second
    # visible copy in the saved scene. Native master uses a real modifier.
    comparator=shell.copy()
    # Group weights live on the Mesh datablock, not on Object.copy().
    shell.data=shell.data.copy()
    scene.collection.objects.link(comparator)
    comparator.hide_render=True
    raw=shell.matrix_world.copy()
    shell.parent=None
    shell.matrix_world=raw
    shell.modifiers.clear()
    shell.vertex_groups.clear()
    shell.name='Neural shell · Surface Deform'
    mesh=bpy.data.meshes.new('Fitted skin cage')
    mesh.from_pydata(to_blender(cage).tolist(),[],tri.tolist())
    mesh.update()
    obj=bpy.data.objects.new('Control · hidden wire cage',mesh)
    scene.collection.objects.link(obj)
    obj.hide_render=True
    obj.display_type='WIRE'
    for j,key in enumerate(ids):
        group=obj.vertex_groups.new(name=key)
        for i in np.flatnonzero(weights[:,j]>0):
            group.add([int(i)],float(weights[i,j]),'REPLACE')
    obj.modifiers.new('Rig','ARMATURE').object=rig
    shell.select_set(True)
    bpy.context.view_layer.objects.active=shell
    md=shell.modifiers.new('Control to appearance','SURFACE_DEFORM')
    md.target=obj
    bpy.context.view_layer.update()
    bpy.ops.object.surfacedeform_bind(modifier=md.name)
    require(md.is_bound,'Unsupported control surface; do not export as dual layer')
    unposed=read_evaluated(shell)
    rest_error=maxdist(unposed,to_blender(v))
    rig.data.pose_position='POSE'
    measurements={}
    _,first,inv=np.unique(v,axis=0,return_index=True,return_inverse=True)
    for action,act in actions.items():
        rig.animation_data.action=act
        end=int(round(act.frame_range[1]))
        native,portable,gap,seam,initial=[],[],[],[],[]
        for frame in range(end+1):
            scene.frame_set(frame)
            shell_v=read_evaluated(shell)
            skin_v=read_evaluated(comparator)
            if frame==0:initial=[maxdist(shell_v,x),maxdist(skin_v,x)]
            native.append(maxdist(shell_v,x))
            portable.append(maxdist(skin_v,x))
            gap.append(maxdist(shell_v,skin_v))
            seam.append(maxdist(shell_v,shell_v[first[inv.reshape(-1)]]))
        measurements[action]=dict(frames=end+1,nativeMotionMax=max(native),glbMotionMax=max(portable),
                                   nativeVsGLBMax=max(gap),seamMax=max(seam),maxRestDrift=max(initial),
                                   nativeLoopError=maxdist(shell_v,x),portableLoopError=maxdist(skin_v,x))
    bpy.data.objects.remove(comparator,do_unlink=True)
    obj.hide_set(True)
    rig.show_in_front=False
    rig.animation_data.action=actions['experimental-explain']
    scene.frame_start=0
    scene.frame_end=int(round(rig.animation_data.action.frame_range[1]))
    scene.frame_set(0)
    for im in bpy.data.images:
        if im.type=='IMAGE' and im.has_data and not im.packed_file:
            im.pack()
    scene['Scope']='V3.1 candidate only. Switch rig actions for motion. Hair, clothing and face are fused.'
    scene['Source GLB SHA256']=digest(input_glb)
    bpy.ops.wm.save_as_mainfile(filepath=str(out),compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(out),load_ui=False,use_scripts=False)
    restored=bpy.data.objects['Neural shell · Surface Deform']
    require(restored.modifiers['Control to appearance'].is_bound,'Surface Deform lost binding')
    bpy.context.scene.frame_set(16)
    require(maxdist(read_evaluated(restored),x)>.001,'No native motion after reopening')
    return dict(joints=len(ids),surfaceBound=True,sourceVertexDrift=max(rest_error,maxdist(x,to_blender(v))),
                reloadedUvTriangleCount=len(restored.data.polygons),motionMeasurements=measurements,
                **{k:max(v[k] for v in measurements.values())
                   for k in ['nativeMotionMax','glbMotionMax','nativeVsGLBMax','seamMax']})


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--input',type=Path,required=True)
    parser.add_argument('--sha256',required=True)
    parser.add_argument('--bridge',type=Path,required=True)
    parser.add_argument("--control-triangles", type=int, default=2200, choices=range(1200,6001), metavar="1200..6000")
    parser.add_argument('--regional-arms',action='store_true',help='V3.2 candidate: partition arm weights by surface distance')
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    start=time.perf_counter()
    bridge=json.loads(args.bridge.read_text())
    require(bridge['format']=='alan-control-source/1','Wrong bridge schema')
    ids=[j['name'] for j in bridge['joints']]
    v,t,doc,data,texture=read_mesh(args.input,args.sha256)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cage,tri,unique,inv=cage_mesh(v,t,args.control_triangles)
    joints,height=fit(unique,inv[t],bridge)
    regional={} if args.regional_arms else None
    weights=skin(cage,tri,joints,height,ids,regional)
    appearance,residual=transfer(cage,tri,weights,unique,inv)
    out=args.out.resolve()
    out.mkdir(parents=True,exist_ok=False)
    glb=out/"unchecked.glb"
    master=out/"unchecked.blend"
    export_glb(doc,data,bridge,joints,appearance,glb)
    post=inspect['parse_glb'](glb,digest(glb))
    report=dict(sourceSha256=args.sha256,sourceTextureSha256=texture,
                reloadedTextureSha256=post['embeddedImages'][0]['sha256'],
                glbSha256=digest(glb),rawUvTriangleCount=len(t),controlTriangles=len(tri),
                directlyWeighted=int(np.count_nonzero(appearance.sum(0)>0)),
                weightedJoints=[key for k,key in enumerate(ids) if appearance[:,k].sum()>0],
                maxWeightError=float(np.abs(appearance.astype(np.float32).sum(1)-1).max()),
                morphs=post['primitives'][0]['morphs'],candidateOnly=True,defaultEngine=False,
                handFingersValidated=False,faceValidated=False,clothValidated=False,
                animations=[a['name'] for a in doc['animations']],maxCageOffset=float(residual),
                height=float(height),units='original GLB units, not a measured person',
                limitations=['No face shapes, garment separation or finger tracking.',
                 'Coordinates follow input pose, not V2.5 T-pose. Use included motion only.',
                 'GLB has barycentric skin weight transfer, not Blender modifiers.'])
    if regional is not None:
        report["v32ArmPartition"]=regional
    report.update(bind_master(glb,v,cage,tri,weights,ids,master))
    report.update(blendSha256=digest(master),seconds=time.perf_counter()-start)
    inspect['report'](out/'audit.json',report)
    runpy.run_path(str(SIBLING/"check-dual-layer.py"))["check"](report)
    master.replace(out/"animated.blend")
    glb.replace(out/"animated.glb")
    print(json.dumps(report,allow_nan=False))

if __name__=='__main__':
    main()
