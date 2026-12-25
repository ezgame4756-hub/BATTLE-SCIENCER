"""Articulated bronze guardian of Syracuse."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import model_parts as M
from model_parts import pivot,loft,box,ball,rod,mat,gold,brass,ink,white,export,sin,cos,tau

crimson=mat('Crimson','cc1639',.12)
deep=mat('Patina','083545',.35)
light=mat('Sea light','47fff5',.1,2)
root=pivot('archimedes')
M.p=body=pivot('Jacket',(0,0,.93),root)
loft('Chiton',[(.61,.405,.29,0,0),(.96,.29,.22,0,0),(1.39,.405,.256,0,0),(1.56,.285,.17,0,0)],white)
for z,w,d,h,c in [(.64,.41,.295,.04,gold),(.97,.32,.25,.12,deep),(1.03,.32,.25,.027,gold)]:
    loft('Trim',[(z-h/2,w,d,0,0),(z+h/2,w,d,0,0)],c)
loft('Mantle',[(.49,.51,.09,0,.4),(1.34,.44,.12,0,.21),(1.54,.36,.13,0,.09)],crimson)
ball('Sash',(-.05,-.201,1.275),(.115,.066,.39),crimson,.87)
box('Buckle',(0,-.25,.966),(.145,.05,.145),gold,.014,.785)
for s in [-1,1]:
    x=s*.18
    M.p=pivot('Hip'+str(s),(x,0,.87),root)
    rod('Leg',(x,0,.14),(x,0,.74),.096,deep,.124)
    rod('Greave',(x,0,.135),(x,0,.46),.103,brass,.132)
    ball('Knee',(x,-.067,.445),(.126,.092,.126),gold)
    box('Boot',(x,-.057,.104),(.25,.393,.19),deep,.063)
    box('Sole',(x,-.06,.046),(.26,.4,.066),gold,.03)
    M.p=pivot('Shoulder'+str(s),(s*.36,0,1.414),body)
    ball('Pauldron',(s*.386,0,1.403),(.194,.222,.179),crimson if s==1 else gold)
    elbow=(s*.525,0,1.109)
    rod('Upper arm',(s*.38,0,1.4),elbow,.144,deep,.104)
    M.p=pivot('Elbow'+str(s),elbow,M.p)
    grip=(s*.615,-.316,1.065 if s==1 else .922)
    rod('Cuff',elbow,grip,.157,brass,.123)
    rod('Rim',elbow,tuple(a*.83+b*.17 for a,b in zip(elbow,grip)),.16,gold)
    ball('Gauntlet',grip,(.134,.131,.14),deep)
    for i in range(3):
        ball('Finger',(grip[0],-.413,grip[2]+(i-1)*.062),(.095,.052,.041),gold)
    if s==1:
        for z,w,h,c in [(1.22,.117,1.87,gold),(1.65,.123,.51,crimson),(.328,.175,.13,brass),(2.164,.203,.183,gold),(1.96,.166,.053,light)]:
            box('Lever',(.615+(z-1.065)*.204,-.316,z),(w,w,h),c,.014,.201)
        box('Gem',(.836,-.425,2.163),(.094,.022,.094),crimson,.008,.785)
M.p=body
rod('Clasp',(.3,-.193,1.406),(.3,-.281,1.406),.125,gold)
rod('Enamel',(.3,-.282,1.406),(.3,-.299,1.406),.105,deep)
def spiral(i):
    return (.3+.003*i*cos(i*.4),-.303,1.406+.003*i*sin(i*.4))
for i in range(1,29): rod('Filigree',spiral(i),spiral(i+1),.011,gold)
M.p=pivot('Head',(0,0,1.596),body)
ball('Helm',(0,0,1.93),(.36,.332,.392),brass)
ball('Visor',(0,-.257,1.93),(.303,.099,.126),deep)
ball('Nose',(0,-.349,1.877),(.058,.071,.108),gold)
for s in [-1,1]:
    ball('Eye',(s*.128,-.35,1.932),(.079,.024,.036),light,-s*.23)
    ball('Brow',(s*.14,-.34,2.009),(.151,.048,.048),gold,-s*.28)
    ball('Whisker',(s*.128,-.36,1.759),(.167,.069,.067),white,s*.32)
    for i in range(4):
        ball('Beard',(s*(.034+i*.068),-.29+i*.02,1.59+i*.044),(.081,.093,.203-i*.026),white,-s*.24)
    for i in range(5):
        ball('Laurel',(s*(.061+i*.078),-.309+i*i*.012,2.106+i*.034),(.044,.038,.102),gold,s*.88)
for i in range(15):
    a=i*tau/15
    ball('Curl',(.309*sin(a),.27*cos(a),2.145+.063*cos(a)),(.126,.118,.141),white,a)
ball('Crest',(0,0,2.222),(.349,.32,.17),white)
export(root,'archimedes')
