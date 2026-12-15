// Map groups share a score. Resume the last phrase when a map comes back,
// so fast-forwarding a series doesn't repeat just the opening four bars.
const scores = [
  { name: "超载", bpm: 148, file: "overdrive" },
  { name: "高压电流", bpm: 174, file: "voltage" },
];
const skinScore = [1, 0, 1, 1, 0, 0];

function scorePlayer(ctx, output) {
  const buffers = new Map();
  const offsets = [0, 0];
  let wanted = -1, current = null, request = 0;

  function decode(id) {
    if (!buffers.has(id)) {
      const bytes = Uint8Array.from(atob(musicData[scores[id].file]), ch => ch.charCodeAt(0));
      buffers.set(id, ctx.decodeAudioData(bytes.buffer));
    }
    return buffers.get(id);
  }
  function fadeOut() {
    if (!current) return;
    const { source, gain, start, id } = current;
    const t = ctx.currentTime;
    offsets[id] = (offsets[id] + Math.max(0, t - start)) % source.buffer.duration;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setTargetAtTime(0, t, .026);
    source.stop(t + .16);
    current = null;
  }
  async function select(skin, active) {
    const id = active ? (skinScore[skin] ?? 0) : -1;
    if (wanted === id) return;
    wanted = id;
    const token = ++request;
    if (id < 0) return fadeOut();
    try {
      const buffer = await decode(id);
      if (token !== request) return;
      fadeOut();
      const source = ctx.createBufferSource(), gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.connect(gain).connect(output);
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      const start = ctx.currentTime;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(1, start, .025);
      source.start(start, offsets[id]);
      current = { source, gain, start, id };
    } catch (error) {
      buffers.delete(id);
      if (token === request) { wanted = -1; fadeOut(); }
      console.warn("配乐解码失败", error);
    }
  }
  return { select, get track() { return current ? scores[current.id].name : null; } };
}
