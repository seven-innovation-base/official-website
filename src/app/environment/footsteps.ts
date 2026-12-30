import type { Character } from "./avatar";

type Shoes = Character | "first";

// A heel impact, a softer sole tap and a short scrape on the hard indoor floor.
function shoeSample(context: AudioContext, kind: Shoes) {
  const heel = kind === "pianist";
  const rate = context.sampleRate;
  const sample = context.createBuffer(1, Math.ceil(rate * 0.23), rate);
  const data = sample.getChannelData(0);
  let low = 0,
    mid = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate,
      toe = Math.max(0, t - 0.051);
    const noise = Math.random() * 2 - 1;
    low += (noise - low) * 0.031;
    mid += (noise - mid) * 0.24;
    const impact = Math.min(1, t * 950) * Math.exp(-t * 33);
    const follow = Math.min(1, toe * 300) * Math.exp(-toe * 39);
    const thump = Math.sin(2 * Math.PI * (103 * t + 0.8 * (1 - Math.exp(-70 * t))));
    const tap = heel ? 0.43 * Math.sin(t * 2 * Math.PI * 1240) + noise * 0.43 : mid * 0.56;
    data[i] =
      (low * 1.35 + thump * 0.25) * (impact + follow * 0.45) +
      tap * Math.exp(-t * 173) +
      mid * follow * 0.46 +
      noise * t * Math.exp(-t * 19) * 1.6;
  }
  return sample;
}

export function createFootsteps() {
  let context: AudioContext | undefined;
  let left = false;
  const samples = new Map<Shoes, AudioBuffer>();
  return {
    unlock() {
      if (!window.AudioContext) return;
      context ??= new AudioContext({ latencyHint: "interactive" });
      if (context.state === "suspended") void context.resume().catch(() => {});
    },
    play(kind: Shoes, speed: number, volume: number) {
      if (!volume || context?.state !== "running") return;
      const sample = samples.get(kind) ?? shoeSample(context, kind);
      samples.set(kind, sample);
      const source = context.createBufferSource();
      source.buffer = sample;
      const pitch = kind === "chibi" ? 1.16 : kind === "pianist" ? 1.04 : 0.94;
      source.playbackRate.value = pitch * (0.94 + Math.random() * 0.12);
      const gain = context.createGain();
      gain.gain.value = volume * Math.min(1, 0.4 + speed * 0.22) * (0.88 + Math.random() * 0.12);
      const pan = context.createStereoPanner();
      pan.pan.value = left ? -0.14 : 0.14;
      left = !left;
      source.connect(gain).connect(pan).connect(context.destination);
      source.start();
    },
    dispose() {
      void context?.close();
      samples.clear();
    },
  };
}
