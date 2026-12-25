"""J. Robert Oppenheimer matched to the pre-Archimedes stylized figure & eye style."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import (bpy,Vector,pivot,loft,box,ball,rod,panel,mat,
                         steel,ink,white,skin,rose,export,sin,cos,tau)

suit=mat('Charcoal suit','1a1a22',.12)
coat=mat('Shadow coat','101016',.15)
shirt=mat('White shirt','f2f2f0',.02)
ember=mat('Trinity orange','ff6a1a',.2,2.6)
core_w=mat('Flash white','fff7eb',.1,3.2)

root=pivot('oppenheimer')
M.p=body=pivot('Jacket',(0,0,.93),root)
loft('Coat',[(.56,.32,.19,0,.035),(.92,.29,.188,0,0),(1.12,.23,.15,0,0),
             (1.44,.318,.187,0,0),(1.52,.295,.16,0,0),(1.58,.12,.11,0,0)],coat)
rod('Neck',(0,0,1.47),(0,0,1.75),.114,skin)
panel('Bib',[(-.122,-.196,1.54),(0,-.2,1.26),(.122,-.196,1.54)],shirt)
rod('Tie',(0,-.214,1.20),(0,-.211,1.49),.042,ember,.023)
for z in [.92,1.01,1.10]: ball('Button',(0,-.19,z),(.023,.015,.023),steel)
for s in [-1,1]:
    panel('Lapels',[(s*x,y,z) for x,y,z in [(.11,-.128,1.59),(.296,-.107,1.5),(.17,-.174,1.44),(.228,-.167,1.39),(.009,-.203,1.082)]],suit)
    panel('Collar',[(s*.115,-.149,1.59),(s*.01,-.221,1.51),(s*.095,-.211,1.392)],shirt)
    M.p=pivot('Hip'+str(s),(s*.12,0,.91),root)
    loft('Trouser',[(.135,.088,.089,s*.185,0),(.48,.099,.111,s*.154,0),(.9,.107,.112,s*.123,0)],suit)
    ball('Shoe',(s*.185,-.054,.099),(.114,.191,.098),ink)
    box('Sole',(s*.185,-.055,.039),(.212,.338,.063),ember,.03)

    M.p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
    ball('Shoulder cap',(s*.295,0,1.43),(.116,.125,.112),coat)
    elbow=Vector((s*.389,-.015,1.148))
    rod('Sleeve',(s*.29,0,1.45),elbow,.11,coat,.09)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    hand=Vector((.433,-.147,.843) if s>0 else (-.441,-.343,1.335))
    ball('Joint',elbow,(.091,.094,.09),coat)
    rod('Sleeve',elbow,elbow.lerp(hand,.82),.094,coat,.078)
    rod('Cuff',elbow.lerp(hand,.74),elbow.lerp(hand,.89),.092,shirt)
    ball('Hand',hand,(.083,.079,.095),skin)
    if s==1:
        ball('CoreOrb',(hand.x,hand.y-.10,hand.z+.20),(.105,.105,.105),ember)
        ball('CoreHeart',(hand.x,hand.y-.10,hand.z+.20),(.052,.052,.052),core_w)
    M.p=body

M.p=pivot('Head',(0,0,1.62),body)
ball('Skull',(0,0,1.91),(.26,.235,.28),skin)
for s in [-1,1]:
    ball('Eye',(s*.113,-.226,1.91),(.083,.028,.046),white,-s*.16)
    ball('Iris',(s*.104,-.25,1.917),(.038,.013,.043),ember)
    ball('Catchlight',(s*.104-.009,-.263,1.932),(.011,.006,.011),white)
    ball('Lid',(s*.116,-.247,1.95),(.09,.012,.011),ink,-s*.19)
    panel('Brow',[(s*x,y,z) for x,y,z in [(.026,-.258,1.968),(.058,-.26,2.012),
            (.169,-.22,2.055),(.22,-.18,2.025),(.164,-.226,2.022)]],ink)
ball('Nose',(0,-.249,1.848),(.034,.038,.053),skin)
ball('Mouth',(0,-.249,1.765),(.076,.009,.012),rose)
# Iconic wide-brim black fedora
loft('HatBrim',[(2.05,.44,.42,0,0),(2.09,.44,.42,0,0)],coat)
loft('HatCrown',[(2.08,.26,.25,0,0),(2.27,.23,.22,0,0),(2.30,.21,.20,0,0)],coat)
loft('HatBand',[(2.09,.27,.26,0,0),(2.14,.27,.26,0,0)],ember)

M.p=rings=pivot('Neutrons',(0,0,1.35),root)
for i in range(6):
    a=i*tau/6
    ball(f'Neutron{i}',(.56*cos(a),.56*sin(a),1.38+.08*sin(a*2)),(.048,.048,.048),ember if i%2 else core_w)

export(root,'oppenheimer')
