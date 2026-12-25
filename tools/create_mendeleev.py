"""Dmitri Mendeleev matched to the pre-Archimedes stylized figure & eye style."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import (bpy,Vector,pivot,loft,box,ball,rod,panel,mat,
                         gold,steel,ink,white,skin,rose,export,sin,cos,tau)

def ring(name,loc,r,w,color,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=36,minor_segments=8,location=loc,rotation=rotation)
    return M.finish(bpy.context.object,name,color,smooth=True)

coat=mat('Deep navy coat','13223b',.12)
emerald=mat('Emerald','0fd68a',.22,.7)
emerald_dark=mat('Deep emerald','0a6e4c',.28)
platinum=mat('Platinum','e8eff5',.72)
silver_hair=mat('Silver hair','eef2f7')
fire_glow=mat('Fire card','ff6a2b',.15,2.2)
ice_glow=mat('Ice card','4de6ff',.15,2.2)
volt_glow=mat('Volt card','ffe24d',.15,2.2)

root=pivot('mendeleev')
M.p=body=pivot('Jacket',(0,0,.93),root)
loft('Coat',[(.52,.33,.20,0,.035),(.92,.29,.188,0,0),(1.12,.23,.15,0,0),
             (1.44,.318,.187,0,0),(1.52,.295,.16,0,0),(1.58,.12,.11,0,0)],coat)
rod('Neck',(0,0,1.47),(0,0,1.75),.114,skin)
panel('Shirt',[(-.16,-.18,1.53),(0,-.19,1.02),(.16,-.18,1.53)],emerald_dark)
for z in [.92,1.01,1.10]: ball('Button',(0,-.19,z),(.023,.015,.023),platinum)
loft('Belt',[(.92,.295,.19,0,0),(1.00,.295,.19,0,0)],platinum)
box('Buckle',(0,-.20,.96),(.10,.035,.09),emerald,.012,.785)
for s in [-1,1]:
    panel('Lapels',[(s*x,y,z) for x,y,z in [(.11,-.128,1.59),(.296,-.107,1.5),(.17,-.174,1.44),(.228,-.167,1.39),(.009,-.203,1.082)]],platinum)
    panel('Collar',[(s*.115,-.149,1.59),(s*.01,-.221,1.51),(s*.15,-.211,1.392)],emerald)
    M.p=pivot('Hip'+str(s),(s*.12,0,.91),root)
    loft('Trouser',[(.135,.088,.089,s*.185,0),(.48,.099,.111,s*.154,0),(.9,.107,.112,s*.123,0)],ink)
    ball('Shoe',(s*.185,-.054,.099),(.114,.191,.098),ink)
    box('Sole',(s*.185,-.055,.039),(.212,.338,.063),platinum,.03)

    M.p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
    ball('Shoulder cap',(s*.295,0,1.43),(.116,.125,.112),coat)
    elbow=Vector((s*.389,-.015,1.148))
    rod('Sleeve',(s*.29,0,1.45),elbow,.11,coat,.09)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    hand=Vector((.433,-.147,.843) if s>0 else (-.441,-.343,1.335))
    ball('Joint',elbow,(.091,.094,.09),coat)
    rod('Sleeve',elbow,elbow.lerp(hand,.82),.094,coat,.078)
    rod('Cuff',elbow.lerp(hand,.74),elbow.lerp(hand,.89),.092,platinum)
    ball('Hand',hand,(.083,.079,.095),skin)
    ball('Thumb',hand+Vector((-s*.062,-.049,.012)),(.034,.038,.056),skin)
    if s==1:
        box('CastCard',(hand.x+.02,hand.y-.10,hand.z+.20),(.16,.018,.24),emerald,.008,-.28)
        box('CastBorder',(hand.x+.02,hand.y-.102,hand.z+.20),(.12,.022,.18),platinum,.006,-.28)
    M.p=body

# Pre-Archimedes expressive head, eyes & real torus spectacles
M.p=pivot('Head',(0,0,1.62),body)
ball('Skull',(0,0,1.91),(.26,.235,.28),skin)
for s in [-1,1]:
    ball('Eye',(s*.113,-.226,1.91),(.083,.028,.046),white,-s*.16)
    ball('Iris',(s*.104,-.25,1.917),(.038,.013,.043),ink)
    ball('Catchlight',(s*.104-.009,-.263,1.932),(.011,.006,.011),white)
    ball('Lid',(s*.116,-.247,1.95),(.09,.012,.011),ink,-s*.19)
    panel('Brow',[(s*x,y,z) for x,y,z in [(.026,-.258,1.968),(.058,-.26,2.012),
            (.169,-.22,2.055),(.22,-.18,2.025),(.164,-.226,2.022)]],silver_hair)
    ring('Spectacles',(s*.122,-.282,1.91),.109,.012,platinum,(tau/4,0,0))
    rod('Temple',(s*.231,-.277,1.93),(s*.29,-.014,1.972),.011,platinum)
    ball('Moustache',(s*.068,-.259,1.786),(.101,.047,.044),silver_hair,s*.21)
    for j in range(4):
        rod('Whiskers',(s*(.04+j*.042),-.179,1.748),(s*(.05+j*.056),-.255,1.26+j*.088),.104,silver_hair,.017)
    for j in range(4):
        rod('Mane',(s*.198,0,2.22-j*.054),(s*(.36-j*.016),.19,2.28-j*.16),.09,silver_hair,.012)
rod('Bridge',(-.033,-.281,1.915),(.033,-.281,1.915),.013,platinum)
ball('Nose',(0,-.249,1.848),(.034,.038,.053),skin)
ball('Mouth',(0,-.249,1.765),(.076,.009,.012),rose)
ball('Full beard',(0,-.163,1.59),(.235,.144,.225),silver_hair)
ball('Crown',(0,.01,2.202),(.298,.26,.166),silver_hair)
for i in range(-3,4):
    j=i/3
    ball('Fringe',(j*.077,-.132,2.229-.048*j*j),(.088,.129,.154),silver_hair,-.52)

# Floating periodic element cards orbiting the wizard
M.p=cards=pivot('Cards',(0,0,1.35),root)
for idx,(ang,rad,dz,tilt,c_mat) in enumerate([
    (0,.66,0,.18,fire_glow),(2.09,.66,.16,0,ice_glow),(4.19,.66,-.14,-.18,volt_glow),(1.05,.72,.26,.22,emerald)
]):
    cx,cy,cz=rad*cos(ang),rad*sin(ang),1.38+dz
    M.p=pivot(f'Card{idx}',(cx,cy,cz),cards)
    box(f'CardPlate{idx}',(cx,cy,cz),(.21,.02,.30),platinum,.01,tilt)
    box(f'CardFace{idx}',(cx,cy,cz),(.16,.026,.24),c_mat,.008,tilt)

export(root,'mendeleev')
