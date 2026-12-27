import bpy,math,os,sys,random
from pathlib import Path
from math import sin,cos,pi,tau
from mathutils import Vector as V
out=Path(__file__).parent
spec="""alhazen 06503f fff1c7 25191b a96040 32e8ff
archimedes f5e5c4 b51d35 f4e5dc c47c50 32daff
bohr 432837 cd8c29 bbbbbb e2a279 318bff
darwin 252335 779542 eaeaef e4b198 f98127
einstein fff6dd 162b49 fffbee f4b685 2deeff
faraday 193480 b86931 dacedd e6a57d 298aff
galileo 114c52 fff3d8 62554b dca16c ff196c
hawking d91673 059898 b3a799 edb588 ff51ec
heisenberg 262638 962aae e8e3f1 eed2bd c671ff
jang 172970 d09c4a 19172a d89155 468aff
lovelace 871034 f4c696 4b1922 ffc798 f83c69
curie ece4bb 455e51 4b7162 f2b580 87ff42
mendel 583732 8a613f 6f372a f0b888 bfff40
mendeleev 253648 157667 d5dcd2 ebb693 44ffd4
newton 335baf eadfff b94b1e d68a52 ff431a
oppenheimer 292533 e45c1a 2b232a e6c2a6 ff7b23
pasteur edfaff 31ab94 594944 e2a272 55ffc8
schrodinger 652364 f24b95 f5dcff f6aeab ff51ed
tesla 143047 37859d 102035 e9a375 41faff
turing 242754 8e3457 231832 e3a17a ff48b5"""
ink='101428';white='fff6e4';gold='f3b450';boot='1a1c2d'
def mix(c,v):return ''.join('%02x'%min(255,int(i*v)) for i in bytes.fromhex(c))
def joint(name,p,base=None):
 o=bpy.data.objects.new(name,None);scene.collection.objects.link(o);o.parent=base;o.location=V(p)-(orig[base] if base else V());orig[o]=V(p);return o
def mesh(v,f,c):
 vs,fs=data.setdefault((part,c),([],[]));n=len(vs)
 vs.extend([V(x)-orig[part] for x in v]);fs.extend([tuple(n+i for i in face) for face in f])
def rings(v,n,c,closed=False):
 k=len(v)//n
 f=[(a*n+b,a*n+(b+1)%n,((a+1)%k)*n+(b+1)%n,((a+1)%k)*n+b) for a in range(k if closed else k-1) for b in range(n)]
 if not closed:f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
 mesh(v,f,c)
def loft(rows,c,n=24):
 rings([(x+w*cos(tau*i/n),y+d*sin(tau*i/n),z) for x,y,z,w,d in rows for i in range(n)],n,c)
def ball(x,y,z,w,d,h,c,n=16):
 loft([(x,y,z+h*sin(t),w*cos(t),d*cos(t)) for t in [i*1.56/5 for i in range(-5,6)]],c,n)
def tube(points,width,c,n=9,flat=1,loop=False):
 v=[];p=list(map(V,points));ref=V((0,-1,0))
 for i,q in enumerate(p):
  t=(p[(i+1)%len(p) if loop else min(i+1,len(p)-1)]-p[i-1 if loop or i else 0]).normalized()
  if abs(t.dot(ref))>.98:ref=V((0,0,1))
  u=ref.cross(t).normalized();ref=t.cross(u).normalized()
  r=width[i] if isinstance(width,list) else width
  for j in range(n):v.append(q+r*(u*cos(tau*j/n)+ref*flat*sin(tau*j/n)))
 rings(v,n,c,loop)
def curl(points,w,c,flat=.58):
 p=[V(x) for x in points];ts=[i/10 for i in range(11)]
 tube([p[0]*(1-t)**3+3*p[1]*t*(1-t)**2+3*p[2]*t*t*(1-t)+p[3]*t**3 for t in ts],[w*(.57+.55*sin(t*pi))*(1-t**2)+.001 for t in ts],c,10,flat)
def ring(x,y,z,r,w,c,plane='xz',h=1):
 pts=[]
 for i in range(32):
  a,b=r*cos(i*tau/32),r*h*sin(i*tau/32)
  pts.append((x+a,y,z+b) if plane=='xz' else (x+a,y+b,z) if plane=='xy' else (x,y+a,z+b))
 tube(pts,w,c,8,1,True)
