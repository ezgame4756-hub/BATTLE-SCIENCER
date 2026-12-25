"""Microbiology healer Louis Pasteur."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import pivot,loft,box,ball,rod,mat,ink,white,export,sin,cos,tau

labcoat=mat('Crisp white','f4fffc',.05)
mint=mat('Fresh mint','34f5c5',.18,1.4)
mint_dark=mat('Teal medic','147d6b',.25)
silver=mat('Silver','dce8e6',.7)
serum_a=mat('Serum gold','ffd85e',.15,1.8)
serum_b=mat('Serum sky','6be8ff',.15,1.8)
hair_m=mat('Brown grey','6e635a',0)
skin_m=mat('Skin','e8ba98',0)

root=pivot('pasteur')
M.p=body=pivot('Jacket',(0,0,.93),root)
loft('LabCoat',[(.32,.43,.31,0,.01),(.66,.36,.27,0,0),(.96,.29,.22,0,0),(1.38,.40,.25,0,0),(1.55,.28,.17,0,0)],labcoat)
loft('Tunic',[(.54,.23,.23,0,-.06),(.96,.22,.22,0,-.05),(1.38,.24,.22,0,-.05)],mint_dark)
for s in [-1,1]:
    box('Lapel',(s*.13,-.22,1.22),(.07,.04,.55),mint,.01,s*.16)
loft('Belt',[(.92,.31,.24,0,0),(1.00,.31,.24,0,0)],mint_dark)
box('CrossH',(0,-.245,1.22),(.16,.03,.05),mint,.008)
box('CrossV',(0,-.245,1.22),(.05,.03,.16),mint,.008)
# Healing apparatus backpack with glowing multi-color vials
box('Pack',(0,.30,1.18),(.38,.18,.48),silver,.03)
for idx,(ox,c_mat) in enumerate([(-.11,mint),(0,serum_a),(.11,serum_b)]):
    rod(f'Vial{idx}',(ox,.35,1.02),(ox,.35,1.38),.048,c_mat)
    rod(f'Cap{idx}',(ox,.35,1.38),(ox,.35,1.43),.054,silver)

for s in [-1,1]:
    x=s*.17
    M.p=pivot('Hip'+str(s),(x,0,.87),root)
    rod('Leg',(x,0,.14),(x,0,.72),.092,mint_dark,.118)
    box('Boot',(x,-.06,.10),(.23,.36,.18),ink,.05)
    box('Sole',(x,-.062,.04),(.24,.37,.048),mint,.02)
    M.p=pivot('Shoulder'+str(s),(s*.35,0,1.40),body)
    ball('ShoulderCap',(s*.37,0,1.40),(.165,.185,.155),labcoat)
    elbow=(s*.49,0,1.10)
    rod('Upper arm',(s*.36,0,1.39),elbow,.128,labcoat,.10)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    grip=(s*.57,-.30,1.06 if s==1 else .98)
    rod('Forearm',elbow,grip,.12,labcoat,.104)
    ball('Hand',grip,(.10,.10,.105),skin_m)
    if s==1:
        # Glowing glass flask of life held forward
        ball('FlaskBody',(grip[0],-.40,grip[2]+.10),(.115,.115,.125),mint)
        rod('FlaskNeck',(grip[0],-.40,grip[2]+.20),(grip[0],-.40,grip[2]+.30),.042,silver)

M.p=pivot('Head',(0,0,1.58),body)
ball('Skull',(0,0,1.93),(.31,.29,.35),skin_m)
ball('Nose',(0,-.29,1.89),(.05,.065,.09),skin_m)
for s in [-1,1]:
    ball('Eye',(s*.115,-.28,1.935),(.052,.022,.028),ink)
    ball('Brow',(s*.12,-.275,2.01),(.12,.04,.035),hair_m,-s*.15)
    rod('Mustache',(s*.02,-.285,1.80),(s*.14,-.29,1.76),.045,hair_m,.022)
# Classic neat beard and short hair
for i in range(3):
    ball('Beard',(0,-.245,1.73-i*.08),(.16-i*.03,.10,.095),hair_m)
for i in range(11):
    a=(i-5)*.26
    ball('Hair',(.25*sin(a),.08+.20*cos(a),2.14+.04*cos(a)),(.12,.12,.13),hair_m,a)
ball('CapTop',(0,.02,2.22),(.27,.24,.09),labcoat)
box('CapCross',(0,-.20,2.23),(.10,.03,.03),mint,.005)
box('CapCrossV',(0,-.20,2.23),(.03,.03,.10),mint,.005)

export(root,'pasteur')
