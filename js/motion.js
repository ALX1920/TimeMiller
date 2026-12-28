// =========================================================
// TimeMiller — movimiento y cámara: partículas que caen hacia Gargantúa,
// oleaje de Miller, la llegada a la nave y el viaje al planeta. Lo que se ve
// por la ventana lo dibuja blackhole.js; la cabina, cabin.js.
//
// La clase "motion" en <html> es el único interruptor: la usan las
// animaciones CSS, los dígitos (script.js) y este archivo. La pone start.js.
// =========================================================
(() => {
  const STORAGE_KEY = "timemiller-motion";
  const root = document.documentElement;
  const button = document.getElementById("motion-toggle");
  const canvas = document.getElementById("space");
  const ctx = canvas.getContext("2d");
  const viewCanvas = document.getElementById("black-hole");
  const { draw: drawView, lowerQuality } = createBlackHole(viewCanvas, () => {
    if (arrival) beginArrival();
    refresh();
  });
  const cabin = createCabin(document.getElementById("cabin"));
  const look = createLook(refresh);

  const ARRIVAL_MS = 4200;
  const BASE_ZOOM = 0.9; // por la ventana cabe el alto entero de la foto
  const ARRIVAL_ZOOM = 1.02; // la foto de la llegada, completa
  const PLANET_ZOOM = 174; // aumento con el que el planeta llena la ventana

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
  let pace = 0; // segundos por cuadro, en promedio
  let gasSeconds = 0; // reloj propio del gas, para poder acelerarlo
  let place = 0; // dónde estamos: 0 en el espacio, 1 en Miller
  let travel = null; // viaje en curso: { start, duration, from }
  let arrival = null; // llegada a la nave: { start }, con start null si aún espera
  let visible = { x: 0, y: 0, half: 0, scale: 1 }; // lo que se ve de la foto, en sus píxeles

  // Distancia desde el horizonte hasta la esquina más lejana de la pantalla
  function reach() {
    return Math.hypot(hole.x, Math.max(hole.y, height - hole.y)) - hole.horizon;
  }

  // Sigue el mismo encuadre que el fondo en movimiento.css (cover + --focus)
  function locateHole() {
    const focus = parseFloat(getComputedStyle(root).getPropertyValue("--focus")) / 100;
    const { imageWidth, imageHeight } = BLACK_HOLE;
    const scale = Math.max(width / imageWidth, height / imageHeight) * 1.08;
    const half = width / scale / 2;
    visible = { x: half + (imageWidth - half * 2) * focus, y: imageHeight / 2, half, scale };
    hole = { ...holeOnScreen({ x: 0, y: 0 }), horizon: SPACE.horizon * scale * BASE_ZOOM };
  }

  function holeOnScreen(looking) {
    const point = lookedPoint(looking);
    const zoom = visible.scale * BASE_ZOOM;
    return {
      x: width / 2 + (SPACE.x - point.x) * zoom,
      y: height / 2 + (SPACE.y - point.y) * zoom,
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

    cabin.resize(width, height, ratio);
    locateHole();
    const count = Math.min(260, Math.round((width * height) / 4500));
    particles = Array.from({ length: count }, createParticle);
  }

  const smooth = (t) => t * t * (3 - 2 * t);

  // Avance del viaje: 0 en el espacio, 1 en Miller
  function diveAt(now) {
    if (!travel) return place;
    const progress = Math.max(0, (now - travel.start) / travel.duration);
    if (progress >= 1) {
      travel = null;
      return place;
    }
    return travel.from + (place - travel.from) * smooth(progress);
  }

  // Punto de espacio.webp que queda en el centro según hacia dónde se mira. Por
  // la derecha se sale de la foto: ahí el shader completa a Gargantúa.
  function lookedPoint({ x, y }) {
    const half = visible.half / BASE_ZOOM;
    const start = Math.max(950, 1290 - half * 0.3);
    const end = x < 0 ? Math.min(half, 720) : Math.max(1180, 1560 - half * 0.2);
    return { x: start + (end - start) * Math.abs(x), y: 495 + y * 60 };
  }

  // Encuadre de la cámara para el momento actual (ver blackhole.js)
  function cameraAt(dive, arriving) {
    const base = { dive, ship: 0, look, center: visible, half: visible.half };
    if (arriving < 0.64) {
      // Hacia la nave de la foto, hasta que la compuerta tapa la vista
      const near = smooth(arriving / 0.64);
      const half = visible.half / ARRIVAL_ZOOM;
      const away = (1 - near) * ARRIVAL_ZOOM;
      const anchor = {
        x: visible.x + (SHIP.x - Math.min(SPACE.imageWidth - half - 75, 1290)) * away,
        y: visible.y + (SHIP.y - SPACE.imageHeight / 2) * away,
      };
      return { ...base, target: SHIP, anchor, zoom: ARRIVAL_ZOOM * Math.pow(9, near), ship: 1 };
    }
    // Hacia el planeta: se acerca y a la vez se centra en la ventana
    const near = smooth(Math.min(1, dive / 0.6));
    const point = lookedPoint(look);
    const away = (1 - near) * BASE_ZOOM;
    const anchor = {
      x: visible.x + (PLANET.x - point.x) * away,
      y: visible.y + (PLANET.y - point.y) * away,
    };
    const zoom = BASE_ZOOM * Math.pow(PLANET_ZOOM / BASE_ZOOM, near);
    return { ...base, target: PLANET, anchor, zoom };
  }

  // Dibuja la vista una sola vez, para cuando el movimiento está apagado
  function refresh() {
    if (root.classList.contains("motion")) return;
    look.update(Infinity);
    cabin.still(look);
    drawView(gasSeconds, cameraAt(place, 1));
  }

  // Con la llegada en marcha la página aún no se usa: cualquier gesto la salta
  const SKIP = ["pointerdown", "keydown", "wheel"];

  function beginArrival() {
    if (arrival && arrival.start === null) arrival.start = performance.now();
  }

  function endArrival() {
    if (!arrival) return;
    arrival = null;
    root.classList.remove("arriving");
    cabin.still(look);
    for (const type of SKIP) window.removeEventListener(type, endArrival);
  }

  function arrivalAt(now) {
    if (!arrival) return 1;
    if (arrival.start === null) return 0;
    const progress = Math.max(0, (now - arrival.start) / ARRIVAL_MS);
    // El reloj entra mientras termina de abrirse la compuerta
    if (progress > 0.86) root.classList.remove("arriving");
    if (progress < 1) return progress;
    endArrival();
    return 1;
  }

  function drawParticles(time, delta, opacity) {
    const { horizon } = hole;
    const { x, y } = holeOnScreen(look);

    for (const p of particles) {
      // Cuanto más cerca del agujero negro, más rápido giran y caen
      const pull = horizon / p.radius;
      const turn = 0.06 * Math.pow(pull, 1.5);
      p.angle -= turn * delta;
      p.radius -= horizon * 0.02 * pull * delta;
      if (p.radius < horizon) Object.assign(p, createParticle());

      const fade = Math.min(1, (p.radius - horizon) / (horizon * 0.2));
      const twinkle = 0.75 + 0.25 * Math.sin(time * 1.5 + p.phase);
      ctx.globalAlpha = Math.max(0, p.alpha * fade * twinkle * opacity);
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
    }
    ctx.globalAlpha = 1;
  }

  function drawWaves(time, opacity) {
    ctx.globalAlpha = opacity;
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
    const elapsed = (now - lastTime) / 1000;
    const delta = Math.min(elapsed, 0.05);

    // Por debajo de unos 25 cuadros por segundo, bajo la resolución de la
    // vista. Los saltos largos no cuentan: son pausas del navegador.
    if (elapsed < 0.2) pace += (elapsed - pace) * 0.04;
    if (pace > 0.04) {
      pace = 0;
      lowerQuality();
    }
    lastTime = now;

    ctx.clearRect(0, 0, width, height);
    const arriving = arrivalAt(now);
    const dive = diveAt(now);
    const looking = look.update(delta);
    if (arrival) cabin.arrive(arriving);
    else cabin.still(look);

    // Partículas en el espacio. El oleaje es solo para cuando no hay WebGL:
    // si lo hay, el océano lo dibuja blackhole.js
    const calm = arrival ? 0 : 1;
    if (dive < 0.3) drawParticles(now / 1000, delta, calm * (1 - dive / 0.3));
    if (dive > 0.8 && viewCanvas.hidden) drawWaves(now / 1000, (dive - 0.8) / 0.2);

    // El gas se mueve despacio: con 30 cuadros por segundo basta
    // (salvo cuando se mueve la cámara)
    gasSeconds += delta;
    if (arrival || travel || looking || now - lastGasTime > 30) {
      lastGasTime = now;
      drawView(gasSeconds, cameraAt(dive, arriving));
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
      endArrival();
      ctx.clearRect(0, 0, width, height);
      refresh();
    }
  }

  // Las usa script.js al invertir el tiempo; miller: true si vamos hacia allá.
  // startTravel hace el viaje y setPlace cambia de sitio sin animación.
  window.startTravel = (duration, miller) => {
    endArrival();
    travel = { start: performance.now(), duration, from: place };
    place = miller ? 1 : 0;
  };
  // Redibuja tras abrir o cerrar la pantalla, si el movimiento está apagado
  window.refreshView = refresh;
  window.setPlace = (miller) => {
    place = miller ? 1 : 0;
    refresh();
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
    if (window.innerWidth === width && Math.abs(window.innerHeight - height) <= 120) return;
    resize();
    refresh();
  });

  if (root.classList.contains("arriving")) {
    arrival = { start: null };
    // Espero a la foto, pero no mucho: sin ella la escena funciona igual
    setTimeout(beginArrival, 1500);
    for (const type of SKIP) window.addEventListener(type, endArrival, { passive: true });
  }
  resize();
  setMotion(root.classList.contains("motion"));
  button.hidden = false;
})();
