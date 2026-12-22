import bpy, sys, math, mathutils
argv=sys.argv[sys.argv.index('--')+1:]
VIEWS=argv[0].split(','); RES=int(argv[1]); SAMPLES=int(argv[2]); OUT=argv[3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='house.glb')
sc=bpy.context.scene
M=lambda x,y:((x-5600)/1000,(y-2250)/1000)
def srgb(c): return [(v/255)**2.2 for v in c]+[1]

def principled(name,color,rough=0.6,**kw):
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=color; b.inputs['Roughness'].default_value=rough
    for k,v in kw.items(): b.inputs[k].default_value=v
    return m,b
# --- 木の床（白っぽいオーク、東西方向に貼る）---
def wood():
    m,b=principled('wood',srgb((230,218,204)),0.45)
    nt=m.node_tree; N=nt.nodes; L=nt.links
    tc=N.new('ShaderNodeNewGeometry'); mp=N.new('ShaderNodeMapping'); L.new(tc.outputs['Position'],mp.inputs['Vector'])
    br=N.new('ShaderNodeTexBrick'); br.offset=0.37; br.offset_frequency=1; br.squash=1
    br.inputs['Scale'].default_value=1; br.inputs['Brick Width'].default_value=0.9; br.inputs['Row Height'].default_value=0.15
    br.inputs['Mortar Size'].default_value=0.0012; br.inputs['Bias'].default_value=0
    br.inputs['Color1'].default_value=srgb((236,226,213)); br.inputs['Color2'].default_value=srgb((222,209,194)); br.inputs['Mortar'].default_value=srgb((150,135,120))
    tc2=N.new('ShaderNodeTexCoord')
    L.new(tc.outputs['Position'],br.inputs['Vector'])
    # 木目：X方向に伸ばしたノイズ
    mp.inputs['Scale'].default_value=(1.5,40,40)
    nz=N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=4; nz.inputs['Detail'].default_value=8
    L.new(mp.outputs['Vector'],nz.inputs['Vector'])
    mix=N.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs['Factor'].default_value=0.22
    L.new(br.outputs['Color'],mix.inputs[6]); 
    ramp=N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color=(0.75,0.72,0.70,1); ramp.color_ramp.elements[1].color=(1,1,1,1)
    L.new(nz.outputs['Fac'],ramp.inputs['Fac']); L.new(ramp.outputs['Color'],mix.inputs[7])
    L.new(mix.outputs[2],b.inputs['Base Color'])
    # 継ぎ目だけ少しへこませる
    bump=N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value=0.25; L.new(br.outputs['Fac'],bump.inputs['Height']); L.new(bump.outputs['Normal'],b.inputs['Normal'])
    return m
def tile(c=(205,207,208),s=0.3):
    m,b=principled('tile',srgb(c),0.25); nt=m.node_tree; N=nt.nodes; L=nt.links
    tc=N.new('ShaderNodeTexCoord'); br=N.new('ShaderNodeTexBrick'); br.offset=0; br.inputs['Scale'].default_value=1
    br.inputs['Brick Width'].default_value=s; br.inputs['Row Height'].default_value=s; br.inputs['Mortar Size'].default_value=0.003
    br.inputs['Color1'].default_value=srgb(c); br.inputs['Color2'].default_value=srgb(tuple(v-6 for v in c)); br.inputs['Mortar'].default_value=srgb((150,150,150))
    L.new(tc.outputs['Object'],br.inputs['Vector']); L.new(br.outputs['Color'],b.inputs['Base Color'])
    return m
