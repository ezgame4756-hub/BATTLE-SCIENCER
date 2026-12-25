"""Werner Heisenberg matched to the pre-Archimedes stylized figure & eye style."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import (bpy,Vector,pivot,loft,box,ball,rod,panel,mat,
                         steel,ink,white,skin,rose,export,sin,cos,tau)

def ring(name,loc,r,w,color,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,major_segments=36,minor_segments=8,location=loc,rotation=rotation)
    return M.finish(bpy.context.object,name,color,smooth=True)

obsidian=mat('Obsidian','1b1929',.2)
chalk=mat('Chalk grey','e0e0ec',.1)
violet=mat('Neon violet','b84dff',.2,2.4)
hair_m=mat('Silver blonde','d6d2c8')

root=pivot('heisenberg')
M.p=body=pivot('Jacket',(0,0,.93),root)
loft('Coat',[(.56,.32,.19,0,.035),(.92,.29,.188,0,0),(1.12,.23,.15,0,0),
             (1.44,.318,.187,0,0),(1.52,.295,.16,0,0),(1.58,.12,.11,0,0)],obsidian)
rod('Neck',(0,0,1.47),(0,0,1.75),.114,skin)
panel('Shirt',[(-.16,-.18,1.53),(0,-.19,1.02),(.16,-.18,1.53)],chalk)
for z in [.92,1.01,1.10]: ball('Button',(0,-.19,z),(.023,.015,.023),violet)
box('Scarf',(0,-.17,1.48),(.28,.11,.13),violet,.03,.12)
box('ScarfTail',(.16,-.21,1.16),(.10,.03,.44),violet,.012,-.18)
for s in [-1,1]:
    panel('Lapels',[(s*x,y,z) for x,y,z in [(.11,-.128,1.59),(.296,-.107,1.5),(.17,-.174,1.44),(.228,-.167,1.39),(.009,-.203,1.082)]],chalk)
    M.p=pivot('Hip'+str(s),(s*.12,0,.91),root)
    loft('Trouser',[(.135,.088,.089,s*.185,0),(.48,.099,.111,s*.154,0),(.9,.107,.112,s*.123,0)],obsidian)
    ball('Shoe',(s*.185,-.054,.099),(.114,.191,.098),obsidian)
    box('Sole',(s*.185,-.055,.039),(.212,.338,.063),violet,.03)

    M.p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
    ball('Shoulder cap',(s*.295,0,1.43),(.116,.125,.112),obsidian)
    elbow=Vector((s*.389,-.015,1.148))
    rod('Sleeve',(s*.29,0,1.45),elbow,.11,obsidian,.09)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    hand=Vector((.433,-.147,.843) if s>0 else (-.441,-.343,1.335))
    ball('Joint',elbow,(.091,.094,.09),obsidian)
    rod('Sleeve',elbow,elbow.lerp(hand,.82),.094,obsidian,.078)
    rod('Cuff',elbow.lerp(hand,.74),elbow.lerp(hand,.89),.092,chalk)
    ball('Hand',hand,(.083,.079,.095),obsidian)
    box('Blade',(hand.x,hand.y-.22,hand.z),(.036,.42,.068),violet,.008,.12*s)
    box('BladeCore',(hand.x,hand.y-.22,hand.z),(.015,.36,.028),white,.004,.12*s)
    M.p=body

M.p=pivot('Head',(0,0,1.62),body)
ball('Skull',(0,0,1.91),(.26,.235,.28),skin)
for s in [-1,1]:
    ball('Eye',(s*.113,-.226,1.91),(.083,.028,.046),white,-s*.16)
    ball('Iris',(s*.104,-.25,1.917),(.038,.013,.043),violet)
    ball('Catchlight',(s*.104-.009,-.263,1.932),(.011,.006,.011),white)
    ball('Lid',(s*.116,-.247,1.95),(.09,.012,.011),ink,-s*.19)
    panel('Brow',[(s*x,y,z) for x,y,z in [(.026,-.258,1.968),(.058,-.26,2.012),
            (.169,-.22,2.055),(.22,-.18,2.025),(.164,-.226,2.022)]],ink)
    ring('Spectacles',(s*.122,-.282,1.91),.109,.012,chalk,(tau/4,0,0))
    rod('Temple',(s*.231,-.277,1.93),(s*.29,-.014,1.972),.011,chalk)
rod('Bridge',(-.033,-.281,1.915),(.033,-.281,1.915),.013,chalk)
ball('Nose',(0,-.249,1.848),(.034,.038,.053),skin)
ball('Mouth',(0,-.249,1.765),(.076,.009,.012),rose)
ball('Crown',(0,.01,2.202),(.298,.26,.166),hair_m)
for i in range(-3,4):
    j=i/3
    ball('Fringe',(j*.077,-.132,2.229-.048*j*j),(.088,.129,.164),hair_m,-.52)

M.p=ghost=pivot('GhostRings',(0,.10,1.25),root)
ring('PhaseA',(0,.12,1.18),.56,.022,violet,(.35,0,0))
ring('PhaseB',(0,.12,1.42),.44,.018,chalk,(-.42,0,0))

export(root,'heisenberg')
