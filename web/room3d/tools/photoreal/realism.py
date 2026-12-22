# ===== 家具をリアルにする（render.py から exec で読み込む）=====
import bpy, math, mathutils, random
random.seed(3)
def nodes_of(m): return m.node_tree.nodes, m.node_tree.links
def bsdf(m): return m.node_tree.nodes.get('Principled BSDF')
def lin(c): return list(c[:3])+[1]
def has_tex(m): return bool(m and m.use_nodes and any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes))

def wood_mat(name, base, scale=1.0, rough=0.45):
    m,b=principled(name, lin(base), rough); N,L=nodes_of(m)
    tc=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(2*scale,22*scale,22*scale)
    L.new(tc.outputs['Object'],mp.inputs['Vector'])
    wv=N.new('ShaderNodeTexWave'); wv.wave_type='BANDS'; wv.bands_direction='X'; wv.inputs['Scale'].default_value=3
    wv.inputs['Distortion'].default_value=6; wv.inputs['Detail'].default_value=4; L.new(mp.outputs['Vector'],wv.inputs['Vector'])
    nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=12; L.new(mp.outputs['Vector'],nz.inputs['Vector'])
    mx=N.new('ShaderNodeMath'); mx.operation='MULTIPLY_ADD'; mx.inputs[1].default_value=0.6; L.new(wv.outputs['Fac'],mx.inputs[0]); L.new(nz.outputs['Fac'],mx.inputs[2])
    r=N.new('ShaderNodeValToRGB'); e=r.color_ramp.elements
    e[0].color=[v*0.62 for v in base[:3]]+[1]; e[1].color=[min(1,v*1.25) for v in base[:3]]+[1]
    L.new(mx.outputs[0],r.inputs['Fac']); L.new(r.outputs['Color'],b.inputs['Base Color'])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=0.08; L.new(mx.outputs[0],bp.inputs['Height']); L.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
def fabric_bump(m, scale=900, strength=0.25):
    N,L=nodes_of(m); b=bsdf(m)
    nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=scale; nz.inputs['Detail'].default_value=2
    nz2=N.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value=6; nz2.inputs['Detail'].default_value=3
    ad=N.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=0.4
    L.new(nz2.outputs['Fac'],ad.inputs[0]); L.new(nz.outputs['Fac'],ad.inputs[2])
    bp=N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=strength; L.new(ad.outputs[0],bp.inputs['Height']); L.new(bp.outputs['Normal'],b.inputs['Normal'])
def round_edges(o, w=0.006, seg=3):
    if o.type!='MESH' or len(o.data.vertices)<8: return
    d=o.dimensions
    if min(d)<0.004: return
    mod=o.modifiers.new('bevel','BEVEL'); mod.width=min(w, min(d)*0.3); mod.segments=seg; mod.limit_method='ANGLE'; mod.angle_limit=math.radians(40); mod.harden_normals=False
    o.data.use_auto_smooth=True; o.data.auto_smooth_angle=math.radians(35)
    for p in o.data.polygons: p.use_smooth=True
def world_bbox(objs):
    vs=[o.matrix_world@mathutils.Vector(c) for o in objs for c in o.bound_box]
    return (min(v.x for v in vs),min(v.y for v in vs),min(v.z for v in vs)),(max(v.x for v in vs),max(v.y for v in vs),max(v.z for v in vs))
