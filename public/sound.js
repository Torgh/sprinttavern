// Recordings from /sounds, all CC0: see /sounds/CREDITS.txt. They are fetched only when
// somebody turns the sound on.
const VARIANTS = {
  card: ["card-1", "card-2", "card-3"],
  hit: ["hit-1", "hit-2", "hit-3", "hit-4"],
  mug: ["mug-1", "mug-2"],
  die: ["die-1", "die-2"],
  cry: ["cry-1", "cry-2", "cry-3"],
  feast: ["feast-1", "feast-2"],
  burp: ["burp-1", "burp-2"],
};
const SINGLE = [
  "drums", "stomp", "crack", "fog", "applause", "cheer", "coins", "bell", "pound", "coin", "bottle", "tomato",
  "rat", "slime", "mimic", "ogre", "kraken", "wyrm",
];
export const SOUND_FILES = [...SINGLE, ...Object.values(VARIANTS).flat()];

const buffers = new Map();
let context = null;
let output = null;
let enabled = false;

/** Resolves when the recordings are ready. Browsers stay silent until the page is used. */
export async function setSound(on) {
  enabled = on;
  if (!on) {
    context?.suspend();
    return;
  }
  if (context) {
    wake();
    return;
  }
  if (!window.AudioContext) return;
  context = new AudioContext();
  output = context.createDynamicsCompressor(); // Keeps thirty hits at once from distorting.
  const volume = context.createGain();
  volume.gain.value = 0.6;
  output.connect(volume).connect(context.destination);
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, wake);
  wake();
  await Promise.all(SOUND_FILES.map(async (file) => {
    try {
      const response = await fetch(`/sounds/${file}.mp3`);
      buffers.set(file, await context.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // The game works without it.
    }
  }));
}

function wake() {
  if (enabled && context.state === "suspended") context.resume();
}

/** Every play differs a little in pitch, so repeated sounds do not seem mechanical. */
function sample(name, { volume = 1, delay = 0, rate = 1, stopAfter = 0 } = {}) {
  const files = VARIANTS[name] ?? [name];
  const buffer = buffers.get(files[Math.floor(Math.random() * files.length)]);
  if (!buffer) return;
  const at = context.currentTime + delay;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate * (0.95 + Math.random() * 0.1);
  const gain = context.createGain();
  gain.gain.value = volume;
  source.connect(gain).connect(output);
  source.start(at);
  if (stopAfter) {
    gain.gain.setValueAtTime(volume, at + stopAfter);
    gain.gain.linearRampToValueAtTime(0, at + stopAfter + 0.15);
    source.stop(at + stopAfter + 0.15);
  }
}

const SCENES = {
  drums: (seconds) => sample("drums", { stopAfter: seconds }),
  appear: (monster) => sample(monster),
  hit: () => sample("hit", { volume: 0.7 }),
  stands(monster) {
    sample("stomp");
    sample(monster, { delay: 0.05, rate: 0.85, volume: 1.2 });
  },
  slain() {
    sample("stomp", { volume: 0.7 });
    sample("coins", { delay: 0.15, volume: 0.6 });
    sample("coins", { delay: 0.5, volume: 0.5 });
    sample("cheer", { delay: 0.1, volume: 0.7 });
    sample("applause", { delay: 0.25, volume: 0.8 });
  },
};

export function play(name, ...args) {
  if (!enabled || context?.state !== "running" || document.hidden) return;
  if (SCENES[name]) SCENES[name](...args);
  else sample(name);
}
