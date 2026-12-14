"""Run in Blender 5 after moor.py. One indexed mesh and one vertex-colour material."""
import bpy, pathlib, random, math
from mathutils import Vector
from math import cos, sin, pi
bpy.ops.wm.read_factory_settings(use_empty=True)
root=pathlib.Path.cwd()
random.seed(1843)
rand=random.uniform
V,F,C=[],[],[]
def point(p,col,f=1):
    C.append(tuple(v*f for v in col)+(1,))
    V.append(p)
    return len(V)-1
bark=(.185,.089,.039)
def limb(path,radii,n=8):
    rings=[]
    for j,p in enumerate(path):
        axis=(path[min(j+1,len(path)-1)]-path[max(j-1,0)]).normalized()
        u=axis.cross(Vector((0,1,0))).normalized()
        v=axis.cross(u)
        ring=[]
        for k in range(n):
            a=k*2*pi/n
            scale=rand(.89,1.09)*(.82 if k%3==0 else 1)
            ring.append(point(p+(u*cos(a)+v*sin(a))*scale*radii[j],bark,rand(.7,1.17)*(.43 if k%3==0 else 1)))
        if rings:
            for i in range(n):
                F.append((rings[-1][i-1],rings[-1][i],ring[i],ring[i-1]))
        rings.append(ring)
    F.append(tuple(rings[-1]))
def spray(p,r,tone):
    # A dense shaded heart, fringed with distinct folded leaves.
    rings=[]
    for lat in [-1.51,-.6,.26,.94,1.54]:
        ring=[]
        for i in range(8):
            a=i*pi/4
            q=Vector((cos(lat)*cos(a),cos(lat)*sin(a),.8*sin(lat)))
            ring.append(point(p+q*rand(.58,.87)*r,tone,rand(.34,.77)*(1+.3*q.z)))
        if rings:
            for i in range(8): F.append((rings[-1][i-1],rings[-1][i],ring[i],ring[i-1]))
        rings.append(ring)
    for i in range(52):
        a=rand(0,2*pi); z=rand(-.89,.96); t=math.sqrt(1-z*z)
        q=Vector((t*cos(a),t*sin(a),z*.81))
        origin=p+q*rand(.57,.98)*r
        along=Vector((cos(a),sin(a),rand(-.9,.48)))*rand(.10,.21)
        side=Vector((-sin(a),cos(a),rand(-.45,.45)))*rand(.042,.085)
        mid=origin+along*.48
        value=rand(.55,1.42)*(1+.32*z)
        base=point(origin,tone,value*.56)
        left=point(mid-side,tone,value)
        tip=point(origin+along,tone,value*1.34)
        right=point(mid+side,tone,value)
        ridge=point(mid+Vector((0,0,.03)),tone,value*1.13)
        F.extend([(base,left,ridge),(ridge,left,tip),(base,ridge,right),(right,ridge,tip)])
trunk=[Vector(p) for p in [(0,0,0),(-.04,.01,.24),(.01,-.02,.64),(.09,0,1.05),(.02,.02,1.45),(-.08,.01,1.9),(-.13,0,2.26),(.02,0,2.86),(.16,.02,3.41),(.06,.04,3.99)]]
limb(trunk,[.36,.25,.215,.18,.166,.154,.125,.092,.062,.015],24)
for i in range(8):
    u=Vector((cos(i*.785),sin(i*.785),0))
    limb([trunk[2],trunk[1]+u*.18,u*.34+Vector((0,0,.08)),u*.48+Vector((0,0,.025))],[.082,.102,.079,.009],6)
palette=[(.048,.16,.076),(.089,.205,.086),(.138,.235,.083),(.21,.284,.075)]
for i in range(13):
    a=i*2.4
    origin=trunk[4+i//3]
    u=Vector((cos(a),sin(a),0)); v=Vector((-sin(a),cos(a),0))
    reach=1.26-.047*i
    end=u*reach+Vector((0,0,2.37+i*.122))
    joint=origin.lerp(end,.54)+v*rand(-.23,.23)-Vector((0,0,.115))
    limb([origin,joint,joint.lerp(end,.6)+v*.09,end],[.098,.062,.032,.012])
    for k in [-1,0,1]:
        p=end+v*(k*.35)+Vector((0,0,rand(-.05,.35)))
        limb([joint,joint.lerp(p,.59)+v*.06,p],[.036,.025,.006],5)
        spray(p,rand(.37,.56),palette[min(3,i//5+random.randrange(2))])
spray(trunk[-1],.57,palette[2])
mesh=bpy.data.meshes.new("Estate oak")
mesh.from_pydata(V,[],F);mesh.update()
attr=mesh.color_attributes.new(name="Colour",type="FLOAT_COLOR",domain="POINT")
for i,c in enumerate(C): attr.data[i].color=c
for f in mesh.polygons:f.use_smooth=True
obj=bpy.data.objects.new("Estate oak",mesh)
scene=bpy.context.scene
scene.collection.objects.link(obj)
mat=bpy.data.materials.new("Bark and leaves");mat.use_nodes=True
nodes=mat.node_tree.nodes
col=nodes.new("ShaderNodeVertexColor");col.layer_name="Colour"
bs=nodes.get("Principled BSDF")
bs.inputs["Roughness"].default_value=.83
mat.node_tree.links.new(col.outputs["Color"],bs.inputs["Base Color"])
mesh.materials.append(mat)
bpy.ops.export_scene.gltf(filepath=str(root/"client/public/models/world/tree.glb"),export_format="GLB",export_yup=True)
def aim(o):
    o.rotation_euler=(Vector((0,0,2.17))-o.location).to_track_quat('-Z','Y').to_euler()
for pos,power,color in [((-3,-4,6),870,(1,.78,.53)),((2,2,5),1000,(.53,.78,1)),((2,-3,1),180,(1,.62,.37))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    o=bpy.context.object;o.data.energy=power;o.data.size=4;o.data.color=color;aim(o)
bpy.ops.object.camera_add(location=(2,-8,3))
scene.camera=bpy.context.object;aim(scene.camera)
scene.render.engine='CYCLES';scene.cycles.samples=4
scene.render.resolution_x=540;scene.render.resolution_y=530
scene.render.filepath=str(root/'oak.png')
bpy.ops.render.render(write_still=True)
