"""Nuclear physicist J. Robert Oppenheimer."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import pivot,loft,box,ball,rod,mat,ink,white,export,sin,cos,tau

suit=mat('Charcoal suit','16161d',.12)
coat=mat('Shadow coat','0e0e14',.15)
shirt=mat('White shirt','f2f2f0',.02)
ember=mat('Trinity orange','ff6a1a',.2,2.8)
core_w=mat('Flash white','fff7eb',.1,3.2)
skin_m=mat('Pale skin','dfc0a6',0)

root=pivot('oppenheimer')
M.p=body=pivot('Jacket',(0,0,.93),root)
# Dramatic tailored black overcoat and suit
loft('Overcoat',[(.30,.44,.32,0,.02),(.64,.36,.27,0,.01),(.96,.29,.22,0,0),(1.38,.39,.25,0,0),(1.55,.28,.17,0,0)],coat)
loft('SuitVest',[(.56,.22,.23,0,-.06),(.98,.21,.22,0,-.05),(1.40,.23,.22,0,-.05)],suit)
box('ShirtFront',(0,-.225,1.34),(.14,.03,.32),shirt,.005)
box('Tie',(0,-.242,1.26),(.045,.02,.32),ember,.004)
for s in [-1,1]:
    box('Lapel',(s*.12,-.22,1.25),(.068,.04,.50),suit,.01,s*.16)
loft('Belt',[(.92,.30,.23,0,0),(1.00,.30,.23,0,0)],ink)

for s in [-1,1]:
    x=s*.17
    M.p=pivot('Hip'+str(s),(x,0,.87),root)
    rod('Leg',(x,0,.14),(x,0,.72),.088,suit,.114)
    box('Boot',(x,-.06,.10),(.22,.36,.17),ink,.05)
    box('Sole',(x,-.062,.04),(.23,.37,.045),ember,.02)
    M.p=pivot('Shoulder'+str(s),(s*.35,0,1.40),body)
    ball('ShoulderCap',(s*.37,0,1.40),(.165,.185,.155),coat)
    elbow=(s*.49,0,1.10)
    rod('Upper arm',(s*.36,0,1.39),elbow,.125,coat,.095)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    grip=(s*.57,-.30,1.06 if s==1 else .98)
    rod('Forearm',elbow,grip,.118,coat,.10)
    ball('Hand',grip,(.098,.098,.10),skin_m)
    if s==1:
        # Floating miniature glowing critical core orb above hand
        ball('CoreOrb',(grip[0],-.39,grip[2]+.22),(.11,.11,.11),ember)
        ball('CoreHeart',(grip[0],-.39,grip[2]+.22),(.055,.055,.055),core_w)

M.p=pivot('Head',(0,0,1.59),body)
ball('Skull',(0,0,1.93),(.29,.27,.34),skin_m)
ball('ShadowFace',(0,-.09,1.94),(.26,.22,.19),ink)
ball('Nose',(0,-.275,1.88),(.046,.06,.085),skin_m)
for s in [-1,1]:
    ball('Eye',(s*.105,-.27,1.92),(.058,.024,.026),ember)
# Iconic wide-brim black pork-pie / fedora hat
loft('HatBrim',[(2.08,.48,.46,0,0),(2.12,.48,.46,0,0)],coat)
loft('HatCrown',[(2.11,.29,.28,0,0),(2.30,.26,.25,0,0),(2.33,.24,.23,0,0)],coat)
loft('HatBand',[(2.12,.30,.29,0,0),(2.17,.30,.29,0,0)],ember)

# Orbiting neutron ring around the core/shoulders
M.p=rings=pivot('Neutrons',(0,0,1.35),root)
for i in range(6):
    a=i*tau/6
    ball(f'Neutron{i}',(.58*cos(a),.58*sin(a),1.38+.08*sin(a*2)),(.05,.05,.05),ember if i%2 else core_w)

export(root,'oppenheimer')
