// =========================================================
// TimeMiller — sonido ambiental original, sintetizado con Web Audio
// (sin archivos): un zumbido grave, oleaje y un tic por segundo.
//
// Empieza siempre apagado: los navegadores exigen un clic para
// reproducir audio, y nadie espera que una página suene sola.
// =========================================================
(() => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const button = document.getElementById("sound-toggle");
  if (!AudioContextClass) return; // el botón se queda oculto

  const VOLUME = 0.5;
  const FADE_SECONDS = 1.2;

  let audio = null;
  let master = null;
  let enabled = false;
  let suspendTimer = 0;

  function createGain(value, destination) {
    const gain = audio.createGain();
    gain.gain.value = value;
    gain.connect(destination);
    return gain;
  }

  // Oscilador muy lento que hace subir y bajar un parámetro
  function modulate(param, frequency, depth) {
    const lfo = audio.createOscillator();
    lfo.frequency.value = frequency;
    lfo.connect(createGain(depth, param));
    lfo.start();
  }

  function startDrone() {
    const output = createGain(0.16, master);
    modulate(output.gain, 0.05, 0.05);

    // Cada par está ligeramente desafinado para que "respire"
    for (const [frequency, level] of [
      [55, 0.6],
      [55.3, 0.6],
      [110, 0.35],
      [110.4, 0.35],
      [164.8, 0.18],
      [220.5, 0.08],
    ]) {
      const oscillator = audio.createOscillator();
      oscillator.frequency.value = frequency;
      oscillator.connect(createGain(level, output));
      oscillator.start();
    }
  }

  function startWaves() {
    const buffer = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;

    const noise = audio.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    modulate(filter.frequency, 0.08, 220);

    const output = createGain(0.09, master);
    modulate(output.gain, 0.08, 0.06);

    noise.connect(filter).connect(output);
    noise.start();
  }

  function playTick() {
    if (!enabled || audio.state !== "running") return;
    const now = audio.currentTime;

    const oscillator = audio.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.setValueAtTime(1500, now);
    oscillator.frequency.exponentialRampToValueAtTime(700, now + 0.05);

    const envelope = createGain(0, master);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.12, now + 0.004);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);

    oscillator.connect(envelope);
    oscillator.onended = () => envelope.disconnect();
    oscillator.start(now);
    oscillator.stop(now + 0.1);
  }

  function setSound(value) {
    enabled = value;
    button.setAttribute("aria-pressed", String(enabled));
    clearTimeout(suspendTimer);

    if (enabled && !audio) {
      audio = new AudioContextClass();
      master = createGain(0, audio.destination);
      startDrone();
      startWaves();
    }
    if (enabled) audio.resume();

    // Subo y bajo el volumen poco a poco para evitar chasquidos
    const now = audio.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled ? VOLUME : 0, now, FADE_SECONDS / 4);

    if (!enabled) suspendTimer = setTimeout(() => audio.suspend(), FADE_SECONDS * 1000);
  }

  button.addEventListener("click", () => setSound(!enabled));
  window.addEventListener("timemiller:tick", playTick);
  button.hidden = false;
})();
