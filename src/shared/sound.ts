"use client";

let audioContext: AudioContext | null = null;

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const win = window as Window &
    typeof globalThis & {
      webkitAudioContext?: typeof AudioContext;
    };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export function prepareAudio(): Promise<AudioContext | null> | null {
  if (typeof document === "undefined" || document.hidden) return null;
  const Context = getAudioContextConstructor();
  if (!Context) return null;
  try {
    if (!audioContext || audioContext.state === "closed") {
      audioContext = new Context();
    }
    const context = audioContext;
    if (context.state === "running") return Promise.resolve(context);
    return context.resume().then(
      () => context,
      () => null,
    );
  } catch {
    return null;
  }
}

function playTone(
  context: AudioContext | null,
  from: number,
  to: number,
  duration: number,
  level: number,
  delay = 0,
) {
  if (!context || context.state !== "running" || document.hidden) return;
  const oscillator = context.createOscillator();
  const volume = context.createGain();
  const start = context.currentTime + delay;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + duration);
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(level, start + 0.008);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(volume).connect(context.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    volume.disconnect();
  };
  oscillator.start(start);
  oscillator.stop(start + duration);
}

export function playDeleteSound(ready = prepareAudio()) {
  ready
    ?.then((context) => playTone(context, 445, 275, 0.12, 0.045))
    .catch(() => {});
}

export function playPublishSound(ready = prepareAudio()) {
  ready
    ?.then((context) => {
      playTone(context, 523.25, 587.33, 0.09, 0.04, 0);
      playTone(context, 659.25, 783.99, 0.15, 0.045, 0.075);
    })
    .catch(() => {});
}
