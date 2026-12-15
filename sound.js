// One local, gesture-activated mix. Limit repeated sounds at high playback rates.
const sound = (() => {
  let ctx,
    mix,
    noise,
    muted = false;
  const next = new Map();
  function enable() {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        mix = ctx.createGain();
        mix.gain.value = muted ? 0 : 0.28;
        mix.connect(ctx.destination);
        noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
        const wave = noise.getChannelData(0);
        for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {
      ctx = null;
    }
  }
  function tone(f, to, len, amount, type = "sine", delay = 0) {
    const t = ctx.currentTime + delay,
      env = ctx.createGain();
    env.connect(mix);
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(amount, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + len);
    let src;
    if (type === "noise") {
      src = ctx.createBufferSource();
      src.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.frequency.value = f;
      src.connect(filter);
      filter.connect(env);
    } else {
      src = ctx.createOscillator();
      src.type = type;
      src.frequency.setValueAtTime(f, t);
      src.frequency.exponentialRampToValueAtTime(to, t + len);
      src.connect(env);
    }
    src.start(t);
    src.stop(t + len);
  }
  function play(kind) {
    if (muted || !ctx || ctx.state !== "running" || ctx.currentTime < (next.get(kind) || 0)) return;
    next.set(kind, ctx.currentTime + (kind === "bounce" ? 0.09 : 0.055));
    switch (kind) {
      case "shot":
        tone(245, 54, 0.15, 0.34, "triangle");
        tone(2100, 1, 0.07, 0.16, "noise");
        break;
      case "hit":
        tone(145, 38, 0.24, 0.55);
        tone(1250, 1, 0.21, 0.38, "noise");
        break;
      case "ko":
        tone(110, 30, 0.48, 0.68);
        tone(850, 1, 0.46, 0.6, "noise");
        break;
      case "bounce":
        tone(1260, 760, 0.085, 0.11);
        break;
      case "pick":
        tone(660, 830, 0.14, 0.24);
        tone(990, 1250, 0.16, 0.2, "sine", 0.06);
        break;
      case "win":
      case "start":
        (kind === "win" ? [392, 494, 587, 784, 988, 1175] : [330, 494, 660]).forEach((f, i) =>
          tone(f, f, 0.32, 0.3, "triangle", i * 0.09),
        );
        break;
    }
  }
  return {
    enable,
    play,
    get ctx() {
      return ctx;
    },
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      if (!muted) enable();
      if (mix) mix.gain.setTargetAtTime(muted ? 0 : 0.28, ctx.currentTime, 0.012);
    },
  };
})();
