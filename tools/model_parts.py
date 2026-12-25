"""Blender mesh primitives and a rigid part hierarchy."""
from pathlib import Path
from math import sin, cos, tau
import bpy
from mathutils import Vector

out = Path(__file__).resolve().parents[1] / 'assets/models'
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def mat(name, rgb, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    c = tuple((v/255)**2.2 for v in bytes.fromhex(rgb))+(1,)
    m.diffuse_color = c
    shader = m.node_tree.nodes.get('Principled BSDF')
    for key, value in [('Base Color', c), ('Metallic', metal), ('Roughness', .38),
                       ('Emission Color', c), ('Emission Strength', glow)]:
        shader.inputs[key].default_value = value
    return m

navy = mat('Midnight wool','24385c')
blue = mat('Satin lapels','405b85')
wine = mat('Claret','792940')
ink = mat('Oxford','121421')
hair = mat('Raven','141c2d')
shine = mat('Pomade','243148')
skin = mat('Honey','e69a68')
rose = mat('Sienna','ab5342')
white = mat('Linen','fff2dd')
steel = mat('Gunmetal','333447',.68)
gold = mat('Champagne','ffd386',.58)
brass = mat('Antique brass','bc7940',.65)
shell = mat('Desert enamel','e2ae68',.32)
pink = mat('Signal','ff168f',.2,3)
hot = mat('Arc','ff9be7',.1,4)

def pivot(name, loc=(0,0,0), parent=None):
    o = bpy.data.objects.new(name,None)
    scene.collection.objects.link(o)
    o.empty_display_size=.055
    o.location=loc
    if parent:
        o.parent=parent
        o.matrix_parent_inverse=parent.matrix_world.inverted()
    bpy.context.view_layer.update()
    return o

def finish(o,name,m,bevel=0,smooth=False):
    o.name=name
    o.data.materials.append(m)
    if smooth:
        for f in o.data.polygons: f.use_smooth=True
    if bevel:
        b=o.modifiers.new('Chamfer','BEVEL')
        b.width=bevel
        b.segments=2
        o.modifiers.new('Normals','WEIGHTED_NORMAL')
    o.parent=p
    o.matrix_parent_inverse=p.matrix_world.inverted()
    return o

def ball(n,l,s,m,tilt=0):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,location=l)
    o=bpy.context.object
    o.scale=s
    o.rotation_euler.y=tilt
    return finish(o,n,m,smooth=True)

def box(n,l,s,m,b=.02,tilt=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=l)
    o=bpy.context.object
    for v in o.data.vertices:
        v.co=Vector([x*y for x,y in zip(v.co,s)])
    o.rotation_euler.y=tilt
    return finish(o,n,m,b)

def rod(n,a,b,r,m,end=None):
    a,b=Vector(a),Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=24,radius1=r,radius2=r if end is None else end,
                                    depth=(b-a).length,location=(a+b)/2)
    o=bpy.context.object
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    return finish(o,n,m,min(.012,r*.18,(b-a).length*.2))

def mesh(n,vertices,faces,m,smooth=False):
    data=bpy.data.meshes.new(n)
    data.from_pydata(vertices,[],faces)
    data.update()
    o=bpy.data.objects.new(n,data)
    scene.collection.objects.link(o)
    return finish(o,n,m,smooth=smooth)

def loft(n,rows,m):
    # Each cross section has its own centre and elliptical radii.
    k=24
    vs=[(x+w*cos(i*tau/k),y+d*sin(i*tau/k),z) for z,w,d,x,y in rows for i in range(k)]
    fs=[(j+i,j+(i+1)%k,j+k+(i+1)%k,j+k+i) for j in range(0,len(vs)-k,k) for i in range(k)]
    fs.extend([tuple(reversed(range(k))),tuple(range(len(vs)-k,len(vs)))])
    return mesh(n,vs,fs,m,True)

def panel(n,pts,m):
    o=mesh(n,pts,[tuple(range(len(pts)))],m)
    o.modifiers.new('Fold','SOLIDIFY').thickness=.007
    return o

def export(root,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in [root,*root.children_recursive]: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),use_selection=True,
                              export_apply=True,export_animations=False)
