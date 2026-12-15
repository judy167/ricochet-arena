"""Original, percussion-free loops. Rebuild with NumPy, SciPy and SoundFile."""
from pathlib import Path
from functools import lru_cache
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve

SR = 44100
rng = np.random.default_rng(456)
def sin(x):
    return np.sin(2*np.pi*x)

def filt(x, f, kind='lowpass'):
    return sosfilt(butter(2,f,btype=kind,fs=SR,output="sos"),x,axis=0)

def saw(x):
    return 2*(x % 1)-1

@lru_cache(None)
def voice(name, pitch, length, take):
    t=np.arange(length)/SR
    dur=t[-1]
    hz=440*2**((pitch-69)/12)
    phase=hz*t
    def env(up,down):
        return np.sin(np.pi/2*np.clip(t/up,0,1))*np.sin(np.pi/2*np.clip((dur-t)/down,0,1))
    if name in ("bow","section","horn"):
        horn=name=="horn"
        short=name=="bow"
        y=0
        for det in [-9,-4,1,5,10]:
            v=5.3+rng.uniform(-.7,.65)
            p=phase*(1+det*.00052)+rng.random()
            p+=hz*.00016*sin(t*v+rng.random())*np.minimum(t*6,1)
            p+=hz*.00009*sin(2.2*t+rng.random())
            if horn:
                y+=np.tanh(1.35*sin(p)+.45*sin(p*2)+.28*sin(3*p)+.26*sin(4*p))
            else:
                y+=saw(p)+.18*saw(2*p+.23)+.32*sin(p+.5)
        if horn:
            body=filt(y,1450)+.4*filt(y,[410,1050],"bandpass")
            x=body*env(min(.072,dur*.27),.072)*(.78+.22*sin(t/dur*.5))
        else:
            body=filt(y,3600)+.45*filt(y,[365,780],"bandpass")+.2*filt(y,[1700,2600],"bandpass")
            if short:
                x=body*env(.022,.064)*(.55+.45*np.exp(-10*t))
            else:
                x=body*env(.085,.13)*(.74+.26*sin(t/dur*.5))
    elif name=="guitar":
        # Slight scoop into notes, delayed vibrato and a double-tracked cabinet tone.
        p=phase*(1+(take-.5)*.003)+.12*np.exp(-45*t)
        p+=.00029*hz*sin(t*5.55)*np.clip((t-.08)*5,0,1)
        pickup=sin(p)+.43*sin(2*p+.09)+.25*sin(3*p)+.21*sin(5*p)*np.exp(-5*t)
        x=np.tanh(2.6*pickup*(.64+.36*np.exp(-5*t)))
        x=filt(x,[155,3000],"bandpass")*env(.012,.055)*np.exp(-.6*t)
    elif name=="glass":
        p=phase*(1+(take-.5)*.003)
        x=sin(p+.14*np.exp(-13*t)*sin(3*p))+.2*sin(2.002*p)
        x=x*env(.017,.055)*np.exp(-7*t)
    elif name=="bass":
        x=filt(np.tanh(1.4*sin(phase)+.65*sin(2*phase)+.25*saw(phase)),480)
        x*=env(.035,.075)
    elif name=="pulse":
        p=phase+.015*sin(4*t)
        x=filt(saw(p)+saw(p*1.005+.23)+.55*sin(p+.5),1400)
        x*=env(.015,.045)*np.exp(-5*t)
    return (x/(np.std(x)+1e-6)).astype('f')