def panel(p,c):
 a=V();n=len(p)
 for v in p:a+=V(v)
 a/=n;a.y-=.009
 mesh(p+[a],[(i,(i+1)%n,n) for i in range(n)],c)
def make(row):
 global part,scene,orig,data
 id,C,B,H,S,E=row.split();random.seed(id)
 bpy.ops.wm.read_factory_settings(use_empty=True);scene=bpy.context.scene;orig={};data={}
 root=joint(id,(0,0,0));sit=id=='hawking';lady=id in ('curie','lovelace')
 part=body=joint('Jacket',(0,0,.93),root)
 robe=id in ('alhazen','jang','mendel','archimedes','lovelace','galileo')
 long=id in ('einstein','pasteur','curie','mendeleev','heisenberg','schrodinger','faraday','oppenheimer','newton','darwin')
 hem=.15 if robe else .51 if long else .83
 W=.515 if robe else .36 if long else .245
 if sit:hem=.87
 loft([(0,0,.8,.205,.136),(0,0,1.01,.194,.143),(0,0,1.31,.23,.152),(0,0,1.5,.27,.137),(0,0,1.58,.146,.101)],B if sit else '202943')
 # Open tapered coat, pleats and lining
 rows=[(hem,W,W*.69,1.38 if long else .12),(hem+.034,W-.008,W*.69-.005,1.36 if long else .12),(.94,.257,.207,.72 if long else .1),(1.1,.19 if lady else .226,.169,.43),(1.33,.252,.182,.58),(1.48,.31,.16,.56),(1.54,.271,.14,.38),(1.59,.135,.115,.25)]
 if sit:rows=rows[2:]
 grid=[]
 for z,w,d,g in rows:
  l=[]
  for i in range(33):
   a=g+(tau-2*g)*i/32;k=1+max(0,1-z)*.046*cos(a*14)
   l.append((w*sin(a)*k,-d*cos(a)*k+max(0,.94-z)**2*(.10 if robe else .29),z+max(0,.85-z)*.055*cos(a*7)))
  grid.append(l)
 for j in range(len(rows)-1):
  for i in range(32):mesh([grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i]],[(0,1,2,3)],B if j==0 else C)
 if robe:
  loft([(0,.076,.23,.344,.171),(0,.027,.6,.24,.135),(0,0,.989,.168,.127)],mix(C,.79))
 for i in (0,32):tube([l[i] for l in grid],.009,gold if robe else mix(C,.65))
 ball(0,0,1.62,.115,.114,.16,S)
 if id=='curie':
  panel([(-.13,-.183,1.55),(.13,-.183,1.55),(.12,-.18,1.20),(-.12,-.18,1.20)],'202943')
 if robe:
  loft([(0,0,z,.238,.183) for z in (.967,1.067)],B)
  ring(0,-.19,1.018,.046,.009,gold)
  for z in (.97,1.06):ring(0,0,z,.236,.006,gold,'xy',.77)
 elif id!='curie':
  panel([(-.13,-.16,1.54),(0,-.182,1.265),(.13,-.16,1.54)],white)
  tube([(0,-.188,1.54),(0,-.19,1.49),(.024,-.19,1.29),(0,-.19,1.25)],[.042,.026,.037,.003],B,6,.33)
  for i in range(3):ball(.045,-.16,1.22-i*.091,.014,.015,.014,gold)
 for s in [-1,1]:
  lap=white if id in ('galileo','newton','lovelace','mendel') else B if robe or id in ('pasteur','schrodinger') else mix(C,1.22)
  if id=='curie':
   # Separate turned-up protective collar, anchored to the torso.
   pts=[(s*x,y,z) for x,y,z in [(.08,-.12,1.48),(.21,-.16,1.45),(.30,-.115,1.61),(.255,-.035,1.77),(.115,-.06,1.70),(.10,-.13,1.56)]]
   panel(pts,mix(C,.9))
   tube(pts[2:5],.012,mix(C,.58))
   panel([(s*x,y,z) for x,y,z in [(.20,.12,1.48),(.28,.08,1.64),(.24,.035,1.77),(.12,.04,1.71),(.1,.08,1.52)]],C)
  else:
   pts=[(s*x,y,z) for x,y,z in [(.084,-.144,1.62),(.248,-.145,1.501),(.178,-.182,1.456),(.218,-.178,1.421),(.061,-.195,1.145),(.121,-.196,1.428)]]
   panel(pts,lap);tube(pts[:5],.006,gold if robe else mix(lap,.68))
  if not robe and id!='curie':
   panel([(s*.03,-.198,1.523),(s*.098,-.205,1.435),(s*.15,-.175,1.553),(s*.085,-.128,1.601)],white)
  part=joint('Hip'+str(s),(s*.12,0,.91),root)
  x=s*.165;y=-.36 if sit else -.038*s
  if sit:tube([(s*.12,0,.91),(x,y,.86)],.11,B)
  if not robe:loft([(x,y,.136,.078,.083),(x,y,.214,.09,.094),(x,y,.25,.082,.083),(x,y,.46,.094,.106),(x,y-.016,.515,.104,.111),(x,y,.548,.093,.099),(s*.134,y,.84,.125,.134),(s*.119,y,.933,.109,.114)],B if sit else '242b42')
  for z,c in [(.028,ink),(.062,boot)]:loft([(x,y-.052,z,.104,.162),(x,y-.05,z+.043,.109,.166),(x,y-.03,z+.077,.093,.139),(x,y,z+.123,.083,.088)],c)
  part=arm=joint('Shoulder'+str(s),(s*.277,0,1.46),body)
  elbow=(s*.394,-.045,1.21);end=(s*.452,-.317,1.256 if s==-1 else 1.083)
  if s<0 and id in ('einstein','bohr','tesla','newton','curie','pasteur','turing','lovelace','schrodinger','darwin'):end=(s*.446,-.315,1.412)
  if s>0 and id in ('bohr','oppenheimer','lovelace','newton','turing','mendel'):end=(s*.34,-.153,.948)
  if sit:end=(s*.245,-.34,1.025)
  tube([(s*.2,0,1.473),(s*.274,0,1.469),(s*.32,0,1.436),(s*.357,-.02,1.30),elbow],[.079,.112,.113,.091,.094],C,18)
  part=joint('Elbow'+str(s),elbow,arm)
  e=V(elbow);d=V(end)-e
  tube([e+d*t for t in (0,.12,.29,.39,.48,.72,.89,1)],[.093,.105,.099,.085,.095,.087,.119 if robe else .079,.121 if robe else .074],C,18)
  for t,c in [(.86,B),(.94,gold if robe else white)]:tube([e+t*d,e+(t+.06)*d],.125 if robe else .085,c,18)
  x,y,z=end;y-=.058
  hand= B if id in ('curie','faraday') else ink if id in ('oppenheimer','mendeleev','heisenberg') else S
  ball(x,y,z,.084,.086,.087,hand)
  for i in range(4):ball(x+(i-1.5)*.034,y-.056,z-.012,.023,.042,.055,hand,10)
  ball(x-s*.055,y-.066,z+.026,.038,.04,.04,hand)
  if id=='faraday' or (id=='darwin' and s<0):
   tiger=id=='darwin';col='e97b24' if tiger else 'aa5329'
   tube([e,e+d*.3,e+d*.83,e+d],[.098,.155,.141,.117],col,18)
   for t in (.34,.51,.72):tube([e+d*t,e+d*(t+.064)],.155,ink if tiger else E,16)
   for i in range(4):
    a=x+(i-1.5)*.067;ball(a,y-.04,z,.052,.102,.089,col)
    if tiger:curl([(a,y-.1,z+.03),(a,y-.18,z+.01),(a,y-.19,z-.05),(a,y-.2,z-.13)],.028,white)
  if s==1:continue
  if id=='newton':
   ball(x,y,z+.149,.109,.11,.105,'ee3216');tube([(x,y,z+.21),(x+.035,y,z+.31)],.012,boot)
   ball(x+.055,y,z+.27,.048,.024,.023,'8bb933')
  if id in ('pasteur','curie'):
   loft([(x,y,z+dz,r,r) for dz,r in [(-.24,.113),(-.217,.129),(-.185,.128),(-.025,.041),(.128,.04),(.13,.055),(.159,.055)]],E)
   ring(x,y,z-.165,.118,.007,white,'xy')
  if id=='bohr':
   for i in range(3):
    ring(x,y,z+.22,.178,.005,E,'xz',.35+i*.26)
    ball(x+.17*cos(i*2),y,z+.22+.151*sin(i*2),.035,.035,.035,[gold,E,'fd4479'][i])
   ball(x,y,z+.22,.072,.072,.072,E)
  if id=='galileo':
   for start,end2,r,c in [(.24,-.14,.073,'6a4132'),(-.1,-.32,.096,gold),(-.31,-.382,.121,'cc8635'),(-.383,-.39,.099,E)]:
    tube([(x,y+start,z+.075),(x,y+end2,z+.075)],r,c,24)
  if id in ('turing','lovelace'):
   panel([(x+a,y-.018,z+b) for a,b in [(-.091,.05),(.08,.05),(.08,.292),(-.091,.292)]],boot)
   for i in range(4):
    for j in range(3):ball(x-.059+j*.052,y-.035,z+.11+i*.044,.014,.009,.013,E if i==j else gold,8)
  if id=='alhazen':
   tube([(x,y,.21),(x,y,1.67)],.021,gold);ring(x,y,1.818,.153,.022,gold)
   ring(x,y,1.818,.134,.007,E)
  if id=='mendel':
   tube([(x,y,z+.02),(x,y,z+.26),(x+.07,y,z+.4)],.016,'559633')
   for i in range(4):ball(x+(-1)**i*.056,y,z+.16+i*.062,.083,.04,.036,'85bd36')
  if id=='schrodinger':
   part=joint('Cat',(x,y,z+.225),part)
   ball(x,y,z+.215,.132,.103,.128,ink)
   for a in [-1,1]:
    tube([(x+a*.078,y,z+.28),(x+a*.119,y,z+.407)],[.062,.002],ink)
    ball(x+a*.05,y-.097,z+.225,.027,.013,.016,E)
  if id in ('einstein','tesla','heisenberg','oppenheimer','mendeleev','archimedes','jang'):
   for i in range(3):ring(x,y,z+.014+i*.067,.125-i*.014,.008,E,'xy')
   if id=='tesla':
    for i in [-1,1]:tube([(x,y,z+.16),(x+.106*i,y,z+.273),(x+.04*i,y,z+.293),(x+.16*i,y,z+.46)],.011,E)
   if id=='oppenheimer':ball(x,y,z+.24,.075,.075,.075,E)
 part=body
 if sit:
  for s in [-1,1]:
   part=joint('Wheel'+str(s),(s*.345,.02,.447),root)
   for r,w,c in [(.408,.041,ink),(.365,.017,B),(.199,.124,boot)]:ring(s*.345,.02,.447,r,w,c,'yz')
   for i in range(10):tube([(s*.345,.02,.447),(s*.345,.02+.39*cos(i*.628),.447+.39*sin(i*.628))],.01,B)
   tube([(s*.31,-.5,.095),(s*.31,.12,.68),(s*.31,.21,1.32)],.042,ink)
   tube([(s*.31,-.4,1.164),(s*.31,.21,1.164)],.053,boot)
  part=body;loft([(0,.246,.79,.35,.112),(0,.246,1.71,.35,.112),(0,.246,1.77,.29,.107)],B)
 if id in ('archimedes','heisenberg','jang','darwin'):
  for i in range(3):ring(0,0,1.517+i*.052,.252-i*.025,.057,B,'xy',.87)
  curl([(.1,.16,1.55),(.39,.27,1.59),(.59,.35,1.23),(.91,.38,1.67)],.113,B)
 if id in ('tesla','jang'):
  for i in [-1,1]:
   x=i*.32
   tube([(x,.18,1.31),(x,.18,1.88)],.047,gold)
   for j in range(6):ring(x,.18,1.55+j*.05,.089,.014,E if id=='tesla' else gold,'xy')
   ball(x,.18,1.859,.096,.096,.065,gold)
 part=joint('Head',(0,0,1.662),body)
 # Rounded temples, cheekbone and tapered jaw
 old=id in ('einstein','darwin','mendeleev','archimedes','galileo','hawking')
 loft([(0,y,z,w,d) for z,w,d,y in [(1.66,.069,.066,-.104),(1.699,.132,.125,-.066),(1.77,.184 if lady else .21,.175,-.023),(1.899,.249,.219,0),(2.035,.252,.229,.003),(2.15,.233,.213,.017),(2.224,.174,.161,.02),(2.27,.065,.076,.026)]],S,36)
 for s in [-1,1]:
  ball(s*.244,-.006,1.885,.049,.046,.076,S)
  ball(s*.259,-.043,1.89,.022,.011,.041,mix(S,.69))
  # shaped sclera, eyeliner, limbal rings and catchlights
  def face(points,c):panel([(s*x,y,z) for x,y,z in points],c)
  face([(.038,-.226,1.943),(.115,-.215,1.991),(.194,-.166,1.972),(.153,-.198,1.916),(.086,-.222,1.91)],white)
  for r,y,c in [(.038,-.219,ink),(.029,-.228,'337584' if not old else '4b6170'),(.019,-.235,ink)]:
   ball(s*.113,y,1.948,r,.011,r,c)
  ball(s*.101,-.247,1.965,.009,.006,.009,white,10)
  tube([(s*x,y,z) for x,y,z in [(.036,-.234,1.941),(.092,-.241,1.971),(.14,-.226,1.981),(.203,-.169,1.976)]],[.005,.011,.013,.002],ink)
  face([(.025,-.235,1.987),(.039,-.237,2.018),(.152,-.209,2.066),(.205,-.156,2.043),(.143,-.218,2.032),(.063,-.24,1.985)],mix(H,.74) if old else ink)
  if old:
   tube([(s*.066,-.218,1.891),(s*.145,-.19,1.896),(s*.185,-.154,1.917)],[.001,.005,.001],mix(S,.61))
  if id in ('darwin','mendeleev','hawking','mendel','schrodinger','curie'):
   r=.105 if id=='curie' else .083
   ring(s*.109,-.253,1.953,r,.021 if id in ('curie','schrodinger') else .009,ink)
   if id=='schrodinger':ball(s*.109,-.251,1.953,.078,.022,.075,E)
   tube([(s*.188,-.25,1.974),(s*.247,-.021,1.934)],.009,ink)
   tube([(-.03,-.252,1.961),(.03,-.252,1.961)],.009,ink)
 loft([(0,-.23,1.839,.041,.028),(0,-.241,1.863,.048,.044),(0,-.222,1.941,.023,.026),(0,-.209,1.993,.014,.017)],S)
 tube([(-.094,-.189,1.776),(0,-.207,1.784),(.091,-.19,1.783)],[.002,.009,.002], '9b3740' if lady else mix(S,.39))
 if old:
  for j in range(2):tube([(-.136,-.175,2.088+j*.036),(0,-.221+j*.007,2.078+j*.036),(.136,-.175,2.088+j*.036)],[.001,.003,.001],mix(S,.69))
 beard=id in ('darwin','galileo','mendeleev','archimedes','pasteur','alhazen','jang')
 if beard or id in ('einstein','tesla'):
  c=white if id=='galileo' else H
  for s in [-1,1]:
   if beard:
    length=.105 if id in ('pasteur','alhazen','jang') else .32
    for i in range(6):
     a=i*.038
     curl([(s*(a+.022),-.177+a*.32,1.746+a*.64),(s*a,-.234,1.682),(s*a,-.217,1.695-length*.65),(s*(a*.72+.014),-.203,1.745-length+a*.79)],.074,mix(c,.84+.032*i))
   for j in range(3):curl([(0,-.251,1.838),(s*.06,-.283,1.843),(s*.133,-.253,1.826),(s*(.142+j*.016),-.208,1.768+j*.018)],.044,mix(c,.88+.06*j))
 if id=='galileo':
  for i in (-1,1):
   panel([(i*.09,-.174,1.622),(i*.334,-.135,1.585),(i*.276,-.203,1.363),(i*.1,-.215,1.499)],white)
 if id=='curie':
  ball(0,-.21,1.794,.179,.097,.139,boot)
  for s in [-1,1]:
   for y,r,c in [(-.24,.084,B),(-.293,.079,ink),(-.318,.066,gold),(-.336,.054,boot)]:ball(s*.144,y,1.788,r,.037,r,c)
   ring(s*.144,-.367,1.788,.035,.006,B)

 hat=id in ('alhazen','jang','oppenheimer')
 ball(0,.084,2.029,.269,.209,.278,H)
 if id in ('einstein','newton','curie','bohr'):
  ball(0,.02,2.175,.258,.198,.135,H)
  for side in (-1,1):
   if id=='einstein':
    for j in range(11):
     q=j/10;z=2.245-.30*q;spread=.40+.16*sin(q*pi)+.045*random.random()
     curl([(side*.135,-.12+.12*q,z),(side*.31,-.14,z+.15),(side*(spread+.10),.02,z-.12+.07*sin(j*2)),(side*spread,.045,z+.02+.08*sin(j*1.5))],.085,mix(H,.83+.15*random.random()),.84)
    for j in range(5):
     a=(j-2)*.055
     curl([(a,-.15,2.22),(a-side*.08,-.24,2.40),(a+side*.24,-.15,2.52),(a+side*.33,-.04,2.42)],.067,H,.82)
   elif id=='newton':
    for j in range(12):
     q=j/11;x=side*(.12+.13*q);z=2.22-.09*q;endx=side*(.39+.12*sin(q*pi))
     curl([(x,-.04,z),(side*.30,-.13,2.25),(endx,.08,1.95),(endx+side*.045,.13,1.40-.06*sin(j*2))],.072,mix(H,.78+.28*random.random()),.95)
    for j in range(4):
     curl([(side*.025,-.195,2.17),(side*.09,-.24,2.30),(side*.23,-.13,2.31),(side*.29,-.06,2.06)],.067,H,.85)
   elif id=='curie':
    for j in range(9):
     q=j/8;z=2.23-.27*q;w=.31+.08*sin(q*pi)+(side==-1)*.10
     curl([(side*.12,-.08,z),(side*.25,-.18,z+.08),(side*(w+.04),-.01,z-.08),(side*w,.035,z-.13-.08*q)],.068,mix(H,.79+.25*random.random()),.9)
    for j in range(4):
     a=(j-2)*.05
     curl([(a,-.12,2.26),(a-.05,-.26,2.28),(a-.11,-.28,2.14),(a-.14,-.20,2.08)],.052,H,.8)
   else:
    for j in range(9):
     x=side*(.025+j*.025)
     curl([(x,-.19,2.14),(x+side*.03,-.23,2.27),(x+side*.08,.01,2.31),(x+side*.12,.14,2.19)],.055,mix(H,.77+.2*random.random()),.9)
    for j in range(5):
     z=2.18-j*.045
     curl([(side*.20,-.08,z),(side*.26,-.04,z+.05),(side*.29,.05,z),(side*.25,.13,z-.08)],.05,H,.9)
 elif not hat:
  wild=id in ('einstein','darwin','faraday','newton','curie','archimedes','mendeleev','schrodinger','heisenberg')
  bald=id in ('galileo','mendel','hawking')
  if sit:
   for i in range(9):
    a=(i-4)*.048
    curl([(a,.097,2.19),(a+.03,-.025,2.355),(a-.024,-.22,2.31),(a-.07,-.192,2.10+random.random()*.08)],.063,H,.92)
  if not bald:ball(0,.014,2.179,.263,.219,.149,H)
  for s in [-1,1]:
   for j in range(10):
    q=j/10;z=2.218-.311*q;r=random.random()
    w=(.43+.13*r if wild else .281+.02*r)
    if id=='newton':w=.435+.101*r
    end=z+(.09+.075*r if wild else -.065)-q*.174
    if id in ('newton','mendeleev'):end-=q*.52
    if id=='schrodinger':end+=.225
    if id=='einstein':w+=.04;end+=.105*sin(j*1.78+s)
    if id=='darwin':w*=.81;end+=.138
    if id=='archimedes':w*=.82;end-=.12
    if id=='heisenberg':w*=.78;end+=.13-r*.22
    if id=='faraday':w*=.91+.22*s;end-=.068*s
    if id=='curie':w*=.81-.185*s;end-=.14*q
    if id in ('turing','tesla','pasteur','bohr'):end+=q*.162;w*=.903
    curl([(s*.165,-.113+.206*q,z),(s*.304,-.155+.214*q,z+.094),(s*w,.025+q*.145,end-.123),(s*w,.154+q*.111,end)],.089 if wild else .061,mix(H,.76+r*.3),.95)
   if id in ('einstein','newton','archimedes','curie'):
    for i in range(6):
     a=.235+random.random()*.12;q=2.23-i*.067
     curl([(s*.201,-.076,q),(s*a,-.212,q+.16*random.random()),(s*(a+.24),-.032,q-.25*random.random()),(s*(a+.138),-.075,q+.155*sin(i*2+s))],.037,H,.9)
   if not bald:
    for i in range(6):
     x=i*.037;v=random.random()
     curl([(s*x,-.164+x*.31,2.136+x*.36),(s*(x+.04),-.227,2.288),(s*(x+.16),-.045,2.382+v*.082),(s*(x+(.27 if wild else .08)),.139,2.282+v*.091+(.175 if id=='schrodinger' else 0))],.069,mix(H,.85+.2*v),.98)
   if id=='archimedes':
    for j in range(6):ball(s*(.061+j*.04),-.196+j*.026,2.167+j*.018,.035,.022,.055,gold)
  if id=='einstein':
   for i in range(8):
    a=(i-4)*.05
    curl([(a,-.08,2.16),(a-.07,-.23,2.39),(a+.176,-.17,2.357),(a+.159,-.074,2.465+.064*sin(i))],.054,H,.85)
  if lady:
   if id=='lovelace':
    ball(0,.23,2.238,.228,.2,.215,H)
    for j in range(9):ball(-.228+.075*cos(j*.698),-.164,2.189+.075*sin(j*.698),.055,.044,.051,B)
    ball(-.228,-.207,2.189,.05,.038,.049,gold)
   curl([(.069,-.175,2.264),(-.136,-.312,2.231),(-.191,-.263,2.035),(-.312,-.093,1.984)],.087,H)
 elif id=='alhazen':
  for j in range(6):
   ring(0,0,2.135+j*.044,.27-j*j*.005,.061,white if j!=2 else B,'xy',.91)
  ball(0,-.295,2.224,.055,.024,.079,gold)
 elif id=='jang':
  loft([(0,0,2.087,.275,.246),(0,0,2.279,.261,.224),(0,.04,2.454,.195,.157)],ink)
  for s in [-1,1]:ball(s*.359,.061,2.24,.19,.044,.056,C)
  ring(0,0,2.145,.274,.013,gold,'xy',.899)
  ball(0,-.252,2.196,.037,.018,.052,gold)
 else:
  loft([(0,0,2.108,.44,.36),(0,0,2.137,.44,.36),(0,0,2.15,.268,.244),(0,.023,2.392,.218,.194),(0,.023,2.41,.203,.173)],boot)
  loft([(0,0,2.146,.271,.249),(0,.006,2.214,.26,.234)],'6a3933')
 mats={}
 for (o,c),(v,f) in data.items():
  if c not in mats:
   m=bpy.data.materials.new(c);m.use_nodes=True;color=tuple((a/255)**2.2 for a in bytes.fromhex(c))+(1,)
   m.diffuse_color=color;bs=m.node_tree.nodes['Principled BSDF'];bs.inputs['Base Color'].default_value=color;bs.inputs['Roughness'].default_value=.64
   if c==E:bs.inputs['Emission Color'].default_value=color;bs.inputs['Emission Strength'].default_value=.62
   mats[c]=m
  geo=bpy.data.meshes.new(c);geo.from_pydata(v,[],f);geo.update()
  ob=bpy.data.objects.new(o.name+'_'+c,geo);scene.collection.objects.link(ob);ob.parent=o;geo.materials.append(mats[c])
  for face in geo.polygons:face.use_smooth=True
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(out/(id+'.blend')),compress=True)
 bpy.ops.export_scene.gltf(filepath=str(out/(id+'.glb')),export_format='GLB',export_animations=False)
for row in spec.splitlines():
 if len(sys.argv)==1 or row.split()[0] in sys.argv[sys.argv.index('--')+1:]:make(row)

