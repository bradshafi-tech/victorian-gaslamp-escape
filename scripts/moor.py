"""Run with Blender 5 in background from repo root. Exports individual GLBs and a studio proof."""
import bpy, pathlib, math, random
from mathutils import Vector
b=bpy.ops
b.wm.read_factory_settings(use_empty=True)
root=pathlib.Path.cwd()
out=root/'client/public/models/world'
out.mkdir(exist_ok=True,parents=True)
rng=random.Random(1874)
scene=bpy.context.scene
parts=[]
def paint(name,color):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(*color,1)
    return m
bark=paint('Blackthorn',(.082,.034,.023))
twig=paint('Russet',(.18,.073,.034))
leaf=[paint('Yew',(.017,.074,.062)),paint('Sage',(.064,.17,.107)),paint('Gorse',(.22,.275,.083))]
stone=[paint('Slate',(.115,.127,.155)),paint('Granite',(.23,.24,.27)),paint('Moss',(.104,.153,.071))]
def add(m):
    o=bpy.context.object
    o.data.materials.append(m)
    parts.append(o)
    return o
def stem(a,c,r,s,m,n=7):
    v=Vector(c)-Vector(a)
    b.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=s,depth=v.length,location=Vector(a)+v/2)
    add(m).rotation_euler=v.to_track_quat('Z','Y').to_euler()
def lump(pos,size,m,detail=1):
    b.mesh.primitive_ico_sphere_add(subdivisions=detail,location=pos)
    o=add(m)
    for v in o.data.vertices:
        v.co*=rng.uniform(.82,1.12)
    o.scale=size
    o.rotation_euler.z=rng.random()*6
    return o
def export(name,offset):
    b.object.select_all(action='DESELECT')
    for o in parts: o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    b.object.join()
    o=bpy.context.object
    o.name=name
    b.object.transform_apply(location=False,rotation=True,scale=True)
    b.object.origin_set(type='ORIGIN_CURSOR')
    b.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',use_selection=True,export_yup=True)
    o.location=offset
    parts.clear()
def radial(angle,r,z):
    return (r*math.cos(angle),r*math.sin(angle),z)

trunk=[(0,0,0),(-.13,.03,.63),(.09,.06,1.54),(-.12,0,2.34),(.13,0,3.16),(.09,0,3.84)]
for i,(a,c) in enumerate(zip(trunk,trunk[1:])):
    stem(a,c,.27-.041*i,.226-.041*i,bark,9)
for i in range(7):
    stem((0,0,.36),radial(i*.9,.54,.04),.156,.038,bark)
for i in range(10):
    angle=i*2.4
    h=1.94+i*.17
    r=1.14-i*.062
    joint=radial(angle,r*.64,h-.27)
    tip=radial(angle,r,h+.31)
    stem(trunk[2 if i<5 else 3],joint,.098,.06,bark)
    stem(joint,tip,.068,.021,twig)
    stem(joint,radial(angle+.55,r*.9,h+.23),.048,.008,twig)
    lump(tip,(.66,.61,.5),leaf[i%2],2)
    lump(radial(angle+.32,r,h+.56),(.47,.41,.32),leaf[1 if i<6 else 2])
lump((.06,0,3.88),(.7,.6,.5),leaf[1],2)
export('tree',(-1,0,0))
for i in range(6):
    x,y,z=radial(i*2.4,.16+i*.055,.16)
    r=.52-.057*i
    o=lump((x,y,z),(r,r*.88,r*1.08),stone[i%2],2)
    for v in o.data.vertices:
        v.co.z=max(-z/o.scale.z,min(.85,v.co.z))
    lump((x,y,z+r*.79),(r*.52,r*.47,r*.11),stone[2])
export('rock',(.45,-.8,0))
for i in range(13):
    x,y,z=radial(i*2.4,.46*(i/13),.66-i*.026)
    lump((x,y,z),(.345,.29,.29),leaf[i%2])
    if i%2==0:
        lump((x,y,z+.15),(.24,.24,.19),leaf[2])
    stem((0,0,0),(x,y,z),.044,.016,bark,5)
export('bush',(1.48,.44,0))
for i in range(26):
    a=i*2.4
    r=rng.uniform(.04,.35)
    stem(radial(a,r*.6,.01),radial(a,r+.12,rng.uniform(.24,.56)),.04,.002,leaf[i%3],4)
export('grass',(1.56,-.71,0))
b.mesh.primitive_plane_add(size=200)
add(paint('Ground',(.046,.04,.05)))
def aim(o):
    o.rotation_euler=(Vector((0,0,1.91))-o.location).to_track_quat('-Z','Y').to_euler()
for pos,col,power in [((-3,-4,6),(1,.78,.48),560),((1,2,5),(.46,.72,1),740),((2,-2,2),(1,.68,.46),95)]:
    b.object.light_add(type='AREA',location=pos)
    o=bpy.context.object
    o.data.energy,o.data.color,o.data.size=power,col,4
    aim(o)
b.object.camera_add(location=(3,-10,4.6))
scene.camera=bpy.context.object
aim(scene.camera)
scene.camera.data.lens=49
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.render.resolution_x,scene.render.resolution_y=840,640
scene.render.filepath=str(root/'moor.png')
b.render.render(write_still=True)
