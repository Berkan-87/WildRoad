// Web Audio: vitesli, "pat pat" titreşimli arazi aracı motoru.
// Frekanslar telefon hoparlöründe duyulacak aralıkta (25-280 Hz, harmoniklerle).
export function createAudio() {
  let ctx = null, master = null, noiseBuf = null;
  let oscs = [], lfo = null, filter = null, engineGain = null, noiseGain = null, windGain = null;
  let started = false;

  function noiseSource(loop) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = loop;
    return s;
  }

  function node(type, props) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = props.freq;
    f.Q.value = props.q ?? 1;
    return f;
  }

  function gain(v, to) {
    const g = ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    master = gain(0.8, comp);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // --- MOTOR ---
    engineGain = gain(0.0001, master);
    filter = node("lowpass", { freq: 500, q: 1.5 });
    filter.connect(engineGain);

    // silindir ateşlemesi: ses seviyesi hızlıca dalgalanır
    const pulse = gain(0.65, filter);
    lfo = ctx.createOscillator();
    lfo.type = "sawtooth";
    lfo.frequency.value = 25;
    const depth = gain(0.35);
    lfo.connect(depth);
    depth.connect(pulse.gain);
    lfo.start();

    // hafif bozulma: daha hırıltılı, gerçekçi ton
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(512);
    for (let i = 0; i < 512; i++) curve[i] = Math.tanh(((i / 255.5) - 1) * 2.5);
    shaper.curve = curve;
    shaper.connect(pulse);

    oscs = [["sawtooth", 1, 0.5], ["square", 0.5, 0.35], ["triangle", 2.01, 0.25]].map(([type, ratio, vol]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = 50 * ratio;
      o.connect(gain(vol, shaper));
      o.start();
      return { o, ratio };
    });

    const rough = noiseSource(true);
    const roughFilter = node("bandpass", { freq: 180, q: 0.8 });
    noiseGain = gain(0.0001, pulse);
    rough.connect(roughFilter);
    roughFilter.connect(noiseGain);
    rough.start();

    // --- RÜZGAR / LASTİK SESİ ---
    const wind = noiseSource(true);
    const windFilter = node("bandpass", { freq: 600, q: 0.6 });
    windGain = gain(0.0001, master);
    wind.connect(windFilter);
    windFilter.connect(windGain);
    wind.start();
  }

  function resume() {
    ensure();
    if (ctx && ctx.state === "suspended") ctx.resume();
    started = true;
  }

  function update(speed, gas, brake) {
    if (!ctx || !started) return;
    const u = Math.abs(speed);
    // 4 vites: her viteste devir yükselir, vites atınca düşer
    const gear = Math.min(3, Math.floor(u / 4));
    const inGear = Math.min(1.5, (u - gear * 4) / 4);
    const rpm = (gear === 0 ? inGear : 0.35 + inGear * 0.65) + (gas ? 0.2 : 0);
    const freq = 50 + rpm * 70;
    const t = ctx.currentTime;

    oscs.forEach(({ o, ratio }) => o.frequency.setTargetAtTime(freq * ratio, t, 0.08));
    lfo.frequency.setTargetAtTime(freq / 2, t, 0.08);
    filter.frequency.setTargetAtTime(350 + rpm * 500 + (gas ? 400 : 0), t, 0.1);
    engineGain.gain.setTargetAtTime(gas ? 0.3 : 0.16, t, 0.1);
    noiseGain.gain.setTargetAtTime(gas ? 0.5 : 0.25, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.08, u * 0.005), t, 0.15);
  }

  function burst(freq, len, vol) {
    const t = ctx.currentTime;
    const f = node("lowpass", { freq });
    const g = gain(vol, master);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    const s = noiseSource(false);
    s.connect(f);
    f.connect(g);
    s.start(t, Math.random());
    s.stop(t + len);
  }

  function tone(type, from, to, at, len, vol) {
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + len);
    const g = gain(0.0001, master);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g);
    o.start(t);
    o.stop(t + len + 0.05);
  }

  function crash(intensity = 1) {
    if (!ctx || !started) return;
    burst(500 + intensity * 400, 0.3, Math.min(0.7, 0.35 * intensity));
    tone("sine", 140, 45, 0, 0.25, 0.4); // tok darbe
  }

  function success() {
    if (!ctx || !started) return;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => tone("triangle", f, f, i * 0.1, 0.4, 0.2));
  }

  function fail() {
    if (!ctx || !started) return;
    tone("sawtooth", 220, 60, 0, 0.65, 0.2);
  }

  function silence() {
    if (!ctx) return;
    const t = ctx.currentTime;
    engineGain.gain.setTargetAtTime(0.0001, t, 0.05);
    windGain.gain.setTargetAtTime(0.0001, t, 0.05);
  }

  return { resume, update, crash, success, fail, silence };
}