// All sound is synthesised with WebAudio — no audio files, no network, and
// nothing to load. The context is created on the first user gesture (browsers
// block audio before one), and M toggles mute.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let thrustOsc = null;
  let thrustGain = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (!ensure() || muted) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, context.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), context.currentTime + duration);
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(context.currentTime + duration + 0.02);
  }

  // Every effect is one short tone (or a short chord of them): no samples, no
  // files, and every cue lands inside 0.4 s of the action that caused it.

  return {
    unlock() {
      ensure();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (thrustGain) thrustGain.gain.value = 0;
      return muted;
    },
    /** A short ping when a rescue beam starts. */
    beamStart() {
      tone(880, 0.12, 'sine', 0.18, 1320);
    },
    /** The rescue chord: two notes landing a fifth apart. */
    rescue() {
      tone(523, 0.22, 'triangle', 0.22);
      setTimeout(() => tone(784, 0.3, 'triangle', 0.2), 90);
    },
    pickup() {
      tone(660, 0.1, 'sine', 0.16, 990);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.25, 55);
    },
    dock() {
      tone(440, 0.15, 'sine', 0.12, 554);
    },
    /** The mission-complete fanfare: four rising notes. */
    complete() {
      [523, 659, 784, 1047].forEach((freq, index) => {
        setTimeout(() => tone(freq, 0.35, 'triangle', 0.2), index * 130);
      });
    },
    fail() {
      tone(330, 0.4, 'sawtooth', 0.18, 110);
    },
    /** A soft engine hum that follows thrusting; called every frame. */
    // The hum is one looping oscillator whose gain follows thrust with a
    // 0.08 s smoothing ramp, so it swells and dies instead of clicking on
    // and off. No noise buffer is needed: a low-passed sawtooth at 52 Hz
    // reads as an engine at low volume.
    setThrust(on) {
      if (!ensure() || muted) {
        if (thrustGain) thrustGain.gain.value = 0;
        return;
      }
      if (!thrustOsc) {
        thrustOsc = context.createOscillator();
        thrustOsc.type = 'sawtooth';
        thrustOsc.frequency.value = 52;
        thrustGain = context.createGain();
        thrustGain.gain.value = 0;
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 320;
        thrustOsc.connect(filter);
        filter.connect(thrustGain);
        thrustGain.connect(master);
        thrustOsc.start();
      }
      thrustGain.gain.setTargetAtTime(on ? 0.05 : 0, context.currentTime, 0.08);
    },
  };
}
