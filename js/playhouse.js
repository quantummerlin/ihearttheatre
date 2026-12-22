'use strict';

// Normalised autocorrelation. Prefer the first strong peak over octave multiples.
function pitch(samples, rate) {
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  if (energy / samples.length < 0.00004) return null;
  let previous = -1, before = -1;
  const first = Math.floor(rate / 750);
  const last = Math.min(Math.floor(rate / 110), samples.length >> 1);
  for (let lag = first; lag <= last; lag++) {
    let xy = 0, sum = 0;
    for (let i = 0; i < samples.length - lag; i += 2) {
      const a = samples[i], b = samples[i + lag];
      xy += a * b;
      sum += a * a + b * b;
    }
    const score = 2 * xy / (sum || 1);
    if (lag > first + 1 && previous > .8 && previous >= before && previous > score) {
      const offset = .5 * (before - score) / (before - 2 * previous + score);
      return rate / (lag - 1 + offset);
    }
    before = previous;
    previous = score;
  }
  return null;
}

function playhouse() {
  const el = id => document.getElementById(id);
  const notes = [196,220,261.63,293.66,329.63,392,440];
  const lines = ['The suitcase is singing again.', 'I saved the last seat for you.', 'That was definitely a dragon.', 'Someone has stolen the moon!', 'I know exactly where we are.'];
  const scenes = ['Whisper it like a wonderful secret.', 'You are trying very hard not to laugh.', 'You just won the biggest prize in the world.', 'You are terribly suspicious.', 'You are almost asleep.'];
  let context, stream, input, frame, timeout, turn = 0, pair, ready = false;
  let line = 0, scene = 0;
  const playing = new Set();
  function say(message, y = 50) {
    if (el('status').textContent !== message) el('status').textContent = message;
    el('star').style.top = y + '%';
  }
  function stop() {
    turn++;
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
    input?.disconnect();
    input = null;
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    playing.forEach(osc => osc.stop());
    playing.clear();
    el('stop').hidden = true;
    el('start').hidden = false;
    el('note').disabled = false;
    ready = false;
  }
  function reset() {
    stop();
    pair = null;
    el('choices').hidden = true;
    el('play').textContent = 'Play two notes';
    say('Ready when you are!');
  }
  function earn(game) {
    try {
      const key = 'iht_game_stars_v1';
      const games = JSON.parse(localStorage.getItem(key) || '[]');
      if (!games.includes(game)) localStorage.setItem(key, JSON.stringify([...games,game]));
    } catch { /* Games still work without browser storage. */ }
  }
  function act() {
    el('line').textContent = '“' + lines[line] + '”';
    el('scene').textContent = scenes[scene];
    say('Your turn in the spotlight!');
  }
  document.querySelectorAll('[data-mode]').forEach(button => {
    button.onclick = () => {
      reset();
      const mode = button.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach(b => {
        b.setAttribute('aria-pressed', String(b === button));
        el(b.dataset.mode).hidden = b !== button;
      });
      if (mode === 'act') act();
    };
  });
  el('feeling').onclick = () => { scene = (scene + 1) % scenes.length; act(); earn('act'); };
  el('next').onclick = () => { line = (line + 1) % lines.length; act(); };

  function sound(frequency, delay = 0) {
    const osc = context.createOscillator(), volume = context.createGain();
    const t = context.currentTime + delay;
    osc.frequency.value = frequency;
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(.13, t + .04);
    volume.gain.exponentialRampToValueAtTime(.0001, t + .62);
    osc.connect(volume).connect(context.destination);
    playing.add(osc);
    osc.onended = () => { playing.delete(osc); osc.disconnect(); volume.disconnect(); };
    osc.start(t);
    osc.stop(t + .65);
  }

  async function begin(mode) {
    stop();
    const id = turn;
    el('choices').hidden = true;
    try {
      context ||= new (window.AudioContext || window.webkitAudioContext)();
      await context.resume();
      if (id !== turn) return;
      if (mode === 'ear') {
        if (!pair) {
          const n = Math.floor(Math.random() * (notes.length - 2));
          pair = [notes[n], notes[n + 2]];
          if (Math.random() < .5) pair.reverse();
        }
        say('Listen for the second note…');
        sound(pair[0]);
        sound(pair[1], .78);
        el('play').textContent = 'Hear again';
        timeout = setTimeout(() => {
          ready = true;
          el('choices').hidden = false;
          say('Was the second note higher or lower?');
        }, 1450);
        return;
      }
      const target = notes[el('note').selectedIndex];
      if (mode === 'hear') {
        sound(target);
        say('Try a gentle hum.');
        return;
      }
      el('start').hidden = true;
      el('stop').hidden = false;
      el('note').disabled = true;
      say('Waiting for microphone permission…');
      const mic = await navigator.mediaDevices.getUserMedia({audio:true});
      if (id !== turn) {
        mic.getTracks().forEach(track => track.stop());
        return;
      }
      stream = mic;
      const analyser = context.createAnalyser();
      analyser.fftSize = 4096;
      const samples = new Float32Array(analyser.fftSize);
      input = context.createMediaStreamSource(stream);
      input.connect(analyser);
      sound(target);
      say('Listen first…');
      const start = performance.now() + 1100;
      let held, last = 0;
      function listen(now) {
        if (id !== turn) return;
        frame = requestAnimationFrame(listen);
        if (now < start || now - last < 65) return;
        last = now;
        analyser.getFloatTimeDomainData(samples);
        const hz = pitch(samples, context.sampleRate);
        const cents = hz ? 1200 * Math.log2(hz / target) : Infinity;
        if (Math.abs(cents) <= 50) {
          held ??= now;
          say('That’s it! Hold it gently…');
          if (now - held >= 400) {
            stop();
            earn('sing');
            say('✦ You caught the note! Take a bow.');
          }
        } else {
          held = undefined;
          if (!hz) say('Your turn. Hum the note.');
          else say(cents > 0 ? 'Try a little lower ↓' : 'Try a little higher ↑',
            50 - Math.max(-21, Math.min(21, cents / 10)));
        }
      }
      frame = requestAnimationFrame(listen);
      timeout = setTimeout(() => { stop(); say('Mic off. Try again or choose another note.'); }, 11000);
    } catch {
      if (id !== turn) return;
      stop();
      say(mode === 'sing' ? 'Mic unavailable. Try Listen or Act.' : 'Sound unavailable. Try Act.');
    }
  }
  document.querySelectorAll('[data-answer]').forEach(button => {
    button.onclick = () => {
      if (!ready || !pair) return;
      if (Number(button.dataset.answer) === Math.sign(pair[1] - pair[0])) {
        reset();
        earn('ear');
        say('✦ You got it! Ready for another?');
      } else {
        say('Have another listen. Follow the sound with your hand.');
      }
    };
  });
  el('play').onclick = () => begin('ear');
  el('start').onclick = () => begin('sing');
  el('hear').onclick = () => begin('hear');
  el('stop').onclick = reset;
  window.addEventListener('pagehide', reset);
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
}
if (typeof document !== 'undefined') playhouse();
if (typeof module !== 'undefined') module.exports = {pitch};
