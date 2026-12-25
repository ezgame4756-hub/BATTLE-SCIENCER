"""Quantum uncertainty assassin Werner Heisenberg."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import pivot,loft,box,ball,rod,mat,ink,white,export,sin,cos,tau

obsidian=mat('Obsidian','181626',.25)
chalk=mat('Chalk grey','d8d8e6',.1)
violet=mat('Neon violet','b84dff',.2,2.6)
violet_soft=mat('Violet mist','e2b3ff',.1,1.6)
hair_m=mat('Blonde silver','c9c4b8',0)
skin_m=mat('Skin','e8c4a8',0)

root=pivot('heisenberg')
M.p=body=pivot('Jacket',(0,0,.93),root)
# Sleek monochrome asymmetric assassin trench
loft('Coat',[(.34,.40,.28,0,.02),(.66,.34,.25,0,.01),(.98,.27,.20,0,0),(1.39,.38,.24,0,0),(1.55,.27,.16,0,0)],obsidian)
loft('Inner',[(.60,.22,.22,0,-.06),(1.00,.21,.21,0,-.05),(1.40,.24,.22,0,-.05)],chalk)
box('Scarf',(0,-.18,1.48),(.30,.12,.14),violet,.03,.12)
box('ScarfTail',(.16,-.22,1.18),(.11,.03,.46),violet,.012,-.18)
for s in [-1,1]:
    box('Stripe',(s*.22,-.18,1.02),(.04,.03,.66),violet_soft,.006,s*.08)
loft('Belt',[(.93,.29,.22,0,0),(1.00,.29,.22,0,0)],chalk)
box('Buckle',(0,-.23,.965),(.11,.04,.09),violet,.01,.785)

for s in [-1,1]:
    x=s*.17
    M.p=pivot('Hip'+str(s),(x,0,.87),root)
    rod('Leg',(x,0,.14),(x,0,.72),.086,obsidian,.11)
    box('Boot',(x,-.06,.10),(.21,.35,.17),obsidian,.05)
    box('Sole',(x,-.062,.04),(.22,.36,.045),violet,.02)
    M.p=pivot('Shoulder'+str(s),(s*.34,0,1.40),body)
    ball('ShoulderCap',(s*.36,0,1.40),(.155,.17,.145),obsidian)
    elbow=(s*.48,0,1.09)
    rod('Upper arm',(s*.35,0,1.39),elbow,.12,obsidian,.092)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    grip=(s*.56,-.30,1.05 if s==1 else .98)
    rod('Forearm',elbow,grip,.11,chalk,.095)
    ball('Hand',grip,(.095,.095,.10),obsidian)
    # Dual glowing phase blades
    box('Blade',(grip[0],-.48,grip[2]),(.038,.44,.075),violet,.008,.12*s)
    box('BladeCore',(grip[0],-.48,grip[2]),(.016,.38,.032),white,.004,.12*s)

M.p=pivot('Head',(0,0,1.59),body)
ball('Skull',(0,0,1.93),(.30,.28,.34),skin_m)
ball('Nose',(0,-.285,1.89),(.048,.06,.085),skin_m)
for s in [-1,1]:
    ball('Eye',(s*.11,-.275,1.935),(.062,.024,.03),violet)
    ball('Brow',(s*.115,-.27,2.005),(.115,.04,.034),hair_m,-s*.24)
for i in range(11):
    a=(i-5)*.26
    ball('Hair',(.25*sin(a),.08+.20*cos(a),2.14+.04*cos(a)),(.12,.12,.14),hair_m,a)
ball('HairBack',(0,.20,1.96),(.26,.15,.22),hair_m)

# Floating uncertainty ghost rings behind body
M.p=ghost=pivot('GhostRings',(0,.10,1.25),root)
for i,(rad,z,tilt,c_mat) in enumerate([(.58,1.15,.35,violet),(.46,1.42,-.4,chalk)]):
    for j in range(12):
        a=j*tau/12
        box(f'Phase{i}_{j}',(rad*cos(a),.18+rad*.4*sin(a),z+.08*sin(a)),(.08,.025,.025),c_mat,.004,a)

export(root,'heisenberg')
