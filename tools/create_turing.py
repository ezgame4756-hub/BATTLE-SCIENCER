"""blender -b --factory-startup --python tools/create_turing.py"""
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

t=pivot('Alan Turing')
p=body=pivot('Jacket',(0,0,.93),t)
loft('Tailored blazer',[(.81,.263,.156,0,0),(.91,.26,.165,0,0),(1.13,.21,.14,0,0),
      (1.44,.307,.184,0,0),(1.52,.288,.15,0,0),(1.58,.108,.112,0,0)],navy)
rod('Neck',(0,0,1.45),(0,0,1.79),.113,skin)
panel('Waistcoat',[(-.17,-.17,1.51),(0,-.19,1.015),(.17,-.17,1.51)],wine)
panel('Shirt',[(-.133,-.185,1.53),(0,-.2,1.25),(.133,-.185,1.53)],white)
panel('Tie',[(0,-.218,1.251),(.036,-.211,1.32),(.014,-.211,1.48),(-.014,-.211,1.48),(-.036,-.211,1.32)],ink)
box('Knot',(0,-.21,1.488),(.052,.033,.052),wine,.007,.785)
for z in [1.1,.99,.88]: ball('Button',(0,-.195,z),(.019,.013,.019),gold)
for s in (-1,1):
    panel('Lapel',[(s*x,y,z) for x,y,z in [(.12,-.139,1.57),(.245,-.114,1.48),(.174,-.178,1.45),
          (.219,-.166,1.405),(.008,-.197,1.069)]],blue)
    panel('Collar',[(s*.11,-.134,1.59),(s*.012,-.215,1.504),(s*.086,-.206,1.427)],white)
    box('Pocket',(s*.166,-.136,.975),(.116,.025,.033),blue,.006,-s*.15)
    p=pivot('Hip'+str(s),(s*.12,0,.91),t)
    loft('Pressed trousers',[(.13,.087,.082,s*.185,0),(.39,.086,.095,s*.16,-.01),
         (.52,.1,.103,s*.155,0),(.84,.125,.144,s*.128,0),(.935,.105,.12,s*.12,0)],navy)
    ball('Oxford',(s*.185,-.049,.104),(.104,.181,.095),ink)
    box('Sole',(s*.185,-.054,.038),(.207,.338,.066),ink,.031)
    p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
    ball('Sleeve cap',(s*.295,0,1.43),(.108,.125,.107),navy)
    rod('Sleeve',(s*.293,0,1.446),(s*.389,-.015,1.148),.108,navy,.085)
    p=pivot('Elbow'+str(s),(s*.389,-.015,1.148),p)
    ball('Elbow',(s*.389,-.015,1.148),(.086,.09,.09),navy)
    hand=Vector((.438,-.134,.818) if s>0 else (-.435,-.329,1.352))
    elbow=Vector((s*.389,-.015,1.148))
    rod('Cuff',elbow,elbow.lerp(hand,.8),.09,navy,.071)
    rod('Linen',elbow.lerp(hand,.78),elbow.lerp(hand,.89),.067,white)
    ball('Hand',hand,(.078,.076,.098),skin)
    ball('Thumb',hand+Vector((-s*.056,-.043,.019)),(.039,.046,.062),skin)
    if s<0:
        box('Command card',(-.46,-.347,1.492),(.183,.024,.231),brass,.01,-.18)
        box('Tape',(-.46,-.363,1.492),(.157,.013,.205),ink,.005,-.18)
        for i in range(3):
            for j in range(3):
                box('Bit',(-.46+i*.042-.042-j*.008,-.374,1.46+j*.044+i*.008),(.022,.01,.026),
                    pink if (i+j)%2==0 else gold,.002,-.18)
    p=body

p=pivot('Head',(0,0,1.661),body)
loft('Jaw and brow',[(1.635,.085,.117,0,-.088),(1.691,.176,.181,0,-.048),
     (1.837,.267,.233,0,-.02),(2.043,.285,.245,0,0),(2.192,.25,.224,0,.01),
     (2.27,.15,.16,0,0),(2.29,.045,.048,0,0)],skin)
ball('Back comb',(0,.082,2.052),(.299,.232,.286),hair)
for s in (-1,1):
    ball('Ear',(s*.27,0,1.876),(.06,.046,.091),skin)
    ball('Ear fold',(s*.286,-.04,1.875),(.025,.012,.052),rose)
    ball('Temple',(s*.25,.003,2.061),(.055,.15,.163),hair,s*.056)
    ball('Eye',(s*.113,-.226,1.91),(.083,.028,.046),white,-s*.16)
    ball('Iris',(s*.104,-.25,1.917),(.038,.013,.043),ink)
    ball('Catchlight',(s*.104-.009,-.263,1.932),(.011,.006,.011),white)
    ball('Lid',(s*.116,-.247,1.95),(.09,.012,.011),ink,-s*.19)
    panel('Brow',[(s*x,y,z) for x,y,z in [(.026,-.258,1.968),(.058,-.26,2.012),
            (.169,-.22,2.055),(.22,-.18,2.025),(.164,-.226,2.022)]],ink)
ball('Nose',(0,-.249,1.848),(.034,.038,.053),skin)
ball('Smirk',(.004,-.252,1.766),(.081,.01,.013),ink,-.09)
loft('Pompadour',[(2.103,.05,.053,-.015,-.19),(2.157,.253,.233,0,-.01),
      (2.242,.297,.273,0,.016),(2.333,.22,.225,-.054,.037),(2.373,.065,.09,-.071,.064)],hair)
