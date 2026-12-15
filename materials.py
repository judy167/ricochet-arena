"""Bake original world-space material maps. Optional rebuild: Python + NumPy, SciPy, Pillow."""
import numpy as np
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
from PIL import Image
from pathlib import Path
rng = np.random.default_rng(7826)
Path('materials').mkdir(exist_ok=True)
H,W=1080,1920
y,x=np.indices((H,W),dtype='f')
def noise(s):
    z=rng.standard_normal((int(H/s)+4,int(W/s)+4),dtype='f')
    return map_coordinates(z,[y/s+1,x/s+1],order=3)
def fb(s,n=5,k=.58):
    return sum(noise(s/2**i)*k**i for i in range(n))
def cells(s,bend):
    u=x+bend*fb(s*1.5,6)
    v=y+bend*fb(s*1.5,6)
    seeds=rng.uniform((-s,-s),(W+s,H+s),size=(int((W+2*s)*(H+2*s)/s**2),2))
    ds,ix=cKDTree(seeds).query(np.stack([u,v],-1),k=2,workers=3)
    edge=(ds[:,:,1]-ds[:,:,0]).astype('f')*.5
    i=ix[:,:,0]
    val=rng.random(len(seeds),dtype='f')[i]
    face=(u-seeds[i,0]+v-seeds[i,1]).astype('f')/s
    return edge,val,face
def palette(name,t,colors):
    c=np.array([list(bytes.fromhex(i)) for i in colors.split()])
    a=np.stack([np.interp(t*(len(c)-1),np.arange(len(c)),ch) for ch in c.T],-1)
    Image.fromarray(a.astype('uint8')).save('materials/'+name+'.webp',quality=87,method=4)
def shade(s):
    gy,gx=np.gradient(s)
    return np.tanh(gx+gy)
stone=fb(100,7)
grain=noise(1.3)
rough=fb(9,4)
edge,val,face=cells(106,9)
base=stone*.56+rough*.26+grain*.1+val-np.exp(-edge/1.8)
palette('rock',.48+.115*base+.14*shade(base),'030303 363636 767676 b6b6b6 ffffff')
# Molten fissures with layered basalt rafts
d,v,f=cells(43,8.8)
m,v2,_=cells(17,3.7)
heat=fb(88,6)
crust=stone*.4+rough*.31+grain*.12+v
fire=np.exp(-d/(1.9+np.clip(heat+1.1,0,3))) * (.56+.3*v+.18*heat)
fire+=.23*np.exp(-m/1.3)*np.clip(heat+.75,0,2)
fire+=np.clip((heat-1)*.23,0,.65)
palette('lava',.093+.07*crust+.09*shade(crust)+fire*.77,'100e17 2a1920 4c1e1a 832019 c6390f ff6114 ff9d22 ffc347 fff3a4')
# Deep cold glass. Clear cut planes, secondary cracks and air bubbles.
e,v,f=cells(67,1.1)
b,_,_=cells(30,1.9)
frost=fb(60,5)
a=.31+.23*v-.14*f+.10*frost+.031*rough+.021*grain
a+=np.exp(-e/1.26)*.47+np.exp(-e/7)*(.15-.18*f)
a+=np.clip(.27-.1*stone,.03,.4)*np.exp(-b/.88)+.18*(grain>1.94)
palette('ice',a,'051728 0b2c49 134463 186487 338dad 6abdd1 b4eaf5 f3ffff')
# Filament discharge through rifts in violet quartz
e,v,f=cells(94,20)
b,_,_=cells(48,11)
field=fb(80,6)
a=.25+.095*field+.046*rough+.03*grain+.052*shade(rough)+v*.05
a+=np.exp(-e/9)*.26+np.exp(-e/1.45)*.56+np.exp(-b/1.5)*np.clip(field*.19+.11,0,.36)
palette('storm',a,'100d22 1d1533 2b194a 412462 60308f 9150ce bc84fd dabaff f6f1ff')
