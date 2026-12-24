"""Build a stylized rigged Einstein prototype in Blender.

Run: blender -b --python tools/create_einstein.py
"""
import bpy, math, os, sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'models')
os.makedirs(OUT, exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)

def material(name, color, roughness=.75, metallic=0):
    m = bpy.data.materials.new(name); m.diffuse_color = (*color, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return m

coat=material('Ivory coat',(.82,.85,.81)); hair=material('White hair',(.91,.95,.92)); hair_shadow=material('Hair shadow',(.53,.66,.68))
skin=material('Skin',(.68,.38,.27)); skin_light=material('Nose and hands',(.83,.55,.40)); dark=material('Ink',(.025,.045,.06))
shirt=material('Blue shirt',(.035,.18,.26)); pants=material('Trousers',(.06,.085,.11)); boots=material('Boots',(.055,.075,.09)); cyan=material('Cyan energy',(.05,.68,.80),.28,.15); gold=material('Brass details',(.8,.51,.16),.35,.35)

arm_data=bpy.data.armatures.new('Einstein skeleton')
rig=bpy.data.objects.new('Einstein rig',arm_data); bpy.context.collection.objects.link(rig)
bpy.context.view_layer.objects.active=rig; rig.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
def bone(name, head, tail, parent=None):
    b=arm_data.edit_bones.new(name); b.head=head; b.tail=tail
    if parent: b.parent=arm_data.edit_bones[parent]
    return b
bone('root',(0,0,0),(0,0,.25))
bone('body',(0,0,.85),(0,0,1.65),'root')
bone('head',(0,0,1.65),(0,0,2.25),'body')
bone('arm.L',(-.34,0,1.48),(-.69,0,1.04),'body')
bone('arm.R',(.34,0,1.48),(.69,0,1.04),'body')
bone('leg.L',(-.19,0,.86),(-.19,0,.40),'root')
bone('leg.R',(.19,0,.86),(.19,0,.40),'root')
bpy.ops.object.mode_set(mode='OBJECT'); rig.select_set(False)

def attach(obj, name, mat, part):
    obj.name=name; obj.data.materials.append(mat)
    for poly in obj.data.polygons: poly.use_smooth=True
    group=obj.vertex_groups.new(name=part); group.add(list(range(len(obj.data.vertices))),1.0,'REPLACE')
    mod=obj.modifiers.new('Armature','ARMATURE'); mod.object=rig; obj.parent=rig
    return obj
def sphere(name, loc, scale, mat, part, subdivisions=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=subdivisions, ring_count=12, location=loc)
    ob=bpy.context.object; ob.scale=scale; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return attach(ob,name,mat,part)
def capsule(name, a, b, radius, mat, part):
    a,b=Vector(a),Vector(b); d=b-a
    ob=sphere(name,(a+b)/2,(radius,radius,d.length/2+radius*.3),mat,part)
    ob.rotation_mode='QUATERNION'; ob.rotation_quaternion=d.to_track_quat('Z','Y')
    return ob
def cone(name, base, tip, radius, mat, part):
    a,b=Vector(base),Vector(tip); d=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=radius, radius2=.015, depth=d.length, location=(a+b)/2)
    ob=bpy.context.object; ob.rotation_mode='QUATERNION';ob.rotation_quaternion=d.to_track_quat('Z','Y')
    return attach(ob,name,mat,part)

# Rounded stylized proportions; the character faces negative Y.
sphere('Coat torso',(0,0,1.28),(.34,.19,.52),coat,'body')
sphere('Blue vest',(0,-.183,1.27),(.18,.038,.38),shirt,'body')
for sign in (-1,1):
    s='L' if sign<0 else 'R'; x=sign
    sphere('Coat tails '+s,(x*.17,.04,.83),(.16,.16,.34),coat,'body')
    capsule('Leg '+s,(x*.18,0,.85),(x*.2,0,.26),.105,pants,'leg.'+s)
    sphere('Shoe '+s,(x*.20,-.105,.15),(.13,.21,.10),boots,'leg.'+s)
    capsule('Sleeve '+s,(x*.37,0,1.47),(x*.66,-.015,1.04),.105,coat,'arm.'+s)
    sphere('Hand '+s,(x*.69,-.03,.99),(.10,.09,.11),skin_light,'arm.'+s)
    sphere('Shoulder '+s,(x*.39,0,1.44),(.14,.15,.14),coat,'body')
    sphere('Lapels '+s,(x*.13,-.19,1.38),(.075,.032,.25),coat,'body').rotation_euler[1]=x*-.35
    sphere('Eye white '+s,(x*.12,-.272,1.95),(.075,.033,.042),hair,'head')
    sphere('Pupil '+s,(x*.12,-.301,1.95),(.023,.018,.026),dark,'head')
    brow=sphere('Eyebrow '+s,(x*.12,-.273,2.015),(.095,.028,.022),hair,'head');brow.rotation_euler[1]=x*.22
    mustache=sphere('Mustache '+s,(x*.10,-.29,1.81),(.135,.045,.045),hair,'head');mustache.rotation_euler[1]=-x*.2
    cone('Side hair upper '+s,(x*.24,.01,2.12),(x*.53,.02,2.39),.16,hair,'head')
    cone('Side hair mid '+s,(x*.27,.02,2.03),(x*.62,.03,2.13),.14,hair,'head')
    cone('Side hair lower '+s,(x*.27,.05,1.96),(x*.51,.08,1.83),.12,hair_shadow,'head')
