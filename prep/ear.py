# Prints the depth of the ear's centre, which the camera dive in film.js aims at.
import struct
d=open('../web/film.bin','rb').read()
for i in range(3600):
    t=[[c/4096 for c in struct.unpack_from('<3h',d,(i*3+j)*12)] for j in range(3)]
    (x1,y1,z1),(x2,y2,z2),(x3,y3,z3)=t; px,py=-.021,.373
    D=(y2-y3)*(x1-x3)+(x3-x2)*(y1-y3)
    if abs(D)<1e-9: continue
    a=((y2-y3)*(px-x3)+(x3-x2)*(py-y3))/D; b=((y3-y1)*(px-x3)+(x1-x3)*(py-y3))/D
    if min(a,b,1-a-b)>=0: print(round(a*z1+b*z2+(1-a-b)*z3,4)); break
