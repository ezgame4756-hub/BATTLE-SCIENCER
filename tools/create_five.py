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
 'faraday':('202a41','bf6230','e5e2dc','347eff'),
 'lovelace':('662972','f5bc87','402131','ff8b98'),
 'alhazen':('035146','ffebbb','fff6d9','62fff4'),
 'mendel':('252333','93ad33','493830','b4f531'),
 'jang':('b71f2f','c8a657','191a36','8baaff')}
for id,colors in profiles.items():
    coat,trim,hair,light=[mat(id+str(i),v,.13,1 if i==3 else 0) for i,v in enumerate(colors)]
    face=mat(id+' Skin',dict(faraday='dca47e',lovelace='f4bd9c',alhazen='bd805c',mendel='e6ae89',jang='df9f70')[id])
    t=pivot(id)
    M.p=body=pivot('Jacket',(0,0,.93),t)
    # Closed elliptical sections overlap the shoulder yoke and neck at every pose.
    def cloth(name,color,*rows):
        loft(name,[(z,w,d,0,0) for z,w,d in rows],color)
    def facing(name,color,side,points):
        panel(name,[(side*x,-y,z) for x,y,z in points],color)
    rod('Neck',(0,0,1.49),(0,0,1.76),.126,face)
    chest=[(1.23,.264,.185),(1.445,.346,.217),(1.515,.316,.194),(1.585,.166,.147)]
    if id=='faraday':
        slate=mat('Waistcoat','465575')
        cloth('Frock coat',coat,(.74,.31,.232),(.88,.308,.215),(1.07,.259,.181),*chest)
        cloth('Shirt collar',white,(1.51,.191,.17),(1.644,.149,.142))
        ball('Vest',(0,-.159,1.288),(.147,.069,.271),slate)
        facing('Shirt',white,1,[(-.122,.203,1.548),(0,.242,1.277),(.122,.203,1.548)])
        for side in [-1,1]:
            facing('Notched lapel',slate,side,[(.128,.17,1.567),(.245,.163,1.475),(.182,.192,1.46),(.231,.18,1.419),(.011,.239,1.109)])
            ball('Cravat',(side*.069,-.222,1.53),(.083,.052,.053),ink,side*-.18)
        ball('Knot',(0,-.261,1.525),(.044,.034,.043),ink)
        for i in range(3):ball('Stud',(0,-.231,1.09+i*.074),(.017,)*3,gold)
    elif id=='lovelace':
        velvet=mat('Velvet','341735')
        cloth('Bell skirt',coat,(.199,.605,.425),(.26,.606,.425),(.57,.52,.39),(.84,.399,.304),(1.098,.202,.161))
        for z,w,d in [(.21,.615,.433),(.32,.595,.427),(.76,.45,.351)]:
            cloth('Flounce',velvet,(z,w,d),(z+.045,w-.015,d-.008))
            cloth('Piping',trim,(z,w+.004,d+.004),(z+.012,w+.001,d+.001))
        cloth('Bodice',coat,(.98,.268,.206),(1.08,.209,.172),*chest)
        cloth('Sash',velvet,(1.016,.264,.207),(1.093,.218,.179))
        cloth('Lace yoke',velvet,(1.406,.353,.226),(1.514,.33,.204),(1.586,.179,.158),(1.631,.148,.14))
        for i in range(13):
            a=(i-6)*.216
            ball('Pearl',(.302*sin(a),-.213*cos(a),1.526-.107*cos(a)),(.019,)*3,white)
        ball('Cameo',(0,-.234,1.411),(.051,.025,.067),gold)
        ball('Opal',(0,-.252,1.411),(.034,.018,.049),light)
    elif id=='alhazen':
        cloth('Kaftan',coat,(.232,.416,.303),(.91,.306,.221),(1.13,.268,.201),*chest)
        cloth('Undertunic',white,(1.431,.247,.209),(1.633,.16,.154))
        cloth('Woven sash',brass,(.925,.323,.236),(1.07,.299,.222))
        cloth('Sash piping',gold,(.977,.32,.24),(1.003,.316,.237))
        for side in [-1,1]:
            facing('Mantle border',trim,side,[(.123,.22,1.567),(.227,.21,1.532),(.112,.235,1.066),(.036,.234,1.066)])
            facing('Open robe',trim,side,[(.046,.227,.925),(.122,.22,.925),(.208,.276,.236),(.12,.304,.236)])
        box('Buckle',(0,-.244,.99),(.116,.037,.116),gold,.013,.785)
        box('Jade',(0,-.271,.99),(.069,.025,.069),teal,.009,.785)
    elif id=='mendel':
        cloth('Cassock',coat,(.211,.365,.274),(.37,.35,.259),(.97,.276,.211),(1.13,.28,.201),*chest)
        cloth('Clerical collar',white,(1.52,.181,.17),(1.644,.15,.144))
        cloth('Shoulder cape',coat,(1.283,.408,.255),(1.484,.38,.224),(1.585,.185,.178))
        cloth('Cape edge',ink,(1.267,.411,.262),(1.303,.409,.258))
        cloth('Cincture',ink,(.91,.299,.227),(1.023,.286,.219))
        for side in [-1,1]:
            bend=(side*.111,-.233,1.477)
            rod('Chain',(side*.156,-.164,1.56),bend,.009,gold)
            rod('Chain',bend,(0,-.281,1.237),.009,gold)
        box('Pectoral cross',(0,-.271,1.16),(.039,.029,.201),gold,.006)
        box('Crossbar',(0,-.27,1.194),(.134,.028,.039),gold,.006)
        for i in range(6):ball('Button',(0,-.277+i*.009,.251+i*.115),(.015,)*3,steel)
    else:
        cloth('Danryeong',coat,(.257,.433,.285),(.47,.419,.271),(.96,.319,.224),(1.14,.314,.213),*chest)
        cloth('Inner collar',white,(1.535,.199,.182),(1.64,.156,.151))
        cloth('Round collar',coat,(1.49,.24,.216),(1.595,.202,.187))
        cloth('Gakdae',ink,(.934,.34,.247),(1.061,.335,.244))
        for j in range(12):
            a=j*tau/12
            plate=box('Belt plaque',(.339*sin(a),-.248*cos(a),.999),(.094,.031,.069),gold,.009)
            plate.rotation_euler.z=a
        box('Rank badge',(0,-.22,1.29),(.319,.032,.315),gold,.009)
        box('Silk',(0,-.239,1.29),(.281,.018,.278),teal,.006)
        for side in [-1,1]:
            facing('Wing',white,side,[(0,.259,1.273),(.116,.259,1.387),(.088,.259,1.281),(.017,.259,1.243)])
        ball('Crane',(0,-.261,1.262),(.044,.022,.039),white)
        rod('Bird neck',(0,-.261,1.26),(.018,-.261,1.369),.013,white)
        ball('Crown',(.018,-.261,1.365),(.021,)*3,ruby)
    for s in [-1,1]:
        M.p=pivot('Hip'+str(s),(s*.16,0,.86),t)
        rod('Leg',(s*.17,0,.12),(s*.159,0,.85),.092,ink,.126)
        box('Boot',(s*.17,-.05,.108),(.23,.36,.19),ink,.054)
        box('Sole',(s*.17,-.05,.045),(.24,.37,.054),trim)
        M.p=pivot('Shoulder'+str(s),(s*.3,0,1.45),body)
        e=Vector((s*.405,0,1.15))
        wide=id in ('jang','alhazen')
        radius=.177 if wide else .102
        rod('Sleeve',(s*.3,0,1.46),e,.137,coat,radius)
        if id=='lovelace':
            ball('Puff',(s*.346,0,1.377),(.191,.202,.204),coat)
            ball('Ribbon',(s*.395,0,1.242),(.145,.142,.051),velvet)
        else:
            ball('Shoulder',(s*.31,0,1.44),(.142,.154,.132),coat)
        M.p=pivot('Elbow'+str(s),e,M.p)
        h=Vector((s*.48,-.29,1.17 if s<0 else .96))
        cuff=.201 if wide else .086
        rod('Cuff',e,e.lerp(h,.86),radius,coat,cuff)
        rod('Lining',e.lerp(h,.78),e.lerp(h,.94),cuff+.005,trim if id=='alhazen' else white,cuff)
        if wide:
            rod('Sleeve opening',e.lerp(h,.934),e.lerp(h,.954),cuff*.83,ink)
        ball('Hand',h,(.101,)*3,white if id=='lovelace' else face)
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