# Quarter-note lengths. The answering phrase climbs before resolving to the tonic.
A=[
 [(62,1.5),(65,.5),(69,1),(72,.5),(69,.5)],
 [(70,2),(69,.75),(67,.25),(65,1)],
 [(69,1),(72,.5),(77,1.5),(76,.5),(72,.5)],
 [(74,1.5),(72,.5),(67,1),(64,1)],
 [(65,.75),(67,.25),(69,1),(74,1.5),(72,.5)],
 [(70,1),(69,.5),(65,.5),(67,1.5),(70,.5)],
 [(69,1.5),(67,.5),(65,1),(64,.5),(62,.5)],
 [(64,1),(69,1),(73,1.5),(69,.5)],
]
B=[
 [(71,.5),(76,1.5),(74,.5),(71,.5),(67,.5),(71,.5)],
 [(72,1.5),(71,.5),(67,1),(64,1)],
 [(67,.5),(71,.5),(74,1),(79,1.5),(78,.5)],
 [(74,.75),(76,.25),(74,1),(69,1.5),(66,.5)],
 [(69,.5),(72,.5),(76,1.5),(79,.5),(76,.5),(72,.5)],
 [(71,1),(67,.5),(71,.5),(76,1.5),(74,.5)],
 [(72,.75),(71,.25),(69,1),(67,1),(69,.5),(72,.5)],
 [(71,1.5),(66,.5),(63,1),(66,.5),(71,.5)],
]
# Bass pitch, third in semitones
CHORDS=[
 [(38,3),(34,4),(41,4),(36,4),(38,3),(31,3),(34,4),(33,4)],
 [(40,3),(36,4),(43,4),(38,4),(33,3),(40,3),(36,4),(35,4)]
]
def render(electric):
    rate=164 if electric else 152
    beat=60/rate
    n=round(128*beat*SR)
    bed,melody=[np.zeros((n,2),dtype='f') for _ in range(2)]
    def put(track,pos,name,pitch,duration,volume,pan=0,take=0):
        first=round(pos*beat*SR)%n
        x=voice(name,pitch,round(duration*beat*SR),take)
        stereo=x[:,None]*(volume*np.sqrt([1-pan,1+pan]))
        k=min(len(x),n-first)
        track[first:first+k]+=stereo[:k]
        if len(x)>k: track[:len(x)-k]+=stereo[k:]
    for bar in range(32):
        i,part=bar%8,bar//8
        b=bar*4
        base,third=CHORDS[electric][i]
        if part==2:
            base,third=CHORDS[electric][[1,3,0,2,4,1,6,7][i]]
        # Long bass notes and rolling broken chords carry the tempo without a drum kit.
        put(bed,b,"bass",base,4.12,.105 if electric else .083)
        for j,interval in enumerate([12,12+third,19]):
            put(bed,b-.04,"section",base+interval,4.30,.040 if part!=2 else .060,[-.67,.57,.28][j])
        arp=[12,19,24,19,12+third,19,24+third,24] if electric else [12,19,12,24,19,12+third,19,24]
        for j,offset in enumerate(arp):
            pos=b+j*.5
            vol=[1,.71,.82,.95,.72,.68,1,.7][j]
            if electric:
                put(bed,pos,"pulse",base+offset,.53,.078*vol,.34)
                put(bed,pos+.25,"glass",base+offset+12,.68,.046*vol,-.56,j%2)
            else:
                put(bed,pos,"bow",base+offset,.53,.086*vol,-.44,j%2)
                fig=[0,7,third,7,12,7,third,7]
                if part!=2 or i>=4:
                    for k in [0,1]:
                        put(bed,pos+.25*k,"bow",base+24+fig[(j*2+k)%8],.32,.048*vol,.55,k)
        phrase=(B if electric else A)[i]
        if part==2:
            phrase=[(base+24,1.5),(base+24+third,.5),(base+31,1.5),(base+24+third,.5)]
        if part in (1,3) and i==7:
            phrase=([(71,1),(75,1),(78,1),(76,.5),(75,.5)] if electric else
                    [(69,1),(73,.5),(76,.5),(81,1),(76,.5),(73,.5)])
        pos=b
        for j,(p,d) in enumerate(phrase):
            level=.116 if d>=1 else .098
            if electric:
                for k,side in enumerate([-.28,.28]):
                    put(melody,pos+.018*k,"guitar",p,d+.055,level*.66,side,k)
                if part in (1,3):
                    put(melody,pos,"section",p-12,d+.2,.066,-.34)
            else:
                put(melody,pos-.045,"horn",p-12,d+.13,level*.93,.08)
                put(melody,pos-.05,"section",p,d+.20,level*.75,-.18)
                if part in (1,3) and d>=.75:
                    put(melody,pos,"section",p+12,d+.1,.039,.42)
            pos+=d
        if part==3 or (part==1 and i%2==1):
            for k,offset in enumerate([19,24,24+third,31]):
                put(bed,b+2+k*.5,"glass",base+offset+12,.72,.038,.39)
    if electric:
        for delay,amount in [(.75,.18),(1.5,.085)]:
            bed+=amount*np.roll(melody[:,::-1],round(delay*beat*SR),axis=0)
    mix=bed+melody
    # Stereo room, with the tails wrapped around to the beginning for looping.
    for ch in range(2):
        t=np.arange(SR*2)/SR
        ir=filt(rng.normal(size=len(t)),[155,4600],"bandpass")
        ir*=np.exp(-t*(5.4 if electric else 4.1))*(1-np.exp(-t*27))
        ir[:round(.023*SR)]=0
        ir/=np.linalg.norm(ir)
        wet=fftconvolve(mix[:,ch],ir)
        wet[:len(wet)-n]+=wet[n:]
        mix[:,ch]+=wet[:n]*(.19 if electric else .34)
    # Carve out the boom and impact bands. Keep some headroom for the live effects.
    mix=filt(mix,90,"highpass")
    mix-=.25*filt(mix,[140,245],"bandpass")+.21*filt(mix,[1400,2600],"bandpass")
    mix=.80*np.tanh(.405*mix/mix.std())
    path=Path(__file__).with_name(("horizon" if electric else "dawn")+".mp3")
    sf.write(path,mix,SR,compression_level=.5)
    print(path.name,round(n/SR,2),round(20*np.log10(mix.std()),2),"dB")
    voice.cache_clear()

if __name__=="__main__":
    render(False)
    render(True)
