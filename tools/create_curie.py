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

arm_data=bpy.data.armatures.new('Curie skeleton')
rig=bpy.data.objects.new('Curie rig',arm_data); bpy.context.collection.objects.link(rig)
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

# Marie Curie: asymmetric bob, safety goggles, respirator and field-research gear.
coat=material('Warm ivory coat',(.72,.73,.62));coat_shadow=material('Coat shadows',(.42,.48,.40));hair=material('Sage hair',(.25,.34,.29));hair_light=material('Hair highlights',(.39,.48,.39));mask=material('Respirator olive',(.31,.34,.28));glass=material('Goggle glass',(.26,.42,.38),.22);green=material('Radioactive solution',(.21,.72,.16),.25);glove=material('Amber leather',(.57,.33,.12));shirt=material('Black undersuit',(.055,.085,.075));strap=material('Leather straps',(.18,.14,.13));metal=material('Metal fittings',(.37,.41,.35),.35,.4)
# Anatomical silhouette with long fitted coat and dark boots.
sphere('Narrow coat',(0,.0,1.27),(.29,.17,.47),coat,'body')
sphere('Collar inner',(0,-.16,1.38),(.17,.035,.29),shirt,'body')
for sign in (-1,1):
 side='L' if sign<0 else 'R';x=sign
 capsule('Tapered leg '+side,(x*.145,0,.88),(x*.16,0,.20),.085,pants,'leg.'+side)
 sphere('Reinforced boot '+side,(x*.16,-.075,.12),(.12,.18,.095),boots,'leg.'+side)
 sphere('Coat front '+side,(x*.15,.015,.91),(.125,.16,.31),coat,'body')
 lapel=sphere('Tall lapel '+side,(x*.16,-.18,1.48),(.10,.045,.24),coat,'body');lapel.rotation_euler[1]=x*.32
 strapob=sphere('Harness '+side,(x*.19,-.18,1.26),(.035,.025,.38),strap,'body');strapob.rotation_euler[1]=x*-.22
 capsule('Sleeve '+side,(x*.29,0,1.43),(x*.54,-.025,1.01),.085,coat,'arm.'+side)
 sphere('Glove cuff '+side,(x*.53,-.02,1.05),(.105,.095,.10),glove,'arm.'+side)
 sphere('Gloved hand '+side,(x*.57,-.04,.94),(.095,.085,.12),glove,'arm.'+side)
 sphere('Goggle rim '+side,(x*.125,-.232,1.99),(.125,.065,.115),strap,'head')
 sphere('Goggle lens '+side,(x*.125,-.292,1.99),(.093,.025,.08),glass,'head')
 sphere('Eye white '+side,(x*.125,-.315,1.99),(.051,.014,.046),hair_light,'head')
 sphere('Iris '+side,(x*.125,-.329,1.99),(.023,.01,.031),dark,'head')
 sphere('Lens reflection '+side,(x*.105,-.338,2.015),(.012,.005,.012),coat,'head')
 sphere('Side filter '+side,(x*.205,-.29,1.79),(.115,.105,.105),mask,'head')
 sphere('Filter face '+side,(x*.23,-.375,1.79),(.075,.035,.075),metal,'head')
 sphere('Filter center '+side,(x*.23,-.408,1.79),(.043,.012,.043),dark,'head')
 sphere('Shoulder strap '+side,(x*.26,-.06,1.49),(.095,.15,.11),strap,'body')
sphere('Face',(0,0,1.94),(.26,.205,.32),skin,'head')
sphere('Hair base',(-.015,.06,2.14),(.30,.25,.25),hair,'head')
# Layered swept locks make the silhouette distinct from Einstein's upright spikes.
for i in range(8):
 x=-.24+i*.075
 lock=sphere('Swept fringe %d'%i,(x,-.175,2.22-abs(x)*.11),(.055,.025,.16),hair_light if i%3==0 else hair,'head');lock.rotation_euler[1]=-.85
for i in range(5):
 z=2.13-i*.075
 cone('Left sweeping tip %d'%i,(-.23,.01,z),(-.53-i*.018,.015,z-.10-i*.018),.09,hair,'head')
for i in range(3):
 z=2.12-i*.09
 cone('Right bob tip %d'%i,(.22,.04,z),(.37,.04,z-.13),.09,hair_light,'head')
sphere('Mask body',(0,-.245,1.79),(.185,.13,.15),mask,'head')
sphere('Mask central valve',(0,-.365,1.78),(.065,.035,.065),dark,'head')
sphere('Mask bridge',(0,-.27,1.89),(.052,.06,.09),mask,'head')
sphere('Goggle bridge',(0,-.27,2),(.05,.04,.03),strap,'head')
# Backpack and flask give her a recognisable laboratory profile.
sphere('Field research pack',(0,.20,1.25),(.28,.15,.38),strap,'body')
sphere('Pack tank',(.15,.30,1.26),(.10,.1,.26),metal,'body')
# A conical laboratory flask with green liquid is readable from above.
bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=.145,radius2=.052,depth=.25,location=(.64,-.17,.93))
attach(bpy.context.object,'Erlenmeyer flask',glass,'arm.R')
bpy.ops.mesh.primitive_cone_add(vertices=32,radius1=.128,radius2=.088,depth=.11,location=(.64,-.177,.86))
attach(bpy.context.object,'Green solution',green,'arm.R')
sphere('Visible green solution',(.64,-.278,.875),(.095,.024,.048),green,'arm.R')
capsule('Flask neck',(.64,-.17,1.045),(.64,-.17,1.14),.05,glass,'arm.R')
sphere('Flask stopper',(.64,-.17,1.15),(.06,.06,.03),metal,'arm.R')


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
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'marie-curie-prototype.blend'))
scene.render.filepath=os.path.join(OUT,'marie-curie-prototype-preview.png');bpy.ops.render.render(write_still=True)
bpy.ops.object.select_all(action='DESELECT');rig.select_set(True)
for ob in bpy.data.objects:
    if ob.type=='MESH' and ob.parent==rig: ob.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,'marie-curie-prototype.glb'),export_format='GLB',use_selection=True,export_animations=True,export_animation_mode='NLA_TRACKS')
print('MODEL COMPLETE:',OUT)
