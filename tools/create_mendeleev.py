"""Elemental periodic-table wizard Dmitri Mendeleev."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import pivot,loft,box,ball,rod,mat,ink,white,export,sin,cos,tau

coat=mat('Deep navy coat','13223b',.12)
coat_hi=mat('Royal trim','20385c',.2)
emerald=mat('Emerald','0fd68a',.25,.8)
emerald_dark=mat('Deep emerald','0a6e4c',.3)
platinum=mat('Platinum','e8eff5',.78)
silver_hair=mat('Silver hair','eef2f7',.08)
skin_m=mat('Skin','e4b493',0)
fire_glow=mat('Fire card','ff6a2b',.15,2.4)
ice_glow=mat('Ice card','4de6ff',.15,2.4)
volt_glow=mat('Volt card','ffe24d',.15,2.4)

root=pivot('mendeleev')
M.p=body=pivot('Jacket',(0,0,.93),root)
# Long layered navy wizard coat with flared hem
loft('Coat',[(.26,.48,.35,0,.02),(.62,.39,.29,0,.01),(.96,.29,.22,0,0),(1.38,.40,.25,0,0),(1.55,.28,.17,0,0)],coat)
# Open coat front inner vest in deep emerald
loft('Vest',[(.52,.22,.23,0,-.06),(.96,.21,.22,0,-.05),(1.38,.24,.23,0,-.05),(1.53,.19,.16,0,-.03)],emerald_dark)
# Platinum vertical lapels & waist belt
for s in [-1,1]:
    box('Lapel',(s*.13,-.22,1.22),(.075,.045,.58),platinum,.012,s*.16)
    box('HemTrim',(s*.28,-.22,.32),(.16,.06,.055),platinum,.01)
    for z in [.92,1.12,1.32]:
        ball('Button',(s*.16,-.245,z),(.028,.018,.028),platinum)
loft('Belt',[(.92,.31,.24,0,0),(1.00,.31,.24,0,0)],platinum)
box('Buckle',(0,-.245,.96),(.13,.045,.11),emerald,.015,.785)
# High dramatic emerald-lined collar
loft('Collar',[(1.48,.29,.22,0,.02),(1.65,.34,.25,0,.05)],coat_hi)
loft('CollarRim',[(1.63,.35,.26,0,.05),(1.68,.35,.26,0,.05)],platinum)

for s in [-1,1]:
    x=s*.17
    M.p=pivot('Hip'+str(s),(x,0,.87),root)
    rod('Leg',(x,0,.14),(x,0,.72),.092,ink,.118)
    box('Boot',(x,-.06,.10),(.23,.37,.18),ink,.055)
    box('Sole',(x,-.062,.042),(.24,.38,.055),platinum,.025)
    M.p=pivot('Shoulder'+str(s),(s*.36,0,1.40),body)
    ball('ShoulderCap',(s*.38,0,1.40),(.175,.195,.165),coat_hi)
    box('Epaulet',(s*.38,0,1.51),(.17,.11,.04),platinum,.012,s*.22)
    elbow=(s*.50,0,1.10)
    rod('Upper arm',(s*.37,0,1.39),elbow,.135,coat,.102)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    grip=(s*.58,-.30,1.06 if s==1 else .98)
    rod('Forearm',elbow,grip,.13,coat,.112)
    rod('Cuff',tuple(a*.25+b*.75 for a,b in zip(elbow,grip)),grip,.132,platinum,.124)
    ball('Hand',grip,(.105,.105,.11),skin_m)
    if s==1:
        # Floating small elemental card right above the casting hand
        box('CastCard',(grip[0]+.02,-.38,grip[2]+.22),(.18,.018,.26),emerald,.008,-.28)
        box('CastBorder',(grip[0]+.02,-.382,grip[2]+.22),(.13,.022,.20),platinum,.006,-.28)

M.p=pivot('Head',(0,0,1.58),body)
ball('Skull',(0,0,1.93),(.31,.29,.35),skin_m)
ball('Nose',(0,-.295,1.89),(.052,.065,.092),skin_m)
# Glasses (platinum round rims) + expressive brows/eyes
for s in [-1,1]:
    ball('Eye',(s*.115,-.285,1.935),(.058,.022,.03),ink)
    ball('EyeShine',(s*.115,-.302,1.945),(.02,.01,.015),emerald)
    ball('Brow',(s*.12,-.28,2.01),(.125,.045,.04),silver_hair,-s*.18)
    rod('RimL',(s*.115,-.302,1.935),(s*.115,-.315,1.935),.075,platinum)
    rod('Whisker',(s*.02,-.28,1.80),(s*.18,-.29,1.74),.055,silver_hair,.028)
# Long sweeping white wizard hair (back & sides)
for i in range(13):
    a=(i-6)*.22
    ball('HairTop',(.26*sin(a),.10+.21*cos(a),2.14+.04*cos(a)),(.125,.12,.15),silver_hair,a)
for s in [-1,1]:
    for i in range(4):
        ball('HairSide',(s*(.28+.02*i),.08+.06*i,1.92-i*.15),(.115,.12,.19),silver_hair,s*.18)
for i in range(5):
    ball('HairBack',((i-2)*.10,.25,1.68-abs(i-2)*.04),(.12,.11,.28),silver_hair)
# Iconic long majestic Mendeleev white beard
for i in range(5):
    z=1.74-i*.125
    w=.20-i*.028
    ball('Beard',(0,-.245+i*.012,z),(w,.125-i*.012,.135),silver_hair)
for s in [-1,1]:
    for i in range(3):
        ball('BeardSide',(s*(.10-i*.018),-.225,1.71-i*.11),(.085,.095,.14),silver_hair,-s*.22)

# Floating periodic element cards orbiting the wizard (separate pivot for animation)
M.p=cards=pivot('Cards',(0,0,1.35),root)
card_specs=[
    (0,.68,0,.18,fire_glow),      # Fire (front-right)
    (2.09,.68,.16,0,ice_glow),    # Ice (back-left)
    (4.19,.68,-.14,-.18,volt_glow), # Volt (back-right)
    (1.05,.74,.28,.22,emerald),   # Emerald master card
]
for idx,(ang,rad,dz,tilt,c_mat) in enumerate(card_specs):
    cx,cy,cz=rad*cos(ang),rad*sin(ang),1.38+dz
    M.p=pivot(f'Card{idx}',(cx,cy,cz),cards)
    box(f'CardPlate{idx}',(cx,cy,cz),(.22,.022,.32),platinum,.01,tilt)
    box(f'CardFace{idx}',(cx,cy,cz),(.17,.028,.26),c_mat,.008,tilt)

export(root,'mendeleev')
