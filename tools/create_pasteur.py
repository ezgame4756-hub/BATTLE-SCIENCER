"""Louis Pasteur matched to the pre-Archimedes stylized figure & eye style."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import (bpy,Vector,pivot,loft,box,ball,rod,panel,mat,
                         gold,steel,ink,white,skin,rose,export,sin,cos,tau)

labcoat=mat('Crisp white','f4fffc',.05)
mint=mat('Fresh mint','34f5c5',.18,1.2)
mint_dark=mat('Teal medic','147d6b',.25)
silver=mat('Silver','dce8e6',.7)
serum_a=mat('Serum gold','ffd85e',.15,1.8)
serum_b=mat('Serum sky','6be8ff',.15,1.8)
hair_m=mat('Brown grey','6e635a')

root=pivot('pasteur')
M.p=body=pivot('Jacket',(0,0,.93),root)
loft('Coat',[(.56,.32,.19,0,.035),(.92,.29,.188,0,0),(1.12,.23,.15,0,0),
             (1.44,.318,.187,0,0),(1.52,.295,.16,0,0),(1.58,.12,.11,0,0)],labcoat)
rod('Neck',(0,0,1.47),(0,0,1.75),.114,skin)
panel('Shirt',[(-.16,-.18,1.53),(0,-.19,1.02),(.16,-.18,1.53)],mint_dark)
for z in [.92,1.01,1.10]: ball('Button',(0,-.19,z),(.023,.015,.023),mint)
box('CrossH',(0,-.21,1.26),(.14,.025,.045),mint,.006)
box('CrossV',(0,-.21,1.26),(.045,.025,.14),mint,.006)
box('Pack',(0,.26,1.20),(.36,.16,.44),silver,.03)
for idx,(ox,c_mat) in enumerate([(-.10,mint),(0,serum_a),(.10,serum_b)]):
    rod(f'Vial{idx}',(ox,.31,1.05),(ox,.31,1.38),.044,c_mat)
    rod(f'Cap{idx}',(ox,.31,1.38),(ox,.31,1.43),.05,silver)

for s in [-1,1]:
    panel('Lapels',[(s*x,y,z) for x,y,z in [(.11,-.128,1.59),(.296,-.107,1.5),(.17,-.174,1.44),(.228,-.167,1.39),(.009,-.203,1.082)]],mint)
    panel('Collar',[(s*.115,-.149,1.59),(s*.01,-.221,1.51),(s*.12,-.211,1.392)],white)
    M.p=pivot('Hip'+str(s),(s*.12,0,.91),root)
    loft('Trouser',[(.135,.088,.089,s*.185,0),(.48,.099,.111,s*.154,0),(.9,.107,.112,s*.123,0)],mint_dark)
    ball('Shoe',(s*.185,-.054,.099),(.114,.191,.098),ink)
    box('Sole',(s*.185,-.055,.039),(.212,.338,.063),mint,.03)

    M.p=pivot('Shoulder'+str(s),(s*.29,0,1.435),body)
    ball('Shoulder cap',(s*.295,0,1.43),(.116,.125,.112),labcoat)
    elbow=Vector((s*.389,-.015,1.148))
    rod('Sleeve',(s*.29,0,1.45),elbow,.11,labcoat,.09)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    hand=Vector((.433,-.147,.843) if s>0 else (-.441,-.343,1.335))
    ball('Joint',elbow,(.091,.094,.09),labcoat)
    rod('Sleeve',elbow,elbow.lerp(hand,.82),.094,labcoat,.078)
    rod('Cuff',elbow.lerp(hand,.74),elbow.lerp(hand,.89),.092,mint)
    ball('Hand',hand,(.083,.079,.095),skin)
    if s==1:
        ball('FlaskBody',(hand.x,hand.y-.10,hand.z+.10),(.11,.11,.12),mint)
        rod('FlaskNeck',(hand.x,hand.y-.10,hand.z+.19),(hand.x,hand.y-.10,hand.z+.28),.04,silver)
    M.p=body

M.p=pivot('Head',(0,0,1.62),body)
ball('Skull',(0,0,1.91),(.26,.235,.28),skin)
for s in [-1,1]:
    ball('Eye',(s*.113,-.226,1.91),(.083,.028,.046),white,-s*.16)
    ball('Iris',(s*.104,-.25,1.917),(.038,.013,.043),ink)
    ball('Catchlight',(s*.104-.009,-.263,1.932),(.011,.006,.011),white)
    ball('Lid',(s*.116,-.247,1.95),(.09,.012,.011),ink,-s*.19)
    panel('Brow',[(s*x,y,z) for x,y,z in [(.026,-.258,1.968),(.058,-.26,2.012),
            (.169,-.22,2.055),(.22,-.18,2.025),(.164,-.226,2.022)]],hair_m)
    ball('Moustache',(s*.068,-.259,1.786),(.092,.042,.038),hair_m,s*.21)
ball('Nose',(0,-.249,1.848),(.034,.038,.053),skin)
ball('Mouth',(0,-.249,1.765),(.076,.009,.012),rose)
ball('Full beard',(0,-.163,1.64),(.205,.12,.15),hair_m)
ball('Crown',(0,.01,2.202),(.298,.26,.166),hair_m)
for i in range(-3,4):
    j=i/3
    ball('Fringe',(j*.077,-.132,2.229-.048*j*j),(.088,.129,.144),hair_m,-.52)

export(root,'pasteur')
