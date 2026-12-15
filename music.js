// Eight-bar scores indexed by arena skin. Offsets are semitones from each tonic.
// A second pass answers the melody an octave down, with a different bass figure.
const scores = [
  { name:"离轨", bpm:92, root:38, chords:[0,-4,-2,-5,0,3,-4,-2],
    notes:[12,19,15,14,10,12,7,10, 12,15,19,22,19,14,15,10],
    rhythm:[0,3,6,10], beat:[0,6,12], voice:"sine", arp:[0,7,14,19] },
  { name:"地心锻火", bpm:112, root:33, chords:[0,0,1,-2,0,3,1,-2],
    notes:[12,13,7,10,12,7,3,1, 12,15,13,12,7,8,10,7],
    rhythm:[0,2,6,8,14], beat:[0,3,8,11,14], voice:"triangle", arp:[0,7,12,7] },
  { name:"蓝冰回廊", bpm:76, root:41, chords:[0,3,-5,-2,0,-4,3,-2],
    notes:[19,24,26,27,22,19,14,17, 15,19,24,22,19,15,14,12],
    rhythm:[0,6,10], beat:[0,10], voice:"bell", arp:[12,19,24,31] },
  { name:"相位漂移", bpm:124, root:36, chords:[0,-2,3,-5,0,7,5,3],
    notes:[12,7,15,10,19,17,14,10, 12,15,22,19,17,19,14,15],
    rhythm:[2,5,8,11,14], beat:[0,4,8,12], voice:"triangle", arp:[12,19,12,24] },
  { name:"流沙之下", bpm:97, root:35, chords:[0,1,0,-2,5,1,-2,0],
    notes:[12,13,16,17,19,20,16,13, 12,7,8,13,16,13,10,7],
    rhythm:[0,3,5,9,12], beat:[0,6,9,14], voice:"pluck", arp:[0,12,7,19] },
  { name:"绿潮", bpm:86, root:40, chords:[0,5,7,3,0,-2,-5,5],
    notes:[12,15,17,19,22,19,17,10, 7,12,15,19,17,15,10,12],
    rhythm:[0,4,7,12], beat:[0,7,10], voice:"pluck", arp:[7,12,19,24] },
];

function scorePlayer(ctx,mix,noise) {
  let index=-1, bus, timer, step=0, when, echo;
  const freq = n => 440 * 2**((n-69)/12);
  function playNote(t,hz,len,level,mode,attack=.008,pan=0) {
    const env=ctx.createGain(), stereo=ctx.createStereoPanner();
    stereo.pan.value=pan;
    env.connect(stereo); stereo.connect(bus);
    if (mode==="bell" || mode==="pluck" || pan>0) stereo.connect(echo);
    env.gain.setValueAtTime(0,t);
    env.gain.linearRampToValueAtTime(level,t+attack);
    env.gain.exponentialRampToValueAtTime(.00005,t+len);
    if(mode==="hat") {
      const src=ctx.createBufferSource(), high=ctx.createBiquadFilter();
      high.type="highpass"; high.frequency.value=5200;
      src.buffer=noise; src.connect(high).connect(env);
      src.start(t);src.stop(t+len);
      return;
    }
    const parts=mode==="bell"?[[1,1],[2.01,.26],[3.96,.11]]:
      mode==="pluck"?[[1,1],[2,.28],[3,.16]]:mode==="pad"?[[1,.6],[1.004,.55]]:[[1,1]];
    for(const [ratio,amp] of parts) {
      const src=ctx.createOscillator(), harmonic=ctx.createGain();
      src.type=mode==="triangle"?"triangle":"sine";
      src.frequency.setValueAtTime(hz*ratio,t);
      if(mode==="kick") src.frequency.exponentialRampToValueAtTime(46,t+.13);
      harmonic.gain.value=amp;
      src.connect(harmonic).connect(env);
      src.start(t);src.stop(t+len+.005);
    }
  }
  function schedule(){
    const s=scores[index], d=15/s.bpm;
    if(when<ctx.currentTime) when=ctx.currentTime+.025;
    while(when < ctx.currentTime+.21) {
      const bar=Math.floor(step/16)%8, i=step%16, reply=step%256>=128;
      const root=s.root+s.chords[bar], t=when;
      if(i===0) {
        for(const n of [12,19,24]) playNote(t,freq(root+n),d*23,.039,"pad",d*3,n===19?-.4:.35);
        playNote(t,freq(root),d*15,.102,"sine",.025);
      }
      if(i===8 || (reply && i===13)) playNote(t,freq(root+(i===8?0:7)),d*5,.067,"triangle");
      if(s.rhythm.includes(i)) {
        const k=s.rhythm.indexOf(i);
        playNote(t,freq(root+s.arp[(bar+k)%4]),d*4,.054,"pluck",.009,-.32);
      }
      if(i===0 || i===8 || (i===14 && bar%2)){
        const n=s.notes[(bar*2+(i?1:0))%16];
        playNote(t,freq(s.root+n+(reply?0:12)),d*(i===14?3:10),.080,s.voice,.017,.27);
      }
      if(s.beat.includes(i)) playNote(t,130,.32,.115,"kick");
      if(i%4===2 && index!==2) playNote(t,0,.091,.024,"hat",.002,-.25);
      step++; when+=d;
    }
  }
  function stop(){
    clearInterval(timer);
    if(!bus) return;
    const old=bus;
    old.gain.setTargetAtTime(0,ctx.currentTime,.05);
    setTimeout(()=>old.disconnect(),350);
    bus=null;
  }
  return {
    select(id,active){
      if(id!==index){stop();index=id;step=0;}
      if(!active) {stop();return;}
      if(bus || !scores[id]) return;
      bus=ctx.createGain();bus.connect(mix);
      bus.gain.value=0;bus.gain.setTargetAtTime([1.08,.87,1,.90,1.07,1.06][id],ctx.currentTime,.12);
      echo=ctx.createDelay(1);
      echo.delayTime.value=45/scores[id].bpm;
      const wet=ctx.createGain();wet.gain.value=.22;
      echo.connect(wet).connect(bus);
      when=ctx.currentTime+.045;
      schedule();timer=setInterval(schedule,70);
    },
    get track(){return bus ? scores[index].name : null;}
  };
}