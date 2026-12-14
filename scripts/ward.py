"""blender -b --factory-startup -P scripts/ward.py from repository root."""
import bpy, math, pathlib
from mathutils import Vector
out = pathlib.Path.cwd() / 'client/public/models/world'
out.mkdir(parents=True, exist_ok=True)
b = bpy.ops
b.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def finish(name, rgb, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*rgb, 1)
    bs.inputs['Metallic'].default_value = metal
    bs.inputs['Roughness'].default_value = .34 if metal else .64
    return m

oak = finish('Oxidised oak', (.19,.054,.018))
light = finish('Quarter sawn', (.31,.105,.032))
iron = finish('Blued steel', (.037,.045,.06),.52)
gold = finish('Old brass', (.76,.39,.085),.63)
lining = finish('Oxblood velvet', (.15,.006,.016))
paper = finish('Letter', (.78,.55,.28))
parts = []
def block(pos, size, material, angle=0):
    b.mesh.primitive_cube_add(size=1, location=pos)
    o = bpy.context.object
    o.dimensions = size
    b.object.transform_apply(location=False, rotation=False, scale=True)
    o.rotation_euler.x = angle
    o.data.materials.append(material)
    parts.append(o)
    return o

def join(name, pivot):
    b.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    b.object.join()
    obj = bpy.context.object
    obj.name = name
    b.object.transform_apply(location=False, rotation=True, scale=True)
    scene.cursor.location = pivot
    b.object.origin_set(type='ORIGIN_CURSOR')
    parts.clear()
    return obj

block((0,0,.065),(.96,.6,.09),iron)
block((0,0,.12),(.91,.54,.025),lining)
for side in (-1,1):
    for i in range(4):
        block((0,side*.274,.145+i*.084),(.94,.05,.081),[oak,light][i%2])
    block((side*.445,0,.265),(.05,.51,.34),oak)
    for x in (-.34,.34):
        block((x,side*.305,.25),(.072,.025,.4),iron)
        for z in (.11,.39):
            block((x,side*.322,z),(.027,.013,.027),gold).rotation_euler.y = .785
    block((0,side*.3,.44),(.96,.024,.024),gold)
    block((side*.47,0,.29),(.025,.22,.09),iron)
    block((side*.49,0,.26),(.024,.16,.03),gold)
block((0,-.318,.37),(.132,.026,.146),gold)
block((0,-.334,.365),(.03,.01,.059),iron)
block((0,0,.154),(.42,.24,.02),paper).rotation_euler.z=.22
block((0,0,.17),(.065,.065,.018),lining)
base = join('Ward', (0,0,0))
for i in range(-3,4):
    a = i*.235
    y,z = .41*math.sin(a), .19+.41*math.cos(a)
    block((0,y,z),(.96,.099,.047),oak if i%2 else light,-a)
    for x in (-.34,.34):
        block((x,y+.03*math.sin(a),z+.03*math.cos(a)),(.074,.099,.021),iron,-a)
for side in (-1,1):
    for i in range(3):
        block((side*.446,0,.47+i*.037),(.04,.51-i*.105,.039),oak)
block((0,-.295,.483),(.11,.04,.055),gold)
lid = join('WardLid',(0,.3,.45))
b.export_scene.gltf(filepath=str(out/'ward.glb'), export_format='GLB', export_yup=True)
# Studio preview, kept out of the game mesh.
lid.rotation_euler.x = -1.18
block((0,0,-.05),(20,20,.1),finish('Backdrop',(.022,.022,.034)))
def aim(o):
    o.rotation_euler=(Vector((0,0,.45))-o.location).to_track_quat('-Z','Y').to_euler()
for pos,col,power in [((-2,-2,3),(1,.68,.38),190),((2,1,2),(.5,.69,1),145),((1,-2,1),(1,.84,.64),55)]:
    b.object.light_add(type='AREA',location=pos)
    o=bpy.context.object
    o.data.energy, o.data.color, o.data.size = power,col,2
    aim(o)
b.object.camera_add(location=(1.35,-2.3,1.6))
scene.camera=bpy.context.object
aim(scene.camera)
scene.camera.data.lens=57
scene.render.engine='CYCLES'
scene.cycles.samples=5
scene.render.resolution_x,scene.render.resolution_y=640,480
scene.render.filepath=str(pathlib.Path.cwd()/'ward.png')
b.render.render(write_still=True)
