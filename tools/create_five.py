"""Generate five independently articulated game assets with Blender 5."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import (out,scene,bpy,Vector,mat,ball,box,rod,loft,panel,pivot,export,
                         ink,white,gold,brass,steel,rose,hot,skin,sin,cos,tau)

def ring(name,loc,r,w,color,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=36,minor_segments=8,location=loc,rotation=rotation)
    return M.finish(bpy.context.object,name,color,smooth=True)

cyan=mat('Ion','29efff',0,2)
green=mat('Jade','84ff7d',0,1)
ruby=mat('Apple','e52523')
plum=mat('Violet','ae53ff',0,1.4)
orange=mat('Pelt','ea7420')
teal=mat('Turquoise','078694')
silver=mat('Pewter','b0c4cc',.5)
moss=mat('Emerald','205d37')
profiles={
 'faraday':('192b61','bf6230','e5e2dc','347eff'),
 'lovelace':('94173c','f5bc87','402131','ff8b98'),
 'alhazen':('035146','ffebbb','fff6d9','62fff4'),
 'mendel':('633621','93ad33','493830','b4f531'),
 'jang':('322970','c8a657','191a36','8baaff')}
for id,colors in profiles.items():
    coat,trim,hair,light=[mat(id+str(i),v,.13,1 if i==3 else 0) for i,v in enumerate(colors)]
    face=mat(id+' Skin',dict(faraday='dca47e',lovelace='f4bd9c',alhazen='bd805c',mendel='e6ae89',jang='df9f70')[id])
    t=pivot(id)
    M.p=body=pivot('Jacket',(0,0,.93),t)
    hem=.77 if id=='faraday' else .39
    w=.32 if id=='faraday' else .445 if id=='lovelace' else .36
    loft('Robe',[(hem,w,.255,0,.04),(.95,.27,.19,0,0),(1.18,.236,.177,0,0),(1.48,.35,.212,0,0),(1.59,.17,.14,0,0)],coat)
    for z,r,d in [(hem,w,.26),(1.02,.28,.196)]:
        loft('Braid',[(z,r,d,0,.04 if z==hem else 0),(z+.042,r,d,0,.04 if z==hem else 0)],trim)
    rod('Neck',(0,0,1.505),(0,0,1.77),.114,face)
    ring('Collar',(0,0,1.552),.144,.039,trim)
    box('Clasp',(0,-.21,1.227),(.095,.036,.095),gold,.009,.785)
    box('Enamel',(0,-.235,1.227),(.052,.018,.052),light,.005,.785)
    for s in [-1,1]:
        rod('Lapel',(s*.172,-.166,1.533),(0,-.222,1.22),.048,trim,.026)
        if id=='lovelace':
            for j in range(5):ball('Lace',(s*(.065+j*.066),-.209,.46),(.049,.04,.046),white)
        if id=='jang':
            box('Embroidered badge',(0,-.202,1.35),(.255,.045,.247),gold)
            box('Sky',(0,-.23,1.35),(.207,.025,.201),coat)
            rod('Crane',(0,-.25,1.322),(s*.084,-.25,1.405),.024,white,.008)
        M.p=pivot('Hip'+str(s),(s*.16,0,.86),t)
        rod('Leg',(s*.17,0,.12),(s*.159,0,.85),.092,ink,.126)
        box('Boot',(s*.17,-.05,.108),(.23,.36,.19),ink,.054)
        box('Sole',(s*.17,-.05,.045),(.24,.37,.054),trim)
        M.p=pivot('Shoulder'+str(s),(s*.3,0,1.45),body)
        e=Vector((s*.405,0,1.15))
        rod('Sleeve',(s*.3,0,1.46),e,.13,coat,.102)
        ball('Shoulder',(s*.31,0,1.44),(.14,.15,.14),coat)
        M.p=pivot('Elbow'+str(s),e,M.p)
        h=Vector((s*.48,-.29,1.17 if s<0 else .96))
        rod('Cuff',e,h,.103,coat,.127)
        rod('Band',e.lerp(h,.62),e.lerp(h,.8),.136,trim)
        ball('Glove',h,(.11,)*3,face)
        if id=='faraday':
            rod('Coil',e,h,.154,ink,.181)
            for j in range(7):rod('Winding',e.lerp(h,j/7),e.lerp(h,(j+.62)/7),.18,trim if j%2 else light)
            box('Gauntlet',h,(.37,.31,.32),trim,.065)
            for i in range(4):box('Knuckle',h+Vector((i*.08-.12,-.13,0)),(.077,.117,.19),gold)
        if s==1:continue
        if id=='lovelace':
            for i in range(3):
                x=-.7+i*.17
                box('Card',(x,-.33,1.47),(.15,.026,.24),gold,.009)
                for j in range(6):box('Punch',(x-.04+j%2*.08,-.35,1.41+j//2*.06),(.03,.014,.03),ink,.002)
        if id=='alhazen':
            rod('Staff',(-.48,-.29,.16),(-.48,-.29,1.61),.04,gold)
            ring('Mirror',(-.48,-.29,1.8),.194,.025,gold,(tau/4,0,0))
            ball('Glass',(-.48,-.29,1.8),(.18,.038,.18),silver)
            box('Prism',(-.48,-.34,1.8),(.148,.064,.148),light,.01,.785)
        if id=='mendel':
            rod('Pod',h,(-.48,-.64,1.33),.124,moss,.084)
            for i in range(5):ball('Pea',(-.48,-.38,1.33+i*.072),(.061,)*3,light)
        if id=='jang':
            for a in [0,.8,1.57]:ring('Sphere',(-.52,-.32,1.42),.224,.017,gold,(a,.3,0))
            ball('Star',(-.52,-.32,1.42),(.082,)*3,light)
    M.p=pivot('Head',(0,0,1.6),body)
    # Shared toy proportions, with the features seated directly on the oval.
    ball('Face',(0,-.02,1.94),(.296,.263,.34),face)
    ball('Hair back',(0,.081,2.015),(.31,.241,.301),hair)
    brow=steel if id=='alhazen' else hair
    slope=dict(faraday=-.21,lovelace=.14,alhazen=-.12,mendel=.19,jang=-.18)[id]
    for s in [-1,1]:
        ball('Ear',(s*.286,-.017,1.91),(.049,.044,.073),face)
        ball('Eye white',(s*.116,-.252,1.95),(.078,.037,.044),white)
        ball('Pupil',(s*.111,-.284,1.95),(.025,.017,.029),ink)
        ball('Catchlight',(s*.111-.007,-.299,1.961),(.007,)*3,white)
        ball('Eyebrow',(s*.122,-.242,2.064 if id=='mendel' else 2.025),(.094,.027,.021),brow,s*slope)
        ball('Temple',(s*.258,0,2.077),(.05,.14,.138),hair,s*.18)
        if id=='mendel':
            ring('Spectacles',(s*.117,-.306,1.95),.086,.01,brass,(tau/4,0,0))
            rod('Arm',(s*.203,-.306,1.95),(s*.299,-.018,1.963),.009,brass)
        if id in ('alhazen','jang'):
            ball('Mustache',(s*.069,-.267,1.815),(.088,.032,.028),brow,s*.21)
        if id=='lovelace':
            for i in range(4):
                ball('Ringlet',(s*(.286+.014*sin(i)),.018,2.06-i*.105),(.09,.129,.122),hair,s*.4)
            ball('Part',(s*.145,-.085,2.187),(.181,.17,.099),hair,s*.41)
        if id=='faraday':
            for i in range(3):
                ball('Wave',(s*(.124+i*.068),-.044,2.232-i*.05),(.116,.181,.103),hair,s*.48)
    ball('Nose',(0,-.276,1.874),(.05,.058,.074),face)
    for s in [-1,1]:
        rod('Smile',(0,-.251,1.772),(s*.062,-.241,1.788 if id in ('lovelace','mendel') else 1.772),.009,ink)
    if id=='faraday':
        ball('Quiff',(-.046,-.122,2.229),(.171,.148,.105),hair,-.32)
    if id=='lovelace':
        ball('Bun',(0,.175,2.24),(.196,.169,.164),hair)
        for s in [-1,1]:
            ball('Pearl',(s*.314,-.048,1.835),(.033,)*3,gold)
    if id=='mendel':
        rod('Bridge',(-.034,-.306,1.96),(.034,-.306,1.96),.011,brass)
        ball('Part',(-.056,-.09,2.194),(.235,.164,.111),hair,-.18)
    if id=='alhazen':
        ball('Beard',(0,-.102,1.707),(.212,.154,.155),steel)
    if id=='jang':
        ball('Goatee',(0,-.188,1.684),(.084,.067,.091),hair)
    if id=='jang':
        box('Hat',(0,0,2.26),(.62,.52,.267),ink,.08)
        box('Wings',(0,.06,2.169),(1.24,.108,.106),hair)
        box('Seal',(0,-.27,2.236),(.122,.04,.122),gold,.01,.785)
    if id=='lovelace':
        for i in range(7):ball('Rose',(.258+.082*cos(i),-.25,2.16+.082*sin(i)),(.056,)*3,trim)
        ball('Heart',(.258,-.26,2.16),(.062,)*3,gold)
    if id=='alhazen':
        for i in range(3):ring('Wrap',(0,0,2.166+i*.069),.319-i*.032,.073,hair if id=='alhazen' else coat,(0,.14,0))
    export(t,id)
    for obj in list(scene.objects):bpy.data.objects.remove(obj,do_unlink=True)
