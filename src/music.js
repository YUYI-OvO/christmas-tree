/* ==========================================================================
   Procedural Web Audio Winter Music Box & Crystalline Bell Synthesizer
   - Zero external audio files required (100% self-contained offline & online)
   - Warm Celesta / Music-Box harmonics + stereo winter echo + interactive chimes
   ========================================================================== */

(function (global) {
  'use strict';

  // MIDI note number to Hz
  function mtof(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // Gentle polyphonic music-box score: [beatOffset, melodyMidi, bassMidi, durationBeats]
  // Arrangement of "Silent Night" & "We Wish You a Merry Christmas" winter nocturne
  const WINTER_SCORE = [
    // Phrase A: Silent Night (C major, gentle 3/4 feel)
    [0.0, 67, 48, 1.5], [1.5, 69, 55, 0.5], [2.0, 67, 60, 1.0], [3.0, 64, 52, 2.5],
    [6.0, 67, 48, 1.5], [7.5, 69, 55, 0.5], [8.0, 67, 60, 1.0], [9.0, 64, 52, 2.5],
    [12.0, 74, 55, 2.0], [14.0, 74, 59, 1.0], [15.0, 71, 62, 2.5],
    [18.0, 72, 48, 2.0], [20.0, 72, 55, 1.0], [21.0, 67, 60, 2.5],
    [24.0, 69, 53, 2.0], [26.0, 69, 57, 1.0], [27.0, 72, 60, 1.5], [28.5, 71, 57, 0.5], [29.0, 69, 53, 1.0],
    [30.0, 67, 48, 1.5], [31.5, 69, 55, 0.5], [32.0, 67, 60, 1.0], [33.0, 64, 52, 2.5],
    [36.0, 69, 53, 2.0], [38.0, 69, 57, 1.0], [39.0, 72, 60, 1.5], [40.5, 71, 57, 0.5], [41.0, 69, 53, 1.0],
    [42.0, 67, 48, 1.5], [43.5, 69, 55, 0.5], [44.0, 67, 60, 1.0], [45.0, 64, 52, 2.5],
    [48.0, 74, 55, 2.0], [50.0, 74, 59, 1.0], [51.0, 77, 62, 1.5], [52.5, 74, 59, 0.5], [53.0, 71, 55, 1.0],
    [54.0, 72, 48, 2.5], [57.0, 76, 52, 2.5],
    [60.0, 72, 48, 1.5], [61.5, 67, 55, 0.5], [62.0, 64, 52, 1.0],
    [63.0, 67, 55, 1.5], [64.5, 65, 50, 0.5], [65.0, 62, 47, 1.0],
    [66.0, 60, 48, 4.5], [67.5, 64, null, 3.0], [69.0, 67, 60, 2.5],

    // Phrase B: We Wish You a Merry Christmas (music-box variation)
    [72.0, 67, 48, 1.0],
    [73.0, 72, 48, 1.0], [74.0, 72, 55, 0.5], [74.5, 74, null, 0.5], [75.0, 72, 60, 0.5], [75.5, 71, null, 0.5],
    [76.0, 69, 53, 1.0], [77.0, 69, 57, 1.0], [78.0, 69, 53, 1.0],
    [79.0, 74, 50, 1.0], [80.0, 74, 57, 0.5], [80.5, 76, null, 0.5], [81.0, 74, 62, 0.5], [81.5, 72, null, 0.5],
    [82.0, 71, 55, 1.0], [83.0, 67, 50, 1.0], [84.0, 67, 55, 1.0],
    [85.0, 76, 52, 1.0], [86.0, 76, 55, 0.5], [86.5, 77, null, 0.5], [87.0, 76, 60, 0.5], [87.5, 74, null, 0.5],
    [88.0, 72, 57, 1.0], [89.0, 69, 52, 1.0], [90.0, 67, 53, 0.5], [90.5, 67, null, 0.5],
    [91.0, 69, 53, 1.0], [92.0, 74, 50, 1.0], [93.0, 71, 55, 1.0],
    [94.0, 72, 48, 3.0], [95.5, 76, 55, 2.0], [97.0, 79, 60, 2.5]
  ];
  const LOOP_BEATS = 100.0;
  const SECONDS_PER_BEAT = 0.54; // calm winter music-box tempo (~111 eighth-pulse)

  class WinterMusic {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.echoGain = null;
      this.isPlaying = false;
      this.schedulerTimer = null;
      this.scoreIndex = 0;
      this.loopStartAudioTime = 0;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.42;

        // Gentle winter hall delay/echo network
        const delayL = this.ctx.createDelay(1.0);
        const delayR = this.ctx.createDelay(1.0);
        delayL.delayTime.value = 0.28;
        delayR.delayTime.value = 0.41;

        const fb = this.ctx.createGain();
        fb.gain.value = 0.30;

        const damp = this.ctx.createBiquadFilter();
        damp.type = 'lowpass';
        damp.frequency.value = 2600;

        this.echoBus = this.ctx.createGain();
        this.echoBus.gain.value = 0.36;

        this.echoBus.connect(delayL);
        delayL.connect(damp);
        damp.connect(delayR);
        delayR.connect(fb);
        fb.connect(delayL);

        delayL.connect(this.masterGain);
        delayR.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      return this.ctx;
    }

    playBellNote(freq, startTime, duration, velocity) {
      const ctx = this.ctx;
      if (!ctx) return;

      // Fundamental warm sine + glassy music-box tine harmonic (2.0x and 4.01x)
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const env = ctx.createGain();
      const tineEnv = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2.0, startTime);

      const peak = 0.14 * velocity;
      env.gain.setValueAtTime(0.0001, startTime);
      env.gain.linearRampToValueAtTime(peak, startTime + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

      tineEnv.gain.setValueAtTime(0.0001, startTime);
      tineEnv.gain.linearRampToValueAtTime(peak * 0.28, startTime + 0.006);
      tineEnv.gain.exponentialRampToValueAtTime(0.0001, startTime + Math.min(0.32, duration * 0.45));

      osc1.connect(env);
      osc2.connect(tineEnv);
      tineEnv.connect(env);

      env.connect(this.masterGain);
      env.connect(this.echoBus);

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.05);
      osc2.stop(startTime + duration + 0.05);
    }

    toggle() {
      if (this.isPlaying) {
        this.stop();
        return false;
      }
      this.start();
      return this.isPlaying;
    }

    start() {
      const ctx = this.ensureContext();
      if (!ctx || this.isPlaying) return;

      this.isPlaying = true;
      this.scoreIndex = 0;
      this.loopStartAudioTime = ctx.currentTime + 0.08;

      const scheduleAhead = () => {
        if (!this.isPlaying || !this.ctx) return;
        const horizon = this.ctx.currentTime + 0.35;

        while (this.scoreIndex < WINTER_SCORE.length) {
          const ev = WINTER_SCORE[this.scoreIndex];
          const evTime = this.loopStartAudioTime + ev[0] * SECONDS_PER_BEAT;
          if (evTime > horizon) break;

          const durSec = Math.max(0.65, ev[3] * SECONDS_PER_BEAT * 1.45);
          // Melody tine (shifted +12 semitones into crystalline celesta register)
          this.playBellNote(mtof(ev[1] + 12), evTime, durSec, 0.85);
          // Soft warm harp/bass accompaniment
          if (ev[2] !== null) {
            this.playBellNote(mtof(ev[2] + 12), evTime + 0.015, durSec * 1.25, 0.42);
          }

          this.scoreIndex++;
          if (this.scoreIndex >= WINTER_SCORE.length) {
            this.scoreIndex = 0;
            this.loopStartAudioTime += LOOP_BEATS * SECONDS_PER_BEAT;
          }
        }
      };

      scheduleAhead();
      this.schedulerTimer = window.setInterval(scheduleAhead, 120);
    }

    stop() {
      this.isPlaying = false;
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
    }

    // Interactive Chimes (gentle & non-intrusive)
    playOrbChime(freq) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.01;
      this.playBellNote(freq, now, 1.15, 0.72);
      this.playBellNote(freq * 1.5, now + 0.07, 1.0, 0.38);
    }

    playCrownChord() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.02;
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98];
      notes.forEach((f, idx) => {
        this.playBellNote(f, now + idx * 0.085, 2.2, 0.65);
      });
    }

    playGalaxyShimmer(expanding) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.01;
      const seq = expanding
        ? [587.33, 783.99, 987.77, 1174.66, 1567.98]
        : [1567.98, 1174.66, 987.77, 783.99, 523.25];
      seq.forEach((f, i) => {
        this.playBellNote(f, now + i * 0.07, 1.5, 0.45);
      });
    }

    playFireworkBurst() {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime + 0.01;

      // Soft filtered velvet thump + high twinkle bells
      const bufferSize = Math.floor(ctx.sampleRate * 0.32);
      const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.075));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(520, now);
      filter.frequency.exponentialRampToValueAtTime(110, now + 0.28);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);

      // Tiny stardust sparkle chime
      const base = 1046.5 + Math.random() * 420;
      this.playBellNote(base, now + 0.04, 0.85, 0.25);
      this.playBellNote(base * 1.25, now + 0.11, 0.75, 0.2);
    }
  }

  global.WinterMusic = WinterMusic;
})(window);