sphere('Head',(0,0,1.94),(.28,.23,.34),skin,'head')
# Put facial features in front of the head rather than buried inside it.
sphere('Nose',(0,-.27,1.86),(.06,.065,.09),skin_light,'head')
sphere('Hair cap',(0,.055,2.22),(.30,.22,.15),hair,'head')
for i in range(7):
    x=(i-3)*.09
    cone('Hair spike %02d'%i,(x,.04,2.23),(x*1.6,.06,2.49+(.07 if i%2 else 0)),.105,hair,'head')
for i in range(3): sphere('Coat button %d'%i,(.08,-.225,1.36-i*.14),(.025,.025,.025),gold,'body',16)
sphere('Energy gauntlet',(.70,-.04,1.02),(.12,.11,.12),shirt,'arm.R')
sphere('Energy core',(.70,-.15,1.04),(.06,.025,.06),cyan,'arm.R')
# Dark tie and collar inspired by the reference artwork.
sphere('Tie knot',(0,-.245,1.55),(.055,.03,.06),dark,'body')
cone('Tie',(0,-.24,1.53),(0,-.23,1.25),.06,dark,'body')

# Four independent reusable armature actions, exported as NLA tracks.
def action(name, end, poses):
    rig.animation_data_clear()
    for frame, values in poses:
        for b in rig.pose.bones:
            b.rotation_mode='XYZ'; b.rotation_euler=(0,0,0); b.location=(0,0,0)
        for part,rot in values.items(): rig.pose.bones[part].rotation_euler=rot
        for b in rig.pose.bones:
            b.keyframe_insert(data_path='rotation_euler',frame=frame,group=b.name)
    act=rig.animation_data.action; act.name=name
    return act,end
R=math.radians
actions=[]
actions.append(action('Idle',48,[(1,{}),(24,{'body':(R(2),0,0),'arm.L':(0,0,R(-3)),'arm.R':(0,0,R(3))}),(48,{})]))
actions.append(action('Run',24,[(1,{'leg.L':(R(32),0,0),'leg.R':(R(-32),0,0),'arm.L':(R(-28),0,0),'arm.R':(R(28),0,0)}),(7,{}),(13,{'leg.L':(R(-32),0,0),'leg.R':(R(32),0,0),'arm.L':(R(28),0,0),'arm.R':(R(-28),0,0)}),(19,{}),(24,{'leg.L':(R(32),0,0),'leg.R':(R(-32),0,0),'arm.L':(R(-28),0,0),'arm.R':(R(28),0,0)})]))
actions.append(action('Photon',18,[(1,{}),(5,{'arm.R':(R(-65),0,R(-15))}),(10,{'arm.R':(R(-95),0,R(-10))}),(18,{})]))
actions.append(action('Punch',28,[(1,{}),(9,{'body':(0,0,R(-12)),'arm.R':(R(35),0,R(-25))}),(13,{'body':(0,0,R(15)),'arm.R':(R(-100),0,R(-15))}),(20,{'arm.R':(R(-80),0,R(-10))}),(28,{})]))
rig.animation_data_clear();rig.animation_data_create()
for act,end in actions:
    track=rig.animation_data.nla_tracks.new();track.name=act.name
    track.strips.new(act.name,1,act)

# A preview image for quick inspection; lighting/camera are excluded from GLB.
world=bpy.context.scene.world;world.color=(.18,.18,.18)
bpy.ops.object.light_add(type='AREA', location=(3,-5,6));bpy.context.object.data.energy=700;bpy.context.object.data.shape='DISK';bpy.context.object.data.size=5
bpy.ops.object.camera_add(location=(4,-7,3.1));cam=bpy.context.object;cam.rotation_euler=(Vector((0,0,1.35))-cam.location).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=cam;cam.data.type='ORTHO';cam.data.ortho_scale=3.25
scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.samples=16;scene.render.resolution_x=720;scene.render.resolution_y=720;scene.render.resolution_percentage=100;scene.render.image_settings.file_format='PNG';scene.render.film_transparent=True
scene.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'einstein-slim.blend'))
scene.render.filepath=os.path.join(OUT,'einstein-slim-preview.png');bpy.ops.render.render(write_still=True)
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
for ob in bpy.data.objects:
    if ob.type=='MESH' and ob.parent==rig: ob.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'einstein-slim.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS')
print('MODEL COMPLETE:',OUT)
