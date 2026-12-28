# Prepares the Cybernetics artwork: crisp 4x logo, wordmark and lettering for the page,
# plus small raw maps that film.blood reads to cut the shards.
from PIL import Image, ImageFilter, ImageDraw, ImageFont, ImageChops
import math
R='../../research/'
im=Image.open(R+'mark.webp').convert('RGBA'); W,H=im.size; s=4
bg=Image.new('RGBA',im.size,(255,)*4); bg.alpha_composite(im)
sig=lambda f,k: 1/(1+math.exp(-(f-.5)*k))
lv=[0,.30,.58,.8,1]
def curve(v):
    x=v/255*4; i=min(3,int(x)); f=sig(x-i,9); return int(255*(lv[i]+(lv[i+1]-lv[i])*f))
up=lambda c,r=2.6: c.resize((c.width*s,c.height*s),Image.LANCZOS).filter(ImageFilter.GaussianBlur(r))
G=up(bg.convert('L')).point([curve(v) for v in range(256)])
A=up(im.getchannel('A')).point([max(0,min(255,int((v-128)*4+128))) for v in range(256)])
k=2080/2044
sil=[(1000,72),(1110,66),(1275,108),(1335,150),(1455,235),(1522,440),(1542,495),(1527,540),(1483,610),(1508,755),(1445,790),(1428,860),(1418,900),(1392,970),(1385,998),(1315,1002),(1165,930),(1128,1080),(1245,1150),(1370,1195),(1480,1290),(1400,1375),(1030,1692),(665,1390),(410,1165),(470,1150),(590,1080),(690,985),(780,830),(805,690),(785,570),(735,470),(730,345),(750,265),(812,232),(955,147)]
S=Image.new('L',G.size,0); ImageDraw.Draw(S).polygon([(x*k,y*k) for x,y in sil],fill=255)
cov=ImageChops.lighter(A,S.filter(ImageFilter.GaussianBlur(1)))
head=Image.merge('LA',(G,cov)).resize((2048,1800),Image.LANCZOS)
head.convert('RGBA').save('../web/head.webp',quality=88,method=6,exact=True)
g=G.resize((W,H),Image.LANCZOS); c=cov.resize((W,H),Image.LANCZOS)
edge=g.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(2)).point(lambda v:min(255,v*3))
m=S.resize((W,H),Image.LANCZOS)
# Depth: 0 at the outline, rising inwards for the figure and outwards for the pieces around it.
b=m.filter(ImageFilter.GaussianBlur(26))
rise=b.point(lambda v:int(255*max(0,(v/255-.5)*2))); away=b.point(lambda v:int(255*max(0,1-v/255*2)))
dome=Image.composite(rise,away,m.point(lambda v:255*(v>127)))
open('head.raw','wb').write(Image.merge('RGBA',(edge,c,dome,m)).tobytes()); print('head',W,H)
w=Image.open(R+'word.png').convert('RGBA').getchannel('A')
w=up(w,2.2).point([max(0,min(255,int((v-128)*4+128))) for v in range(256)])
Image.merge('LA',(Image.new('L',w.size,17),w)).convert('RGBA').save('../web/wordmark.webp',lossless=True); print('word',w.size)
f=ImageFont.truetype('G.ttf',560); f.set_variation_by_axes([900,0,100,0])
t=Image.new('L',(2048,1040),0); d=ImageDraw.Draw(t)
def line(txt,y,h):
    b=f.getbbox(txt); q=Image.new('L',(b[2]-b[0],b[3]-b[1]),0); ImageDraw.Draw(q).text((-b[0],-b[1]),txt,font=f,fill=255)
    q=q.resize((int(q.width*h/q.height),h),Image.LANCZOS) if q.width*h/q.height<=2008 else q.resize((2008,h),Image.LANCZOS)
    t.paste(q,(20,y)); print(txt,q.size)
line('WE',20,480); line('BUILD',540,480)
Image.merge('LA',(Image.new('L',t.size,0),t)).convert('RGBA').save('../web/words.webp',lossless=True)
q=t.resize((512,260),Image.LANCZOS); open('words.raw','wb').write(Image.merge('RGBA',(q.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(2)).point(lambda v:min(255,v*3)),q.filter(ImageFilter.MaxFilter(3)),Image.new('L',q.size,0),Image.new('L',q.size,0))).tobytes())
t.save('words.png')
# The 95% figure: lettering with a cut-gem depth map.
t=Image.new('L',(2048,860),0); d=ImageDraw.Draw(t); line('95%',20,820)
Image.merge('LA',(Image.new('L',t.size,255),t)).convert('RGBA').save('../web/rate.webp',lossless=True)
q=t.resize((512,215),Image.LANCZOS); wide=q.filter(ImageFilter.GaussianBlur(9)).point(lambda v:int(255*max(0,(v/255-.45)/.55)))
open('rate.raw','wb').write(Image.merge('RGBA',(q.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.GaussianBlur(2)).point(lambda v:min(255,v*3)),q.filter(ImageFilter.MaxFilter(3)),wide,q.filter(ImageFilter.MaxFilter(3)))).tobytes())
fav=Image.open(R+'mark.webp').convert('RGBA')
o=Image.new('RGBA',(1200,630),(237,237,235,255)); h2=head.convert('RGBA').resize((640,563)); o.alpha_composite(h2,(280,10)); ww=Image.open('../web/wordmark.webp').resize((416,40)); o.alpha_composite(ww,(392,576)); o.convert('RGB').save('../web/share.jpg',quality=88)
