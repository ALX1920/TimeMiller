// =========================================================
// TimeMiller — movimiento: partículas que caen hacia Gargantúa y
// oleaje del planeta de Miller, dibujados en un canvas de fondo. El gas
// del agujero negro lo dibuja blackhole.js.
//
// La clase "motion" en <html> es el único interruptor: la usan las
// animaciones CSS, los dígitos (script.js) y este archivo.
// =========================================================
(() => {
  const STORAGE_KEY = "timemiller-motion";
  const root = document.documentElement;
  const button = document.getElementById("motion-toggle");
  const canvas = document.getElementById("space");
  const ctx = canvas.getContext("2d");
  const drawBlackHole = createBlackHole(document.getElementById("black-hole"));

  // Las olas de Miller son enormes y lentas: tres capas con distinto ritmo
  const WAVES = [
    { height: 26, length: 900, speed: 0.1, level: 0.86, color: "rgba(120, 160, 200, 0.07)" },
    { height: 20, length: 640, speed: -0.14, level: 0.91, color: "rgba(140, 180, 215, 0.08)" },
    { height: 14, length: 430, speed: 0.2, level: 0.95, color: "rgba(170, 200, 230, 0.09)" },
  ];

  let width = 0;
  let height = 0;
  let hole = { x: 0, y: 0, horizon: 0 }; // agujero negro, en píxeles de pantalla
  let particles = [];
  let frameId = 0;
  let lastTime = 0;
  let lastGasTime = 0;
  let gasSeconds = 0; // reloj propio del gas, para poder acelerarlo
  let travel = null; // viaje a Miller en curso: { start, duration, direction }

  function savedPreference() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null; // almacenamiento bloqueado: uso la preferencia del sistema
    }
  }

  // Distancia desde el horizonte hasta la esquina más lejana de la pantalla
  function reach() {
    return Math.hypot(hole.x, Math.max(hole.y, height - hole.y)) - hole.horizon;
  }

  // Sigue el mismo encuadre que el fondo en movimiento.css (cover + --focus)
  function locateHole() {
    const focus = parseFloat(getComputedStyle(root).getPropertyValue("--focus")) / 100;
    const { imageWidth, imageHeight, x, y, horizon } = BLACK_HOLE;
    const scale = Math.max(width / imageWidth, height / imageHeight) * 1.08;
    hole = {
      x: (width - imageWidth * scale) * focus + x * scale,
      y: (height - imageHeight * scale) / 2 + y * scale,
      horizon: horizon * scale,
    };
  }

  function createParticle() {
    return {
      angle: Math.random() * Math.PI * 2,
      radius: hole.horizon + Math.random() * reach(),
      size: 0.5 + Math.random() * 1.3,
      alpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      warm: Math.random() < 0.35,
    };
  }

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

    locateHole();
    const count = Math.min(260, Math.round((width * height) / 4500));
    particles = Array.from({ length: count }, createParticle);
  }

  // Intensidad del viaje: sube y baja suavemente, de 0 a 1 y otra vez a 0
  function travelStrength(now) {
    if (!travel) return 0;
    const progress = (now - travel.start) / travel.duration;
    if (progress >= 1) travel = null;
    return progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) ** 2 : 0;
  }

  function drawParticles(time, delta, strength) {
    const { x, y, horizon } = hole;
    const speed = 1 + strength * 30;

    for (const p of particles) {
      // Cuanto más cerca del agujero negro, más rápido giran y caen
      const pull = horizon / p.radius;
      const turn = 0.06 * Math.pow(pull, 1.5) * speed;
      p.angle -= turn * delta;
      p.radius -= horizon * 0.02 * pull * speed * delta;
      if (p.radius < horizon) Object.assign(p, createParticle());

      const fade = Math.min(1, (p.radius - horizon) / (horizon * 0.2));
      const twinkle = 0.75 + 0.25 * Math.sin(time * 1.5 + p.phase);
      ctx.globalAlpha = Math.max(0, p.alpha * fade * twinkle);
      ctx.fillStyle = p.warm ? "#ffc680" : "#dfe9ff";
      ctx.beginPath();
      ctx.arc(
        x + Math.cos(p.angle) * p.radius,
        y + Math.sin(p.angle) * p.radius,
        p.size,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      // En el viaje, cada partícula deja una estela a lo largo de su órbita
      if (strength > 0.02) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.arc(x, y, p.radius, p.angle, p.angle + turn * 0.12);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawWaves(time) {
    for (const wave of WAVES) {
      ctx.fillStyle = wave.color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width + 12; x += 12) {
        const angle = (x / wave.length) * Math.PI * 2 + time * wave.speed * Math.PI;
        const offset = Math.sin(angle) + 0.35 * Math.sin(angle * 2.3 + 1);
        ctx.lineTo(x, height * wave.level + offset * wave.height);
      }
      ctx.lineTo(width + 12, height);
      ctx.fill();
    }
  }

  function frame(now) {
    // Limito el salto de tiempo al volver de otra pestaña
    const delta = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    ctx.clearRect(0, 0, width, height);
    const strength = travelStrength(now);
    drawParticles(now / 1000, delta, strength);
    drawWaves(now / 1000);

    // El gas se mueve despacio: con 30 cuadros por segundo basta
    // (salvo en el viaje, que es rápido)
    gasSeconds += delta * (1 + strength * 7);
    if (strength > 0 || now - lastGasTime > 30) {
      lastGasTime = now;
      drawBlackHole(gasSeconds, travel ? strength * travel.direction : 0);
    }
    frameId = requestAnimationFrame(frame);
  }

  function setMotion(enabled) {
    root.classList.toggle("motion", enabled);
    button.setAttribute("aria-pressed", String(enabled));
    cancelAnimationFrame(frameId);
    travel = null;

    if (enabled) {
      lastTime = performance.now();
      frameId = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
  }

  // La usa script.js al invertir el tiempo. direction: 1 hacia Miller, -1 de vuelta
  window.startTravel = (duration, direction) => {
    travel = { start: performance.now(), duration, direction };
  };

  button.addEventListener("click", () => {
    const enabled = !root.classList.contains("motion");
    setMotion(enabled);
    try {
      localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
    } catch {
      // Sin almacenamiento, la elección dura solo esta visita
    }
  });

  // En móvil la barra del navegador cambia solo el alto al hacer scroll:
  // ignoro esos cambios pequeños para no reiniciar las partículas.
  window.addEventListener("resize", () => {
    if (window.innerWidth !== width || Math.abs(window.innerHeight - height) > 120) resize();
  });

  // Lo que elija la persona manda; si no ha elegido, respeto su sistema
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const saved = savedPreference();
  resize();
  setMotion(saved ? saved === "on" : !reduced);
  button.hidden = false;
})();
