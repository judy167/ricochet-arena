"""Rebuild the two original 32-bar loops with Python, numpy, scipy and soundfile."""
from pathlib import Path
from functools import lru_cache
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt

SR = 44100
TAU = np.pi * 2
random = np.random.default_rng(916)
def time(sec):
    return np.arange(round(SR * sec)) / SR

def filt(x, cutoff, mode="lowpass"):
    return sosfilt(butter(2, cutoff, btype=mode, fs=SR, output="sos"), x, axis=0)

def fade(t, attack, release):
    return np.minimum(1, t/attack) * np.minimum(1, (t[-1]-t)/release)

def sine(turns):
    return np.sin(TAU * turns)

def saw(turns):
    return 2*(turns % 1)-1

def drum(kind):
    t = time(dict(kick=.42, snare=.31, hat=.09, open=.32, crash=1.7, tom=.31)[kind])
    n = random.standard_normal(t.size)
    if kind == "kick":
        x = sine(48*t + 3.7*(1-np.exp(-44*t)) + .36*(1-np.exp(-520*t)))
        x = np.tanh(1.8*x)*np.exp(-9*t) + .23*n*np.exp(-280*t)
    elif kind == "snare":
        x = .85*sine(187*t + .62*(1-np.exp(-160*t)))*np.exp(-23*t)
        x += .36*sine(321*t)*np.exp(-32*t)
        x += .74*filt(n, [1300,10100], "bandpass")*np.exp(-16*t)
        x = np.tanh(1.6*x)
    elif kind == "tom":
        x = sine(t*101 + 1.1*(1-np.exp(-45*t)))*np.exp(-11*t)
    else:
        metal = sum(sine(t*f) for f in [4713,5654,6114,8143,9383])
        x = filt(n, 7100, "highpass")*.64 + metal*.075
        x *= np.exp(-dict(hat=53,open=14,crash=2.65)[kind]*t)
    return fade(t,.0007,.014)*x

@lru_cache(None)
def synth(kind, midi, samples):
    t = np.arange(samples)/SR
    f = 440 * 2**((midi-69)/12)
    p = t*f
    if kind == "bass":
        # Centered sub and a pair of driven detuned oscillators.
        mid = saw(p*2.01)+saw(p*1.99+.12)+.45*sine(p*3)
        x = .78*sine(p)+.35*filt(np.tanh(1.45*mid), 870)
        return x*fade(t,.004,.026)
    if kind in ("left","right"):
        det = .997 if kind=="left" else 1.003
        q = det*p + .08*(1-np.exp(-t*180))
        chord = saw(q)+.78*saw(q*1.4983+.3)+.34*sine(q*2)
        x = filt(np.tanh(3.2*filt(chord,1800)), [116,3250],"bandpass")
        return x*fade(t,.002,.024)*(.54+.46*np.exp(-18*t))
    if kind == "arp":
        x = sine(p+.38*sine(2*p)*np.exp(-17*t))+.22*sine(p*2)
        return x*fade(t,.003,.025)*np.exp(-13*t)
    if kind == "strings":
        x = sum(saw(p*k+.17*i) for i,k in enumerate([.987,.996,1,1.006,1.013]))*.28
        return filt(x,1380)*fade(t,.085,.14)
    q = p+.017*sine(5.7*t)*np.minimum(1,t/.16)
    x = .38*sine(q)+.25*saw(q*1.006)+.25*saw(q*.994+.13)+.24*sine(q*2)
    return filt(np.tanh(1.45*x),3500)*fade(t,.008,.028)*(.74+.26*np.exp(-t*16))

# Relative scale degrees measured in semitones; sixteenth-note offsets and lengths.
IRON = [
    [(0,12,3),(3,12,1),(6,19,2),(8,17,3),(12,15,2),(14,14,2)],
    [(0,12,5),(6,7,2),(10,10,2),(12,12,4)],
    [(0,15,3),(3,17,1),(6,19,4),(10,22,2),(12,19,3)],
    [(0,17,4),(6,15,2),(8,14,3),(12,10,2),(14,14,2)],
]
VOLT = [
    [(0,19,3),(3,22,2),(6,24,4),(11,19,2),(14,15,2)],
    [(0,17,4),(5,19,1),(6,17,2),(10,14,4)],
    [(0,15,2),(3,19,3),(6,22,3),(10,24,2),(13,26,3)],
    [(0,22,5),(6,19,3),(10,17,2),(12,14,2),(14,10,2)],
]

