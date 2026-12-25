"""Generate seven independently articulated game assets with Blender 5."""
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
 'bohr':('462d29','896042','dad4be','ffc330'),
 'newton':('61abc3','bde6ef','ac5421','fbeace'),
 'darwin':('1d302d','667537','f1ebe2','608938'),
 'hawking':('ef136e','fa5e97','ddd6c4','1298a3'),
 'tesla':('182634','2d5964','121324','623549'),
 'schrodinger':('ed87ad','ffc2d4','fff2ed','252039'),
 'galileo':('095254','f7f2df','626464','214340')
}
for id,colors in profiles.items():
    coat,lapel,hair,vest=[mat(id+str(i),v) for i,v in enumerate(colors)]
    chair=id=='hawking'
    t=pivot(id)
    M.p=body=pivot('Jacket',(0,0,.93),t)
    bottom=.6 if id in ['newton','galileo','schrodinger'] else .84
    loft('Coat',[(bottom,.32,.19,0,.035),(.92,.29,.188,0,0),(1.12,.23,.15,0,0),
         (1.44,.318,.187,0,0),(1.52,.295,.16,0,0),(1.58,.12,.11,0,0)],coat)
    rod('Neck',(0,0,1.47),(0,0,1.75),.114,skin)
    if not chair:
        panel('Shirt',[(-.16,-.18,1.53),(0,-.19,1.02),(.16,-.18,1.53)],vest)
        for z in [.92,1.01,1.10]: ball('Button',(0,-.19,z),(.023,.015,.023),gold)
    if id in ['bohr','tesla','newton']:
        panel('Bib',[(-.122,-.196,1.54),(0,-.2,1.26),(.122,-.196,1.54)],white)
        rod('Tie',(0,-.214,1.22),(0,-.211,1.49),.042,vest,.023)
    if chair:
        M.p=t
        box('Seat',(0,.03,.743),(.8,.74,.2),steel,.07)
        box('Backrest',(0,.255,1.29),(.78,.21,1.04),teal,.07)
        box('Headrest',(0,.265,1.91),(.71,.2,.385),teal,.068)
        box('Battery',(0,.16,.47),(.68,.56,.4),ink,.055)
        box('Footrest',(0,-.67,.114),(.61,.39,.09),steel)
        for s in [-1,1]:
            x=.462*s
            box('Armrest',(x,.02,1.024),(.16,.77,.092),steel)
            rod('Strut',(x,-.18,.45),(x,-.18,1),.046,steel)
            rod('Fork',(x,.03,.4),(x,-.46,.163),.049,silver)
            rod('Caster',(x-.06,-.465,.155),(x+.06,-.465,.155),.154,ink)
            M.p=pivot('Wheel'+str(s),(x,.094,.47),t)
            ring('Tyre',(x,.094,.47),.403,.065,ink,(0,tau/4,0))
            ring('Rim',(x+s*.04,.094,.47),.349,.022,cyan,(0,tau/4,0))
            for j in range(8):
                rod('Spoke',(x,.094,.47),(x,.094+.365*cos(j*tau/8),.47+.365*sin(j*tau/8)),.024,teal)
            rod('Hub',(x-.09,.094,.47),(x+.09,.094,.47),.132,steel)
            M.p=t
        rod('Support',(.43,-.2,1),(.33,-.46,1.18),.025,silver)
        box('Communicator',(.294,-.5,1.28),(.32,.055,.235),ink)
        for j in range(3): box('Indicator',(.208+j*.065,-.53,1.3),(.031,.013,.09-j*.016),cyan,.004)
    for s in [-1,1]:
        M.p=body
        if not chair:
            panel('Lapels',[(s*x,y,z) for x,y,z in [(.11,-.128,1.59),(.296,-.107,1.5),(.17,-.174,1.44),(.228,-.167,1.39),(.009,-.203,1.082)]],lapel)
        panel('Collar',[(s*.115,-.149,1.59),(s*.01,-.221,1.51),(s*(.24 if id=='galileo' else .095),-.211,1.392)],lapel if chair else white)
        M.p=pivot('Hip'+str(s),(s*.12,0,.91),t)
        if chair:
            rod('Thigh',(s*.135,0,.912),(s*.14,-.521,.826),.144,teal)
            rod('Shin',(s*.14,-.52,.89),(s*.14,-.636,.274),.116,M.shell,.129)
            ball('Shoe',(s*.14,-.69,.25),(.134,.179,.1),ink)
        else:
            loft('Trouser',[(.135,.088,.089,s*.185,0),(.48,.099,.111,s*.154,0),(.9,.107,.112,s*.123,0)],M.navy if id in ['newton','bohr'] else ink)
            ball('Shoe',(s*.185,-.054,.099),(.114,.191,.098),ink)
            box('Sole',(s*.185,-.055,.039),(.212,.338,.063),steel,.03)
            if id in ['darwin','galileo','newton']:
                rod('Boot',(s*.18,0,.116),(s*.157,0,.445),.099,coat,.119)
                rod('Trim',(s*.157,0,.435),(s*.157,0,.473),.125,brass)
        M.p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
        ball('Shoulder cap',(s*.295,0,1.43),(.116,.125,.112),coat)
        elbow=Vector((s*.389,-.015,1.148))
        rod('Sleeve',(s*.29,0,1.45),elbow,.11,coat,.09)
        M.p=arm=pivot('Elbow'+str(s),elbow,M.p)
        hand=Vector((.433,-.147,.843) if s>0 else (-.441,-.343,1.335))
        if chair: hand=Vector((s*.23,-.316,1.055))
        ball('Joint',elbow,(.091,.094,.09),coat)
        rod('Sleeve',elbow,elbow.lerp(hand,.82),.094,skin if chair else coat,.078)
        if not chair: rod('Cuff',elbow.lerp(hand,.74),elbow.lerp(hand,.89),.092,white)
        ball('Hand',hand,(.083,.079,.095),skin)
        ball('Thumb',hand+Vector((-s*.062,-.049,.012)),(.034,.038,.056),skin)
        if id=='tesla':
            for j in range(5): rod('Copper',elbow.lerp(hand,.22+j*.11),elbow.lerp(hand,.28+j*.11),.106,brass)
            ball('Arc',hand+Vector((0,-.087,0)),(.052,)*3,cyan)
            if s<0:
                for j in range(3):
                    rod('Bolt',(-.44,-.4,1.38),(-.52+j*.078,-.41,1.54),.014,cyan)
                    rod('Bolt',(-.52+j*.078,-.41,1.54),(-.441+j*.067,-.41,1.65),.012,cyan,.002)
        if id=='darwin':
            M.p=pivot('Paw'+str(s),elbow,arm)
            axis=(hand-elbow).normalized()
            rod('Fur',elbow,hand,.119,orange,.151)
            for j in [.14,.41,.71]:
                rod('Stripe',elbow.lerp(hand,j),elbow.lerp(hand,j+.09),.13+j*.032,ink)
            ball('Paw pad',hand,(.16,.15,.163),orange)
            for j in [-1,0,1]:
                a=hand+Vector((j*.084,-.063,0))+axis*.103
                ball('Toe',a,(.06,.079,.065),orange)
                rod('Claw',a,a+axis*.175+Vector((0,-.071,0)),.04,white,.002)
            M.p=pivot('Wing'+str(s),(s*.21,.13,1.39),body)
            for j in range(7):
                rod('Flight feather',(s*.19,.155,1.35),(s*(1.08-j*.079),.25,1.93-j*.143),.133,green if j%2 else moss,.008)
        if s>0: continue
        if id=='bohr':
            M.p=pivot('Orbit',(-.455,-.346,1.589),arm)
            for j,c in enumerate([cyan,ruby,gold]):
                ring('Shell',(-.455,-.346,1.589),.228,.007,c,(j*1.01,.4,j*.47))
                ball('Electron',(-.455+.226*cos(j*2.09),-.346+.226*sin(j*2.09),1.589),(.049,)*3,c)
            ball('Atom',(-.455,-.346,1.589),(.078,)*3,cyan)
        if id=='newton':
            for j in [-1,1]:ball('Apple',(-.443+j*.048,-.365,1.49),(.111,.128,.137),ruby,j*.26)
            rod('Stem',(-.44,-.35,1.59),(-.409,-.35,1.701),.016,brass)
            ball('Leaf',(-.495,-.35,1.649),(.088,.033,.038),moss,.45)
        if id=='galileo':
            a=Vector((-.295,-.15,1.75));b=Vector((-.665,-.718,1.052))
            for l,h,r,c in [(0,1,.075,brass),(0,.085,.092,ink),(.35,.68,.098,teal),(.68,.99,.13,brass),(.92,1,.158,gold),(1,1.017,.134,ink),(1.017,1.025,.117,plum)]:
                rod('Telescope',a.lerp(b,l),a.lerp(b,h),r,c)
        if id=='schrodinger':
            M.p=pivot('Cat',(-.52,-.345,1.42),arm)
            ball('Kitten',(-.52,-.355,1.584),(.158,.122,.149),ink)
            ball('Body',(-.52,-.35,1.432),(.122,.093,.119),ink)
            for j in [-1,1]:
                rod('Ear',(-.52+j*.096,-.36,1.66),(-.52+j*.134,-.36,1.79),.069,ink,.002)
                ball('Eye',(-.52+j*.063,-.472,1.59),(.031,.015,.041),plum)
            ring('Quantum halo',(-.52,-.354,1.34),.181,.013,plum)
    M.p=pivot('Head',(0,0,1.661),body)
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
    ball('Mouth',(0,-.249,1.765),(.076,.009,.012),rose)
    if id=='newton':
        for side in (-1,1):
            for i in range(5):
                x=side*(.23+i*.047)
                ball('Chestnut',(x,.122,2.054-i*.066),(.156,.189,.334),hair,-side*.32)
                for j in range(3):
                    ball('Curl',(x,-.029,1.982-i*.061-j*.135),(.086,.097,.121),hair if j!=1 else brass,side*.42)
    if id=='darwin':
        ball('Full beard',(0,-.163,1.615),(.235,.144,.209),white)
    if id=='tesla':
        for side in (-1,1):
            rod('Coil core',(side*.31,.15,1.272),(side*.31,.15,1.69),.055,steel)
            for j in range(5):
                ring('Winding',(side*.31,.15,1.402+j*.054),.073,.019,brass)
            ball('Terminal',(side*.31,.15,1.705),(.089,)*3,cyan)
    if id!='galileo':
        ball('Crown',(0,.01,2.202),(.298,.26,.166),hair)
        for i in range(-3,4):
            j=i/3
            ball('Fringe',(j*.077,-.132,2.229-.048*j*j),(.088,.129,.216 if id=='schrodinger' else .154),hair,j*.6 if id=='newton' else -.52)
    for s in [-1,1]:
        if id=='newton':
            for j in range(5):
                ball('Ringlet',(s*(.274+j*.023),.08-j*.051,1.977-j*.072),(.117,.131,.354),hair if j%2==0 else brass,-s*.26)
        if id in ['galileo','tesla','darwin']:
            beard=ink if id=='tesla' else white
            ball('Moustache',(s*.068,-.259,1.786),(.101,.047,.044),beard,s*.21)
            if id!='tesla':
                for j in range(4):
                    rod('Whiskers',(s*(.04+j*.042),-.179,1.748),(s*(.05+j*.056),-.255,1.306+j*.088),.104,beard,.017)
        if id in ['schrodinger','darwin','hawking']:
            ring('Spectacles',(s*.122,-.282,1.91),.109,.022 if id=='schrodinger' else .012,ink,(tau/4,0,0))
            rod('Temple',(s*.231,-.277,1.93),(s*.29,-.014,1.972),.011,ink)
            if id=='schrodinger':ball('Lens',(s*.122,-.282,1.91),(.096,.025,.096),cyan)
        if id=='darwin':
            for j in range(4):
                rod('Mane',(s*.198,0,2.22-j*.054),(s*(.384-j*.016),.19,2.335-j*.104),.086,white,.003)
    if id in ['schrodinger','darwin','hawking']:rod('Bridge',(-.033,-.281,1.915),(.033,-.281,1.915),.013,ink)
    if chair: M.p.rotation_euler.y=.11
    if id=='darwin':
        M.p=pivot('ShellArmor',(0,.14,1.28),body)
        ball('Rim',(0,.145,1.28),(.44,.234,.493),gold)
        ball('Shield',(0,.19,1.28),(.417,.267,.472),moss)
        for j in range(6):
            ball('Scute',(.252*cos(j*tau/6),.364,1.28+.295*sin(j*tau/6)),(.122,.06,.139),lapel)
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(out/(id+'.blend')))
    export(t,id)
    for obj in list(scene.objects):bpy.data.objects.remove(obj,do_unlink=True)
