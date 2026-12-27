// Soft sounds made on the spot, no recordings. Silent until someone turns it on.
const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];

export function createSound() {
  let on = false, box = null;

  function build() {
    const ctx = new AudioContext(), out = ctx.createGain(), noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    out.gain.value = 0; out.connect(ctx.destination);
    const samples = noise.getChannelData(0); for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const hiss = (type, frequency, Q) => {
      const from = new AudioBufferSourceNode(ctx, { buffer: noise, loop: true }), filter = new BiquadFilterNode(ctx, { type, frequency, Q }), gain = new GainNode(ctx, { gain: 0 });
      from.connect(filter).connect(gain).connect(out); from.start();
      return { filter, gain };
    };
    return { ctx, out, breath: hiss('bandpass', 700, 0.6), rub: hiss('bandpass', 2300, 5) };
  }
  const ease = (param, to, seconds) => param.setTargetAtTime(to, box.ctx.currentTime, seconds);
  function tone(frequency, loud, seconds) {
    if (!on) return;
    const t = box.ctx.currentTime, o = new OscillatorNode(box.ctx, { frequency }), g = new GainNode(box.ctx, { gain: 0 });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g).connect(box.out); o.start(t); o.stop(t + seconds);
  }
  return {
    async toggle() {
      box ??= build();
      on = !on;
      if (on) await box.ctx.resume();
      ease(box.out.gain, on ? 0.8 : 0, 0.05);
      return on;
    },
    breath(strength) { if (on) { ease(box.breath.gain.gain, strength * 0.16, 0.12); ease(box.breath.filter.frequency, 520 + strength * 500, 0.3); } },
    rub(speed) { if (on) { const s = Math.min(1, speed); ease(box.rub.gain.gain, s * 0.07, 0.04); ease(box.rub.filter.frequency, 1700 + s * 1500, 0.06); } },
    drip() { tone(1250 + Math.random() * 500, 0.05, 0.12); },
    chime() { NOTES.forEach((f, i) => setTimeout(() => { tone(f, 0.07, 2.4); tone(f * 2.01, 0.018, 1.6); }, i * 130)); },
    track() { if (!on) return null; const to = box.ctx.createMediaStreamDestination(); box.out.connect(to); return to.stream.getAudioTracks()[0]; },
  };
}
