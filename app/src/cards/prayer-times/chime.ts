/** Three soft sine notes (the E minor triad: E, G and B), each with a short attack and a long fade; synthesised, no audio file. */
const NOTES = [659.25, 783.99, 987.77];
const STEP_SECONDS = 0.22;
const NOTE_SECONDS = 1.4;
/** How long a blocked context may stay suspended before it is closed. */
export const RESUME_WAIT_MS = 3000;

/** Plays the chime. A browser that blocks audio before a user gesture leaves the context suspended or rejects: then nothing sounds and nothing is raised. */
export function playChime(): void {
  try {
    const context = new AudioContext();
    const play = () => {
      const start = context.currentTime;
      NOTES.forEach((frequency, index) => {
        const at = start + index * STEP_SECONDS;
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, at);
        gain.gain.linearRampToValueAtTime(0.12, at + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, at + NOTE_SECONDS);
        oscillator.connect(gain);
        gain.connect(context.destination);
        oscillator.start(at);
        oscillator.stop(at + NOTE_SECONDS);
      });
      setTimeout(() => void context.close().catch(() => {}), (NOTES.length * STEP_SECONDS + NOTE_SECONDS) * 1000 + 200);
    };
    if (context.state === 'running') {
      play();
      return;
    }
    let gaveUp = false;
    const giveUp = () => {
      gaveUp = true;
      void context.close().catch(() => {});
    };
    const wait = setTimeout(giveUp, RESUME_WAIT_MS);
    context.resume().then(
      () => {
        clearTimeout(wait);
        if (!gaveUp) play();
      },
      () => {
        clearTimeout(wait);
        giveUp();
      },
    );
  } catch {
    // No Web Audio, or blocked: stay silent.
  }
}
