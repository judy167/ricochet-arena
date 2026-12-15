// One local, gesture-activated mix. Limit repeated sounds at high playback rates.
const sound = (() => {
  let ctx, effects, noise, player;
  const channels = {
    music: { volume: .5, previous: .5, trim: .415 },
    effects: { volume: .5, previous: .5, trim: 1.0 },
  };
  function setVolume(key, value) {
    const channel = channels[key];
    if (!channel || !Number.isFinite(value)) return;
    channel.volume = Math.min(1, Math.max(0,value));
    if (channel.volume) channel.previous = channel.volume;
    if (channel.node) {
      const gain = channel.node.gain, t = ctx.currentTime;
      gain.cancelScheduledValues(t);
      gain.setValueAtTime(gain.value, t);
      gain.linearRampToValueAtTime(channel.volume * channel.trim, t + .018);
    }
  }
  const next = new Map();
  function enable() {
    try {
      if (!ctx) {
        ctx = new AudioContext();
        const mix = ctx.createGain();
        mix.gain.value = .28 * 3;
        // Preserve the master gain and soften only near-clipping peaks.
        const limiter=ctx.createDynamicsCompressor();
        limiter.threshold.value=-5;
        limiter.knee.value=2;
        limiter.ratio.value=14;
        limiter.attack.value=.002;
        limiter.release.value=.12;
        // Leave normal signals untouched and round off simultaneous transients.
        const headroom = ctx.createGain(), peaks = ctx.createWaveShaper();
        headroom.gain.value = .25;
        peaks.curve = Float32Array.from({length: 4097}, (_,i) => {
          const x = (i - 2048) / 512;
          if (Math.abs(x) <= .74) return x;
          return Math.sign(x) * (.74 + .21 * Math.tanh((Math.abs(x)-.74) / .21));
        });
        mix.connect(limiter).connect(headroom).connect(peaks).connect(ctx.destination);
        noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.5), ctx.sampleRate);
        const wave = noise.getChannelData(0);
        for (let i = 0; i < wave.length; i++) wave[i] = Math.random() * 2 - 1;
        for (const channel of Object.values(channels)) {
          channel.node = ctx.createGain();
          channel.node.gain.value = channel.volume * channel.trim;
          channel.node.connect(mix);
        }
        effects = channels.effects.node;
        player = scorePlayer(ctx, channels.music.node);
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {
      ctx = null;
    }
  }
  function tone(f, to, len, amount, type = "sine", delay = 0) {
    const t = ctx.currentTime + delay,
      env = ctx.createGain();
    env.connect(effects);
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
    if (!channels.effects.volume || !ctx || ctx.state !== "running" || ctx.currentTime < (next.get(kind) || 0)) return;
    next.set(kind, ctx.currentTime + (kind === "bounce" ? 0.14 : kind === "hit" ? 0.115 : 0.085));
    switch (kind) {
      case "shot":
        tone(245, 54, 0.18, 0.47, "triangle");
        tone(2600, 1, 0.095, 0.24, "noise");
        break;
      case "hit":
        tone(145, 38, 0.24, 0.55);
        tone(1700, 1, 0.21, 0.45, "noise");
        break;
      case "ko":
        tone(110, 30, 0.48, 0.68);
        tone(850, 1, 0.46, 0.6, "noise");
        break;
      case "bounce":
        tone(1260, 760, 0.10, 0.16);
        break;
      case "pick":
        tone(660, 830, 0.14, 0.24);
        tone(990, 1250, 0.16, 0.2, "sine", 0.06);
        break;
      case "heal":
        tone(523, 659, 0.14, 0.24, "sine");
        tone(784, 1046, 0.2, 0.22, "sine", 0.07);
        break;
      case "backstab":
        tone(880, 220, 0.2, 0.45, "sawtooth");
        tone(1600, 420, 0.16, 0.3, "triangle", 0.03);
        break;
      case "lightning":
        tone(1400, 320, 0.16, 0.28, "sawtooth");
        tone(3400, 600, 0.14, 0.24, "noise");
        break;
      case "freeze":
        tone(1900, 1100, 0.22, 0.26, "sine");
        tone(2400, 1600, 0.18, 0.18, "triangle", 0.04);
        break;
      case "ammo":
        tone(440, 880, 0.18, 0.25, "triangle");
        tone(660, 1320, 0.22, 0.2, "sine", 0.07);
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
    setVolume,
    volume(key) { return channels[key].volume; },
    get track() { return player?.track; },
    music(id, active) { return player?.select(id, active); },
    toggle(key) {
      const channel = channels[key];
      setVolume(key, channel.volume ? 0 : channel.previous);
    },
  };
})();
