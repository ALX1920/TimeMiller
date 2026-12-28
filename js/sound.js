// =========================================================
// TimeMiller — sonido del agujero negro, sintetizado con Web Audio
//
// Es original y no usa archivos de audio. Se inspira en el carácter de las
// sonificaciones de agujeros negros: un lamento muy grave que sube y baja,
// un retumbar de fondo y mucho eco.
//
// Está activo de entrada, pero los navegadores no dejan sonar una página
// hasta que la persona la toca: si lo bloquean, empieza con el primer clic,
// toque o tecla. Quien lo apague lo encontrará apagado la próxima vez.
// =========================================================
(() => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const button = document.getElementById("sound-toggle");
  if (!AudioContextClass) return; // el botón se queda oculto

  const STORAGE_KEY = "timemiller-sound";
  const GESTURES = ["pointerup", "click", "keydown"];
  const VOLUME = 0.5;
  const FADE_SECONDS = 2.4;

  let audio = null;
  let master = null;
  let pitch = null; // desplaza a la vez el tono de todas las voces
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

  function createNoise(seconds) {
    const buffer = audio.createBuffer(1, audio.sampleRate * seconds, audio.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Eco largo: ruido que se apaga poco a poco, como un espacio inmenso
  function createReverb(destination) {
    const buffer = createNoise(6);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) samples[i] *= (1 - i / samples.length) ** 3;

    const reverb = audio.createConvolver();
    reverb.buffer = buffer;
    reverb.connect(destination);
    return reverb;
  }

  // Presión grave que se siente más de lo que se oye
  function startSubBass(output) {
    const level = createGain(0.22, output);
    modulate(level.gain, 0.06, 0.08);

    for (const frequency of [41, 41.4, 61.5]) {
      const oscillator = audio.createOscillator();
      oscillator.frequency.value = frequency;
      pitch.connect(oscillator.detune);
      oscillator.connect(level);
      oscillator.start();
    }
  }

  // Lamentos: cada voz se desliza de tono y su filtro se abre y se cierra a
  // un ritmo distinto, así la mezcla no se repite. Sus armónicos son lo que
  // se oye en los altavoces de un teléfono, que no reproducen los graves.
  function startMoans(output) {
    for (const { frequency, level, filter, rate } of [
      { frequency: 58, level: 0.3, filter: 240, rate: 0.043 },
      { frequency: 87.5, level: 0.2, filter: 380, rate: 0.061 },
      { frequency: 117, level: 0.13, filter: 560, rate: 0.037 },
    ]) {
      const oscillator = audio.createOscillator();
      oscillator.type = "sawtooth";
      oscillator.frequency.value = frequency;
      modulate(oscillator.detune, rate, 180);
      pitch.connect(oscillator.detune);

      const resonance = audio.createBiquadFilter();
      resonance.type = "lowpass";
      resonance.frequency.value = filter;
      resonance.Q.value = 7;
      modulate(resonance.frequency, rate * 1.7, filter * 0.55);

      const swell = createGain(level, output);
      modulate(swell.gain, rate * 1.3, level * 0.7);

      oscillator.connect(resonance).connect(swell);
      oscillator.start();
    }
  }

  // Retumbar del gas al caer
  function startRumble(output) {
    const noise = audio.createBufferSource();
    noise.buffer = createNoise(5);
    noise.loop = true;

    const filter = audio.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 130;
    modulate(filter.frequency, 0.05, 70);

    noise.connect(filter).connect(createGain(0.35, output));
    noise.start();
  }

  function startBlackHole() {
    // El compresor evita que se sature cuando coinciden varias crestas
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 12;
    limiter.connect(master);

    const dry = createGain(0.6, limiter);
    const wet = createGain(0.9, createReverb(limiter));
    const mix = audio.createGain();
    mix.connect(dry);
    mix.connect(wet);

    pitch = audio.createConstantSource();
    pitch.offset.value = 0;
    pitch.start();

    startSubBass(dry); // los subgraves van sin eco para que no se embarren
    startMoans(mix);
    startRumble(mix);
  }

  function setSound(value) {
    enabled = value;
    button.setAttribute("aria-pressed", String(enabled));
    clearTimeout(suspendTimer);

    if (enabled && !audio) {
      audio = new AudioContextClass();
      master = createGain(0, audio.destination);
      startBlackHole();
    }
    if (enabled && !document.hidden) audio.resume();

    // Subo y bajo el volumen poco a poco para evitar chasquidos
    const now = audio.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled ? VOLUME : 0, now, FADE_SECONDS / 4);

    if (!enabled) suspendTimer = setTimeout(() => audio.suspend(), FADE_SECONDS * 1000);
  }

  // Al viajar a Miller el tono cae (el tiempo se frena); al volver, sube.
  // La usa script.js; duration en ms.
  window.bendSound = (duration, direction) => {
    if (!enabled) return;
    const now = audio.currentTime;
    const seconds = duration / 1000;
    const cents = direction > 0 ? -1400 : 900;
    pitch.offset.cancelScheduledValues(now);
    pitch.offset.setTargetAtTime(cents, now, seconds / 6);
    pitch.offset.setTargetAtTime(0, now + seconds * 0.55, seconds / 4);
  };

  // Primer gesto en cualquier parte de la página. El botón de sonido se
  // encarga de su propio clic; si no, lo encendería y apagaría a la vez.
  function startOnGesture(event) {
    if (button.contains(event.target)) return;
    if (enabled) audio.resume();
  }

  function stopWaiting() {
    if (audio.state !== "running") return;
    for (const type of GESTURES) document.removeEventListener(type, startOnGesture);
  }

  button.addEventListener("click", () => {
    // Si el navegador lo tenía bloqueado, este clic es el que lo enciende
    const blocked = enabled && audio.state !== "running";
    setSound(blocked || !enabled);
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    } catch {
      // Sin almacenamiento, la elección dura solo esta visita
    }
  });

  // En una pestaña oculta no debe seguir sonando
  document.addEventListener("visibilitychange", () => {
    if (!enabled) return;
    if (document.hidden) audio.suspend();
    else audio.resume();
  });

  let saved = null;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Almacenamiento bloqueado: uso el valor de entrada
  }
  if (saved !== "off") {
    setSound(true);
    audio.addEventListener("statechange", stopWaiting);
    for (const type of GESTURES) document.addEventListener(type, startOnGesture);
  }
  button.hidden = false;
})();