WOOD=wood(); TILE=tile(); STONE=tile((120,116,110),0.4); CONC,_=principled('conc',srgb((175,172,166)),0.9)
PLASTER,_=principled('plaster',srgb((240,238,233)),0.85)
CEIL,_=principled('ceil',srgb((246,245,242)),0.9)
GLASS=bpy.data.materials.new('glass'); GLASS.use_nodes=True; nt=GLASS.node_tree; N=nt.nodes; L=nt.links
N.remove(N['Principled BSDF']); o=N['Material Output']
tr=N.new('ShaderNodeBsdfTransparent'); gl=N.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value=0.02
fr=N.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value=1.5; mx=N.new('ShaderNodeMixShader')
L.new(fr.outputs[0],mx.inputs[0]); L.new(tr.outputs[0],mx.inputs[1]); L.new(gl.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],o.inputs['Surface'])
floor_mat={0:WOOD,1:WOOD,2:WOOD,3:WOOD,4:TILE,5:WOOD,6:WOOD,7:STONE,8:TILE,9:TILE,10:CONC}
ceilings=[]
for ob in bpy.data.objects:
    if ob.type!='MESH': continue
    n=ob.name
    if n.startswith('floor_'):
        i=int(n.split('_')[1]); ob.data.materials.clear(); ob.data.materials.append(floor_mat.get(i,WOOD))
    elif n.startswith('glass_'):
        ob.data.materials.clear(); ob.data.materials.append(GLASS)
    elif n.startswith('wall_'):
        mat=ob.active_material
        if mat and mat.use_nodes:
            b=mat.node_tree.nodes.get('Principled BSDF'); col=b.inputs['Base Color'].default_value
            dims=ob.dimensions
            zs=[(ob.matrix_world@mathutils.Vector(c)).z for c in ob.bound_box]
            if max(zs)-min(zs)<1e-3 and len(ob.data.vertices)==4:   # 天井（水平な板）。壁に貼った薄い板（クロス）は高さがあるので除く
                ob.data.materials.clear(); ob.data.materials.append(CEIL); ceilings.append(ob); continue
            has_tex=any(nd.type=='TEX_IMAGE' for nd in mat.node_tree.nodes)
            if has_tex:                                   # 木目の扉・タイル調クロスなど：絵はそのまま、少しつやを抑える
                b.inputs['Roughness'].default_value=max(b.inputs['Roughness'].default_value,0.45)
            elif b.inputs['Metallic'].default_value>0.3:  # ステンレス・クローム
                b.inputs['Roughness'].default_value=min(b.inputs['Roughness'].default_value,0.3)
            elif b.inputs['Roughness'].default_value<0.3: # 人造大理石の天板・黒いガラス：つやを残す
                pass
            elif col[0]>0.88 and col[1]>0.88 and col[2]>0.85 and abs(col[0]-0.92)<0.06:
                ob.data.materials.clear(); ob.data.materials.append(PLASTER)
            else:
                b.inputs['Roughness'].default_value=min(b.inputs['Roughness'].default_value,0.5)
    elif n.startswith('furn_'):
        for s in ob.material_slots:
            m=s.material
            if m and m.use_nodes and 'Principled BSDF' in m.node_tree.nodes:
                b=m.node_tree.nodes['Principled BSDF']
                if 'sofa2p' in n or 'ottoman' in n:   # ベルベット
                    b.inputs['Sheen Weight'].default_value=1.0; b.inputs['Sheen Roughness'].default_value=0.35
                    b.inputs['Sheen Tint'].default_value=(0.9,0.85,0.9,1); b.inputs['Roughness'].default_value=0.9
                if 'rug' in n: b.inputs['Roughness'].default_value=1.0; b.inputs['Sheen Weight'].default_value=0.6

for ob in [o for o in bpy.data.objects if o.type=='LIGHT']: bpy.data.objects.remove(ob)
exec(open('realism.py').read())
# --- 窓のサッシ（アルミ枠）とバルコニーの手すり壁 ---
ALU,_=principled('alu',srgb((185,182,176)),0.35,**{'Metallic':0.6})
def box(x0,y0,x1,y1,z0,z1,mat):
    a=M(x0,y0); b=M(x1,y1)
    bpy.ops.mesh.primitive_cube_add(size=1,location=((a[0]+b[0])/2,(a[1]+b[1])/2,(z0+z1)/2))
    o=bpy.context.object; o.scale=(abs(b[0]-a[0]),abs(b[1]-a[1]),z1-z0); o.data.materials.append(mat); return o
def sashX(x,y0,y1,z0,z1):   # 西向きの窓（壁が南北方向）
    t=45; box(x-50,y0,x+20,y0+t,z0,z1,ALU); box(x-50,y1-t,x+20,y1,z0,z1,ALU)
    box(x-50,y0,x+20,y1,z0,z0+0.05,ALU); box(x-50,y0,x+20,y1,z1-0.05,z1,ALU)
    ym=(y0+y1)/2; box(x-60,ym-30,x-20,ym+30,z0,z1,ALU)
def sashY(y,x0,x1,z0,z1):
    t=45; box(x0,y-20,x0+t,y+50,z0,z1,ALU); box(x1-t,y-20,x1,y+50,z0,z1,ALU)
    box(x0,y-20,x1,y+50,z0,z0+0.045,ALU); box(x0,y-20,x1,y+50,z1-0.045,z1,ALU)
    xm=(x0+x1)/2; box(xm-25,y+10,xm+25,y+40,z0,z1,ALU)
