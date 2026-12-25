"""Archimedes matched to the pre-Archimedes stylized figure & eye style."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import (bpy,Vector,pivot,loft,box,ball,rod,panel,mat,
                         gold,brass,steel,ink,white,skin,rose,export,sin,cos,tau)

crimson=mat('Crimson','cc1639',.12)
deep=mat('Patina','104252',.35)
light=mat('Sea light','47fff5',.1,2)
brow_w=mat('White brow','eef1f5')

root=pivot('archimedes')
M.p=body=pivot('Jacket',(0,0,.93),root)
# Tapered pre-Archimedes torso silhouette
loft('Chiton',[(.56,.32,.19,0,.035),(.92,.29,.188,0,0),(1.12,.23,.15,0,0),
               (1.44,.318,.187,0,0),(1.52,.295,.16,0,0),(1.58,.12,.11,0,0)],white)
rod('Neck',(0,0,1.47),(0,0,1.75),.114,skin)
for z,w,d,h,c in [(.60,.33,.195,.035,gold),(.94,.295,.19,.09,deep),(1.00,.295,.19,.022,gold)]:
    loft('Trim',[(z-h/2,w,d,0,0),(z+h/2,w,d,0,0)],c)
# Flowing crimson mantle + diagonal sash + spiral clasp
loft('Mantle',[(.48,.42,.08,0,.30),(1.32,.36,.10,0,.18),(1.52,.32,.11,0,.08)],crimson)
panel('Sash',[(-.22,-.18,1.52),(.04,-.21,1.02),(.22,-.19,1.12),(-.08,-.17,1.54)],crimson)
box('Buckle',(0,-.21,.96),(.12,.04,.12),gold,.014,.785)
rod('Clasp',(.22,-.17,1.42),(.22,-.23,1.42),.09,gold)

for s in [-1,1]:
    M.p=pivot('Hip'+str(s),(s*.12,0,.91),root)
    loft('Leg',[(.135,.088,.089,s*.185,0),(.48,.099,.111,s*.154,0),(.9,.107,.112,s*.123,0)],deep)
    rod('Greave',(s*.185,0,.135),(s*.165,0,.46),.099,brass,.12)
    ball('Knee',(s*.165,-.062,.45),(.095,.07,.095),gold)
    ball('Shoe',(s*.185,-.054,.099),(.114,.191,.098),deep)
    box('Sole',(s*.185,-.055,.039),(.212,.338,.063),gold,.03)

    M.p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
    ball('Shoulder cap',(s*.295,0,1.43),(.135,.14,.13),crimson if s==1 else gold)
    elbow=Vector((s*.389,-.015,1.148))
    rod('Sleeve',(s*.29,0,1.45),elbow,.11,deep,.09)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    hand=Vector((.433,-.147,.843) if s>0 else (-.441,-.343,1.335))
    ball('Joint',elbow,(.091,.094,.09),brass)
    rod('Cuff',elbow,elbow.lerp(hand,.82),.098,brass,.082)
    ball('Hand',hand,(.088,.082,.098),skin)
    ball('Thumb',hand+Vector((-s*.062,-.049,.012)),(.034,.038,.056),skin)
    if s==1:
        for z,w,h,c in [(1.22,.105,1.82,gold),(1.65,.11,.46,crimson),(.36,.155,.12,brass),(2.12,.175,.16,gold),(1.92,.145,.048,light)]:
            box('Lever',(hand.x+(z-hand.z)*.16,hand.y,z),(w,w,h),c,.014,.18)

# Pre-Archimedes expressive head & eyes
M.p=pivot('Head',(0,0,1.62),body)
ball('Skull',(0,0,1.91),(.26,.235,.28),skin)
for s in [-1,1]:
    ball('Eye',(s*.113,-.226,1.91),(.083,.028,.046),white,-s*.16)
    ball('Iris',(s*.104,-.25,1.917),(.038,.013,.043),ink)
    ball('Catchlight',(s*.104-.009,-.263,1.932),(.011,.006,.011),white)
    ball('Lid',(s*.116,-.247,1.95),(.09,.012,.011),ink,-s*.19)
    panel('Brow',[(s*x,y,z) for x,y,z in [(.026,-.258,1.968),(.058,-.26,2.012),
            (.169,-.22,2.055),(.22,-.18,2.025),(.164,-.226,2.022)]],brow_w)
    ball('Moustache',(s*.068,-.259,1.786),(.101,.047,.044),white,s*.21)
    for j in range(4):
        rod('Whiskers',(s*(.04+j*.042),-.179,1.748),(s*(.05+j*.056),-.255,1.306+j*.088),.104,white,.017)
    for i in range(5):
        ball('Laurel',(s*(.061+i*.078),-.22+i*i*.012,2.106+i*.034),(.044,.038,.102),gold,s*.88)
ball('Nose',(0,-.249,1.848),(.034,.038,.053),skin)
ball('Mouth',(0,-.249,1.765),(.076,.009,.012),rose)
ball('Full beard',(0,-.163,1.615),(.235,.144,.209),white)
ball('Crown',(0,.01,2.202),(.298,.26,.166),white)
for i in range(-3,4):
    j=i/3
    ball('Fringe',(j*.077,-.132,2.229-.048*j*j),(.088,.129,.154),white,-.52)

export(root,'archimedes')