def soft(name,loc,dims,mat,sub=2,disp=0.0,bev=0.02,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.name=name; o.scale=dims
    bpy.ops.object.transform_apply(scale=True)
    m=o.modifiers.new('bv','BEVEL'); m.width=bev; m.segments=2
    s=o.modifiers.new('ss','SUBSURF'); s.levels=sub; s.render_levels=sub
    if disp:
        t=bpy.data.textures.new(name+'_t','CLOUDS'); t.noise_scale=0.12
        dm=o.modifiers.new('dp','DISPLACE'); dm.texture=t; dm.strength=disp; dm.mid_level=0.5
    for p in o.data.polygons: p.use_smooth=True
    o.data.materials.append(mat); return o

furn={}
for o in bpy.data.objects:
    if o.type=='MESH' and o.name.startswith('furn_'):
        furn.setdefault(o.name.split('_')[1],[]).append(o)
done=set()
for k,objs in furn.items():
    for o in objs:
        if k not in ('monstera','rug','rugwave','rugblk','rugrnd','sticks','guitar','gpc','sbase','sback','scorner','vblind','ceil8','track','rtable','mirror','eggG','eggD','art','art2'): round_edges(o, 0.012 if k in ('sofa2p','ottoman','bedD') else 0.004)
        for s in o.material_slots:
            m=s.material
            if not m or m.name in done or not bsdf(m): continue
            done.add(m.name); b=bsdf(m); c=b.inputs['Base Color'].default_value
            if k in ('sofa2p','ottoman') and c[0]>0.1:
                b.inputs['Roughness'].default_value=0.85; b.inputs['Sheen Weight'].default_value=1.0
                b.inputs['Sheen Roughness'].default_value=0.3; b.inputs['Sheen Tint'].default_value=(0.95,0.9,0.95,1)
                fabric_bump(m, 1500, 0.15)
            elif k in ('sbase','sback','scorner') and c[0]>0.2:
                b.inputs['Base Color'].default_value=srgb((190,175,156)); b.inputs['Roughness'].default_value=0.95
                b.inputs['Sheen Weight'].default_value=0.3; b.inputs['Sheen Roughness'].default_value=0.5; b.inputs['Sheen Tint'].default_value=(1,1,1,1)
                fabric_bump(m, 1300, 0.22)
            elif k in ('eggG','eggD') and c[0]>0.02:
                b.inputs['Roughness'].default_value=0.95; b.inputs['Sheen Weight'].default_value=0.5; fabric_bump(m, 1100, 0.25)
            elif k in ('rugblk','rugrnd'):
                b.inputs['Roughness'].default_value=1.0; b.inputs['Sheen Weight'].default_value=0.6; fabric_bump(m, 450, 0.7)
            elif k in ('art','art2'):
                b.inputs['Roughness'].default_value=0.55 if k=='art' else 0.4
            elif k=='sticks' and b.inputs['Alpha'].default_value<0.9:
                b.inputs['Alpha'].default_value=1.0; b.inputs['Transmission Weight'].default_value=1.0; b.inputs['Roughness'].default_value=0.02
            elif k=='guitar' and has_tex(m):
                b.inputs['Roughness'].default_value=0.12; b.inputs['Coat Weight'].default_value=1.0
            elif k=='fridge2':
                b.inputs['Roughness'].default_value=0.25; b.inputs['Metallic'].default_value=0.7
            elif k in ('imac','monitor','gpc') and b.inputs['Metallic'].default_value>0.4:
                b.inputs['Roughness'].default_value=0.25
            elif k=='rugwave':
                b.inputs['Roughness'].default_value=1.0; b.inputs['Sheen Weight'].default_value=0.7; fabric_bump(m, 500, 0.6)
            elif k=='rtable' and b.inputs['Alpha'].default_value<0.9:
                b.inputs['Roughness'].default_value=0.03; b.inputs['Alpha'].default_value=0.6
            elif k=='rtable' and c[0]>0.5:
                b.inputs['Roughness'].default_value=0.5
            elif k=='rtable':
                b.inputs['Roughness'].default_value=0.35
            elif k in ('ldeskR','ldeskL') and b.inputs['Metallic'].default_value<0.2:
                b.inputs['Roughness'].default_value=0.55; fabric_bump(m, 2500, 0.05)
            elif k=='vblind':
                b.inputs['Roughness'].default_value=0.95; b.inputs['Sheen Weight'].default_value=0.4; fabric_bump(m, 800, 0.3)
            elif k=='counter' and c[0]>0.9:
                b.inputs['Roughness'].default_value=0.15
            elif k=='ceil8' and b.inputs['Metallic'].default_value>0.3:
                b.inputs['Base Color'].default_value=lin((0.80,0.60,0.30)); b.inputs['Roughness'].default_value=0.28; b.inputs['Metallic'].default_value=1.0
                b.inputs['Emission Strength'].default_value=0.0
            elif k=='rug':
                b.inputs['Base Color'].default_value=lin((0.72,0.66,0.57)); b.inputs['Roughness'].default_value=1.0
                b.inputs['Sheen Weight'].default_value=1.0; fabric_bump(m, 400, 0.9)
            elif k=='gchair' and b.inputs['Alpha'].default_value<0.9:
                # メッシュ素材：細かい網目を透かす
                N,L=nodes_of(m); br=N.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value=180; br.inputs['Mortar Size'].default_value=0.25
                br.inputs['Brick Width'].default_value=0.5; br.inputs['Row Height'].default_value=0.25
                inv=N.new('ShaderNodeMath'); inv.operation='SUBTRACT'; inv.inputs[0].default_value=1.0
                L.new(br.outputs['Fac'],inv.inputs[1]); L.new(inv.outputs[0],b.inputs['Alpha'])
                b.inputs['Base Color'].default_value=lin((0.22,0.23,0.24))
            elif k=='bedD' and has_tex(m):
                b.inputs['Roughness'].default_value=0.85; fabric_bump(m, 300, 0.1)
            elif k in ('low','stool','side') or (k=='bedD' and c[0]<0.6) or (k=='tvslat' and 0.15<c[0]<0.4):
                nm=wood_mat('wood_'+m.name, (c[0],c[1],c[2]), 1.0, 0.5); s.material=nm
            elif k=='tvslat' and c[0]<0.03:
                b.inputs['Roughness'].default_value=0.08 if b.inputs['Metallic'].default_value>0.1 else 0.25
            elif k in ('fridge','washer'):
                b.inputs['Roughness'].default_value=0.22; b.inputs['Metallic'].default_value=0.25 if k=='fridge' else 0.0
            elif k=='marble' and any(n.type=='TEX_IMAGE' for n in m.node_tree.nodes):
                b.inputs['Roughness'].default_value=0.12
            elif k=='lamp' and b.inputs['Metallic'].default_value>0.3:
                b.inputs['Roughness'].default_value=0.3; b.inputs['Metallic'].default_value=0.9
            elif k=='monstera' and c[1]>0.15:
                b.inputs['Roughness'].default_value=0.4

# ---- ベッドを作り直す：マットレス＋掛け布団＋枕＋足元のスロー ----
bed=furn.get('bedD',[])
if bed:
    white=[o for o in bed if bsdf(o.active_material) and not has_tex(o.active_material) and bsdf(o.active_material).inputs['Base Color'].default_value[0]>0.8]
    woods=[o for o in bed if o not in white]
    (x0,y0,z0),(x1,y1,z1)=world_bbox(white); top=z1
    for o in white: o.hide_render=True
    hx=max(woods,key=lambda o:world_bbox([o])[1][2]); hb=world_bbox([hx]); head_x=(hb[0][0]+hb[1][0])/2
    along_x=(x1-x0)>(y1-y0); assert along_x
    headsign=1 if head_x>(x0+x1)/2 else -1
    L=x1-x0; W=y1-y0; cy=(y0+y1)/2
    linen,_=principled('linen',lin((0.86,0.85,0.82)),0.9); fabric_bump(linen,700,0.35)
    sheet,_=principled('sheet',lin((0.93,0.93,0.92)),0.85); fabric_bump(sheet,900,0.2)
    throw,_=principled('throw',lin((0.42,0.38,0.33)),0.95,**{'Sheen Weight':0.8}); fabric_bump(throw,300,0.5)
    soft('mattress',((x0+x1)/2,cy,top-0.11),(L-0.01,W-0.01,0.22),sheet,2,0,0.03)
    dl=L*0.78; dc=(x0+x1)/2-headsign*(L-dl)/2
    soft('duvet',(dc,cy,top+0.03),(dl,W+0.08,0.09),linen,3,0.03,0.04)
    soft('fold',(dc+headsign*(dl/2-0.12),cy,top+0.085),(0.26,W+0.06,0.05),linen,3,0.015,0.02)
    for sy in (-1,1):
        soft('pillow',((x1 if headsign>0 else x0)-headsign*0.26,cy+sy*W/4,top+0.07),(0.4,W/2-0.08,0.13),sheet,3,0.02,0.05,(0,math.radians(-headsign*12),0))
    soft('throw',((x0 if headsign>0 else x1)+headsign*0.28,cy,top+0.095),(0.42,W+0.1,0.035),throw,3,0.01,0.015)

# ---- 縦型ブラインド：昼間なので羽根を開いた状態にする ----
for o in furn.get('vblind',[]):
    d=o.dimensions
    if d.z>1.0 and max(d.x,d.y)<0.12: o.rotation_mode='XYZ'; o.rotation_euler.z+=math.radians(55)
# ---- シーリングライト：棒の下面の光を少し強め、部屋を照らす光も置く ----
CEIL_FURN=list(furn.get('ceil8',[]))+list(furn.get('track',[]))
if furn.get('ceil8'):
    (a0,b0,c0),(a1,b1,c1)=world_bbox(furn['ceil8'])
    l=bpy.data.lights.new('ceil8','AREA'); l.shape='DISK'; l.size=0.8; l.energy=60; l.color=(1,0.9,0.78)
    o=bpy.data.objects.new('ceil8L',l); sc.collection.objects.link(o); o.location=((a0+a1)/2,(b0+b1)/2,c0-0.02)
    CEIL_FURN.append(o)

# ---- スタンドミラー：鏡面は完全な鏡に、壁の光の板は隠して、裏のLEDの光で壁を照らす ----
for o in furn.get('mirror',[]):
    j=int(o.name.split('_')[-1].split('.')[0])
    if j==2:
        mm,b=principled('mirror_glass',[0.9,0.9,0.9,1],0.0,**{'Metallic':1.0}); o.data.materials.clear(); o.data.materials.append(mm)
    elif j==3:
        (a0,b0,c0),(a1,b1,c1)=world_bbox([o]); o.hide_render=True
        cx,cy=(a0+a1)/2,(b0+b1)/2
        for zz,sz in ((0.75,0.6),(1.45,0.5)):
            l=bpy.data.lights.new('led','AREA'); l.shape='RECTANGLE'; l.size=0.6; l.size_y=sz*1.4; l.energy=25; l.color=(1,0.92,0.8)
            lo=bpy.data.objects.new('led',l); sc.collection.objects.link(lo); lo.location=(cx,cy+0.06,zz)
            lo.rotation_euler=(math.radians(-90),0,0)   # 壁（南）に向ける