sashX(-75,385,2325,0,2.0); sashX(-75,2950,3480,0.9,1.93)
sashY(4545,2025,2825,0.9,2.0); sashY(4570,7910,8710,0.9,2.0)
box(-2290,-250,-2140,4620,0,1.1,CONC)          # 手すり壁
box(-2290,-250,-150,-100,0,2.6,CONC); box(-2290,4470,-150,4620,0,2.6,CONC)  # 隣との仕切り
box(-2290,-250,-150,4620,2.6,2.75,CONC)        # 上の階のバルコニー床（ひさし）
# --- 光：西の窓から入る午後の日差し＋空 ---
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']
sky=w.node_tree.nodes.new('ShaderNodeTexSky'); sky.sky_type='NISHITA'; sky.sun_disc=False
sky.sun_elevation=math.radians(28); sky.sun_rotation=math.radians(-90); sky.air_density=1.2
w.node_tree.links.new(sky.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=0.35
sd=bpy.data.lights.new('sun','SUN'); sd.energy=3.2; sd.angle=math.radians(1.5); sd.color=(1,0.93,0.82)
so=bpy.data.objects.new('sun',sd); sc.collection.objects.link(so)
d=mathutils.Vector((math.cos(math.radians(28))*math.cos(math.radians(12)),math.cos(math.radians(28))*math.sin(math.radians(12)),-math.sin(math.radians(28))))
so.rotation_euler=d.to_track_quat('-Z','Y').to_euler()
# 窓にライトポータル（ノイズを減らす）
def portal(xm,y0,y1,z0,z1,axis='x',ym=None):
    l=bpy.data.lights.new('portal','AREA'); l.shape='RECTANGLE'; l.cycles.is_portal=True
    o=bpy.data.objects.new('portal',l); sc.collection.objects.link(o)
    if axis=='x':
        a=M(xm,(y0+y1)/2); o.location=(a[0],a[1],(z0+z1)/2); l.size=(y1-y0)/1000; l.size_y=z1-z0
        o.rotation_euler=(0,math.radians(90),math.radians(90))  # 東向き
    else:
        a=M((y0+y1)/2,ym); o.location=(a[0],a[1],(z0+z1)/2); l.size=(y1-y0)/1000; l.size_y=z1-z0
        o.rotation_euler=(math.radians(90),0,0)
portal(-200,385,2325,0,2.0); portal(0,2025,2825,0.9,2.0,'y',4545); portal(0,7910,8710,0.9,2.0,'y',4570); portal(-200,2950,3480,0.9,1.93)
# 天井のダウンライト（弱め・暖色）
for (x,y) in [(1200,1400),(2800,1400),(4700,900),(4700,2100),(1900,3700),(7700,3700),(9000,2300),(7500,2300)]:
    l=bpy.data.lights.new('dl','AREA'); l.shape='DISK'; l.size=0.12; l.energy=14; l.color=(1,0.86,0.7)
    o=bpy.data.objects.new('dl',l); sc.collection.objects.link(o); a=M(x,y); o.location=(a[0],a[1],2.43)
# --- 設定 ---
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=SAMPLES; sc.cycles.use_denoising=False
try: pass
except Exception as e: print('no OIDN',e)
sc.cycles.max_bounces=8; sc.cycles.diffuse_bounces=5; sc.cycles.glossy_bounces=3; sc.cycles.transparent_max_bounces=8
sc.cycles.light_sampling_threshold=0.01; sc.cycles.adaptive_threshold=0.015; sc.cycles.sample_clamp_indirect=6
sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=0.6
sc.render.resolution_x=RES; sc.render.resolution_y=int(RES*2/3); sc.render.image_settings.file_format='JPEG'; sc.render.image_settings.quality=92
cd=bpy.data.cameras.new('cam'); cam=bpy.data.objects.new('cam',cd); sc.collection.objects.link(cam); sc.camera=cam
VIEW={
 'ldk_tv':((2000,2680,1.3),(1500,0,1.05),15),
 'ldk_window':((3850,1450,1.35),(0,1250,1.0),16),
 'ldk_kitchen':((700,1300,1.4),(5400,1350,0.95),17),
 'you':((3000,3000,1.55),(1500,4470,0.75),15),
 'nando':((6450,2550,1.5),(9000,4300,0.45),15),
 'over':((5600,-3600,13.5),(5600,2200,0),30),
}
bpy.ops.mesh.primitive_plane_add(size=60,location=(0,0,-0.04)); ground=bpy.context.object; ground.data.materials.append(principled('ground',srgb((232,230,226)),1.0)[0])
for v in VIEWS:
    ground.hide_render=(v!='over')
    p,t,lens=VIEW[v]; a=M(p[0],p[1]); b2=M(t[0],t[1])
    cam.location=(a[0],a[1],p[2]); dv=mathutils.Vector((b2[0]-a[0],b2[1]-a[1],t[2]-p[2]))
    cam.rotation_euler=dv.to_track_quat('-Z','Y').to_euler(); cd.lens=lens; cd.clip_start=0.05; cd.clip_end=100
    for c in ceilings+CEIL_FURN: c.hide_render=(v=='over')
    sc.view_settings.exposure=0.0 if v!='over' else -1.1
    sc.render.filepath=f'{OUT}_{v}.jpg'; bpy.ops.render.render(write_still=True)
    print('done',v)