def render(fast):
    bpm,tonic,filename = (174,29,"voltage") if fast else (148,26,"overdrive")
    unit = 15/bpm
    size = round(32*16*unit*SR)
    beat,band,lead = [np.zeros((size,2),dtype="f") for _ in range(3)]
    pump = np.ones(size,dtype="f")
    kit = {k:drum(k) for k in ["kick","snare","tom","hat","open","crash"]}
    def put(track, at, x, amp, pan=0):
        start = round(at*unit*SR)%size
        length = min(len(x),size-start)
        for ch,level in enumerate([1-pan,1+pan]):
            v = x*(amp*np.sqrt(level))
            track[start:start+length,ch] += v[:length]
            if length<len(x):
                track[:len(x)-length,ch] += v[length:]
    for bar in range(32):
        b = bar*16
        part = bar//8
        fill = bar%8==7
        variation = bar%4
        chord = ([0,-4,3,-2,0,-4,3,5] if fast else [0,0,-4,-2,0,3,-4,-2])[bar%8]
        if part==2:
            chord=[-4,-2,0,3,-4,-2,5,7][bar%8]
        root=tonic+chord
        def hit(pos,kind,amp,pan=0):
            put(beat,b+pos,kit[kind],amp,pan)
        def note(pos,kind,n,length,amp,pan=0):
            x=synth(kind,n,round(length*unit*SR))
            put(lead if kind in ("lead","arp") else band,b+pos,x,amp,pan)

        kicks = ([0,10] if variation%2==0 else [0,7,10,14]) if fast else [0,3,6,8,10]
        if not fast and variation%2: kicks=[0,2,5,8,11,14]
        if part==2 and variation<2: kicks=[0,6,10]
        if fill: kicks=[0,3,6,8,14,15]
        for i in kicks:
            hit(i,"kick",.83 if i%4==0 else .68)
            start=round((b+i)*unit*SR)
            env=1-.7*np.exp(-time(.23)*18)
            n=min(size-start,len(env))
            pump[start:start+n]=np.minimum(pump[start:start+n],env[:n])
        for i in ([8] if part==2 and variation<2 else [4,12]):
            hit(i,"snare",.65)
        if fast:
            hit(7.07,"snare",.14,-.24)
            hit(15,"snare",.16,.25)
        for i in range(0,16,1 if fast or part==3 else 2):
            hit(i,"open" if i%8==2 else "hat",.155 if i%4==2 else .09 if i%2==0 else .046,
                .38 if i%4 else -.24)
        if bar%4==0: hit(0,"crash",.22,-.35)
        if fill:
            for j,i in enumerate([9,10,11,13,14,15,15.5]):
                hit(i,"snare" if j>2 else "tom",.19+j*.055,j*.17-.6)
            hit(15,"open",.2)
        # Alternating distorted power-chord riff and syncopated breakbeat bass.
        rhythm = ([0,3,6,10,12,14] if variation%2==0 else [0,2,5,7,10,14]) if fast else kicks+[12]
        rhythm = sorted(set(rhythm))
        for j,i in enumerate(rhythm):
            length=(rhythm+[16])[j+1]-i
            pitch = root+(12 if fast and j%3==1 else 7 if i==14 and variation%2 else 0)
            note(i,"bass",pitch,max(.75,length-.08),.54)
            if not fast or (part==3 and i%4==0):
                for side,pan in [("left",-.79),("right",.79)]:
                    note(i,side,root+12,min(length,2.7),.195,pan)
        if part in (1,2,3) or fast:
            for n,pan in [(12,-.48),(19,.51),(24,0)]:
                note(0,"strings",root+n,16,.115,pan)
        if fast or part!=0:
            for i in range(0,16,2):
                note(i,"arp",root+[24,31,36,31,24,36,31,43][i//2],1.96,.13,-.38 if i%4 else .38)
        phrase=(VOLT if fast else IRON)[variation]
        if part==2:
            phrase=[(0,12+chord,6),(7,19+chord,4),(12,24+chord,4)]
        for i,n,l in phrase:
            if fill and i>=12: continue
            note(i,"lead",tonic+12+n,l,.254)
            if part in (1,3):
                note(i,"lead",tonic+n,l,.14,-.27)
                if part==3: note(i,"lead",tonic+n+19,l,.076,.33)

    for delay,amp in [(3,.18),(6,.085),(9,.045)]:
        band+=np.roll(lead[:,::-1],round(unit*SR*delay),axis=0)*amp
    mix=beat+band*pump[:,None]+lead*(.65+.35*pump[:,None])
    mix=filt(mix,32,"highpass")
    mix=np.tanh(mix*1.28)
    mix*=.82/np.max(np.abs(mix))
    path=Path(__file__).with_name(filename+".mp3")
    sf.write(path,mix,SR,compression_level=.6)
    print(filename, len(mix)/SR, "s", round(10*np.log10(np.mean(mix**2)),2), "dB")

if __name__=="__main__":
    render(False)
    render(True)
