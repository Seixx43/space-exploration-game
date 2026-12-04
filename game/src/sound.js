// Sound, synthesized only: every tone is a WebAudio oscillator, so the game ships no
// audio files and loads nothing. In a headless browser (screenshots) there is no gesture
// to unlock audio with, so every call is guarded and silently does nothing there.

export function createSound() {
  let context = null;
  let thrustNodes = null;

  /** Call from a user gesture (key or click) so the browser lets audio start. */
  function unlock() {
    try {
      if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
      if (context.state === 'suspended') context.resume();
    } catch {
      context = null;
    }
  }

  function tone(frequency, seconds, type, gainValue, slideTo) {
    if (!context) return;
    try {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, context.currentTime);
      if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, context.currentTime + seconds);
      gain.gain.setValueAtTime(gainValue || 0.08, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + seconds);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + seconds);
    } catch {
      // Audio is decoration: a failure never stops the game.
    }
  }

  /** The scan answers with a rising ping. */
  function playScanPing() {
    tone(880, 0.5, 'sine', 0.07, 1760);
  }

  /** A salvage pickup: two bright notes. */
  function playPickupChime() {
    tone(660, 0.16, 'triangle', 0.09);
    setTimeout(() => tone(990, 0.24, 'triangle', 0.09), 90);
  }

  /** A relic lands: a slow three-note fanfare. */
  function playRelicFanfare() {
    tone(523, 0.3, 'triangle', 0.1);
    setTimeout(() => tone(659, 0.3, 'triangle', 0.1), 160);
    setTimeout(() => tone(784, 0.55, 'triangle', 0.11), 320);
  }

  /** A hull hit: a low thud. */
  function playHitThud() {
    tone(110, 0.25, 'sawtooth', 0.12, 55);
  }

  /** Fuel running low: a short warning blip. */
  function playFuelAlarm() {
    tone(440, 0.14, 'square', 0.05);
    setTimeout(() => tone(440, 0.14, 'square', 0.05), 180);
  }

  /** A UI click on the title screen. */
  function playClick() {
    tone(1200, 0.06, 'sine', 0.05);
  }

  /** The engine hum while thrusting: one oscillator held open, gain follows thrust. */
  function setThrust(on) {
    if (!context) return;
    try {
      if (on && !thrustNodes) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = 52;
        gain.gain.value = 0.035;
        oscillator.connect(gain).connect(context.destination);
        oscillator.start();
        thrustNodes = { oscillator, gain };
      } else if (!on && thrustNodes) {
        thrustNodes.gain.gain.setValueAtTime(0.0001, context.currentTime);
        thrustNodes.oscillator.stop(context.currentTime + 0.1);
        thrustNodes = null;
      }
    } catch {
      thrustNodes = null;
    }
  }

  return {
    unlock,
    playScanPing,
    playPickupChime,
    playRelicFanfare,
    playHitThud,
    playFuelAlarm,
    playClick,
    setThrust,
  };
}
