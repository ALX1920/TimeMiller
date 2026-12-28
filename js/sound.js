// =========================================================
// TimeMiller — sonido de los dos lugares, sintetizado con Web Audio
//
// Es original y no usa archivos de audio. Se inspira en el carácter de las
// sonificaciones de agujeros negros: un lamento muy grave que sube y baja,
// un retumbar de fondo y mucho eco. En Miller se oye un latido de
// corazón por cada segundo que pasa, con el agua muy suave al fondo.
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
  let space = null; // volumen de cada lugar
  let miller = null;
  let heart = null; // latidos, aparte para que destaquen sobre el agua
  let inMiller = false;
  let lastBeat = 0; // último segundo que ya sonó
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

  function createNoise(seconds, channels = 1) {
    const buffer = audio.createBuffer(channels, audio.sampleRate * seconds, audio.sampleRate);
    for (let channel = 0; channel < channels; channel += 1) {
      const samples = buffer.getChannelData(channel);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
    }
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

  function loop(buffer, destination) {
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.start();
  }

  // Olas: el mismo ruido por dos filtros (fondo y orilla), que
  // suben y bajan a ritmos distintos para que no se note la repetición
  function startWaves(output) {
    const noise = createNoise(7, 2);
    for (const { type, frequency, level, rate } of [
      { type: "lowpass", frequency: 220, level: 0.55, rate: 0.09 },
      { type: "bandpass", frequency: 480, level: 0.16, rate: 0.13 },
    ]) {
      const filter = audio.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      filter.Q.value = 0.6;
      modulate(filter.frequency, rate * 0.7, frequency * 0.3);

      const swell = createGain(level, output);
      modulate(swell.gain, rate, level * 0.6);
      filter.connect(swell);
      loop(noise, filter);
    }
  }

  // Chapoteo: burbujas sueltas, cada una un tono corto que sube
  function startBubbles(output) {
    const rate = audio.sampleRate;
    const buffer = audio.createBuffer(2, rate * 11, rate);
    for (let n = 0; n < 70; n += 1) {
      const samples = buffer.getChannelData(n % 2);
      const start = Math.floor(Math.random() * rate * 10.7);
      const length = rate * (0.03 + Math.random() * 0.09);
      const pitchHz = 350 + Math.random() * 900;
      const loudness = 0.25 + Math.random() * 0.75;
      let phase = 0;
      for (let i = 0; i < length; i += 1) {
        const t = i / length;
        phase += (Math.PI * 2 * pitchHz * (1 + 0.6 * t)) / rate;
        samples[start + i] += Math.sin(phase) * loudness * Math.min(1, t * 12) * (1 - t) ** 3;
      }
    }
    loop(buffer, createGain(0.09, output));
  }

  // Un golpe del corazón: un tono grave que cae, más un armónico y un roce
  // para que también se note en altavoces pequeños, que no dan graves
  function playThump(start, level, pitchHz) {
    for (const { type, from, to, gain, seconds } of [
      { type: "sine", from: pitchHz * 1.9, to: pitchHz * 0.8, gain: 1, seconds: 0.24 },
      { type: "triangle", from: pitchHz * 4, to: pitchHz * 1.8, gain: 0.55, seconds: 0.13 },
    ]) {
      const oscillator = audio.createOscillator();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(from, start);
      oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds * 0.6);

      const envelope = createGain(0, heart);
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level * gain, start + 0.008);
      envelope.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
      oscillator.connect(envelope);
      oscillator.start(start);
      oscillator.stop(start + seconds);
    }
  }

  // Latido completo: golpe fuerte y, enseguida, otro más corto y agudo
  function playHeartbeat() {
    const now = audio.currentTime;
    playThump(now, 1, 52);
    playThump(now + 0.27, 0.62, 64);
  }

  function startScenes() {
    // El compresor evita que se sature cuando coinciden varias crestas
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 12;
    limiter.connect(master);

    space = createGain(inMiller ? 0 : 1, limiter);
    miller = createGain(inMiller ? 1 : 0, limiter);
    heart = createGain(1.5, miller);
    startBlackHole(space);
    startWaves(miller);
    startBubbles(miller);
  }

  function startBlackHole(output) {
    const dry = createGain(0.6, output);
    const wet = createGain(0.9, createReverb(output));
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
      startScenes();
    }
    if (enabled && !document.hidden) audio.resume();

    // Subo y bajo el volumen poco a poco para evitar chasquidos
    const now = audio.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(enabled ? VOLUME : 0, now, FADE_SECONDS / 4);

    if (!enabled) suspendTimer = setTimeout(() => audio.suspend(), FADE_SECONDS * 1000);
  }

  // Cambia de lugar durante el viaje (duration en ms): el tono del agujero
  // negro cae al ir a Miller y sube al volver, mientras un sonido releva al
  // otro. La usa script.js, también con el sonido apagado, para que al
  // encenderlo suene el lugar correcto.
  window.changeSoundScene = (toMiller, duration) => {
    inMiller = toMiller;
    if (!audio) return;
    const now = audio.currentTime;
    const seconds = duration / 1000;

    pitch.offset.cancelScheduledValues(now);
    pitch.offset.setTargetAtTime(toMiller ? -1400 : 900, now, seconds / 6);
    pitch.offset.setTargetAtTime(0, now + seconds * 0.55, seconds / 4);

    // Primero se va un lugar y, a mitad del viaje, llega el otro
    const [leaving, arriving] = toMiller ? [space, miller] : [miller, space];
    leaving.gain.cancelScheduledValues(now);
    leaving.gain.setTargetAtTime(0, now + seconds * 0.3, seconds / 9);
    arriving.gain.cancelScheduledValues(now);
    arriving.gain.setTargetAtTime(1, now + seconds * 0.45, seconds / 9);
  };

  // script.js la llama en cada cambio de segundo; solo suena en Miller. Si el
  // temporizador se adelanta y llama dos veces, el segundo latido se descarta.
  window.beatSecond = () => {
    const second = Math.round(Date.now() / 1000);
    if (!inMiller || !enabled || audio.state !== "running" || second === lastBeat) return;
    lastBeat = second;
    playHeartbeat();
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