for i in range(5):
    x=-.21+i*.087
    ball('Swept wave',(x,-.145,2.232+.03*cos(i-2)),(.084,.122,.14),shine if i==1 else hair,-.83 if i<3 else .72)
export(t,'alan-turing')

g=pivot('Universal automaton')
p=chest=pivot('Chassis',(0,0,1.22),g)
box('Power block',(0,.036,1.81),(1.34,.854,1.025),steel,.18)
box('Breastplate',(0,-.09,1.968),(1.49,.84,.688),shell,.144)
box('Belt',(0,0,1.31),(1.039,.747,.285),brass,.087)
for i in range(3):
    box('Cooling fins',(0,-.387,1.382+i*.087),(.85,.114,.054),ink,.01)

def lens(x,y,z,r):
    for off,size,m in [(0,1,ink),(.053,.91,brass),(.083,.77,steel),(.107,.61,pink)]:
        rod('Bezel',(x,y-off+.05,z),(x,y-off,z),r*size,m)
    ball('Optic',(x,y-.103,z),(r*.548,.043,r*.548),pink)
    ball('Reflection',(x-r*.19,y-.145,z+r*.21),(r*.137,.012,r*.137),hot)

lens(0,-.531,1.976,.265)
for s in (-1,1):
    for j in range(3):
        box('Status',(s*(.348+j*.095),-.518,1.974),(.043,.029,.225-j*.04),ink,.007,.22*s)
    box('Stack',(s*.55,.31,2.303),(.296,.335,.727),brass,.059)
    for i in range(3):
        box('Exhaust',(s*.55,.31,2.488+i*.086),(.34,.37,.052),steel,.012)
    p=pivot('Servo hip'+str(s),(s*.335,0,1.18),g)
    rod('Piston',(s*.31,0,1.27),(s*.43,0,.585),.211,steel)
    box('Shin',(s*.441,0,.555),(.508,.562,.68),shell,.082)
    box('Knee',(s*.441,-.269,.705),(.391,.19,.311),brass,.059)
    box('Boot',(s*.441,-.112,.205),(.619,.839,.339),brass,.084)
    box('Tread',(s*.441,-.112,.074),(.637,.865,.148),ink,.042)
    p=pivot('Servo shoulder'+str(s),(s*.8,0,2.01),chest)
    rod('Axle',(s*.65,0,2.01),(s*1.15,0,2.01),.29,steel)
    rod('Bicep',(s*.97,0,2.05),(s*1.164,0,1.429),.218,steel)
    box('Pauldron',(s*1.054,0,2.059),(.682,.914,.741),shell,.118,-s*.163)
    box('Edge',(s*1.314,0,2.109),(.104,.936,.62),brass,.04,-s*.163)
    for j in (-1,1):
        rod('Rivet',(s*1.018+j*.147,-.44,2.063),(s*1.018+j*.147,-.493,2.063),.047,gold)
    p=pivot('Servo elbow'+str(s),(s*1.164,0,1.429),p)
    rod('Bearing',(s*1.164,0,1.429),(s*1.164,-.312,1.429),.228,ink)
    box('Gauntlet',(s*1.194,-.145,1.188),(.638,.797,.662),shell,.098)
    for z in [.954,1.389]:
        box('Band',(s*1.194,-.145,z),(.664,.815,.083),brass,.02)
    for j in (-1,0,1):
        box('Knuckle',(s*1.194+j*.173,-.275,.768),(.162,.484,.313),steel,.046)
    box('Thumb',(s*.951,-.413,.84),(.197,.296,.296),steel,.041)
    for j in (-1,0,1):
        box('Charge',(s*1.194+j*.107,-.55,1.17),(.058,.024,.152),pink,.008,.27)
p=pivot('Scanner',(0,-.17,2.302),chest)
box('Helmet',(0,-.19,2.593),(.972,.807,.754),shell,.149)
box('Visor',(0,-.554,2.563),(.867,.194,.474),ink,.08)
lens(-.147,-.66,2.539,.239)
lens(.191,-.66,2.647,.15)
for i in range(3):
    box('Vox',(.129+i*.075,-.659,2.394),(.036,.054,.119),brass,.009,.21)
export(g,'turing-golem')

# Staging only. Each GLB starts at the origin, facing -Y in Blender.
t.location=(-.865,-.81,0)
t.rotation_euler.z=.36
g.location=(.64,.386,0)
g.rotation_euler.z=-.15
scene.world=bpy.data.worlds.new('Studio')
scene.world.color=(.13,.16,.225)
bpy.ops.mesh.primitive_plane_add(size=200)
bpy.context.object.data.materials.append(mat('Cyclorama','263857'))
def aim(o,at):
    o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
for loc,color,power in [((-3,-4,6),(1,.83,.68),690),((4,-3,4),(.55,.78,1),440),
                        ((-2,3,5),(.36,.63,1),980),((3,2,3),(1,.17,.49),430)]:
    bpy.ops.object.light_add(type='AREA',location=loc)
    o=bpy.context.object
    o.data.energy=power
    o.data.color=color
    o.data.size=3
    aim(o,(0,0,1.4))
bpy.ops.object.camera_add(location=(1.55,-10,4.34))
cam=scene.camera=bpy.context.object
aim(cam,(.195,0,1.406))
cam.data.type='ORTHO'
cam.data.ortho_scale=4.73
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.use_denoising=True
scene.render.resolution_x=1200
scene.render.resolution_y=960
scene.render.resolution_percentage=100
scene.render.filepath=str(out/'turing-preview.png')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'turing-duo.blend'))
bpy.ops.render.render(write_still=True)
