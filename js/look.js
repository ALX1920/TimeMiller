// =========================================================
// TimeMiller — mirar alrededor desde la cabina
//
// Con la pantalla del reloj cerrada, la vista sigue al mouse, al dedo que
// arrastra o a las flechas del teclado, dentro de un ángulo limitado. Con la
// pantalla abierta (o sin la clase "clock-closed" en <html>) vuelve al centro.
// =========================================================

// Devuelve { x, y, update }: x e y van de -1 a 1. onChange avisa de que hay un
// objetivo nuevo, para redibujar cuando el movimiento está apagado.
function createLook(onChange) {
  const root = document.documentElement;
  const hint = document.getElementById("look-hint");
  const KEYS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  const look = { x: 0, y: 0, update };
  const goal = { x: 0, y: 0 };
  let drag = null; // último punto del dedo o del mouse apretado

  const limit = (value) => Math.min(1, Math.max(-1, value));
  const active = () =>
    root.classList.contains("clock-closed") && !root.classList.contains("arriving");

  function aim(x, y) {
    goal.x = limit(x);
    goal.y = limit(y);
    // La pista se va cuando ya se ha mirado de verdad a algún lado
    if (Math.hypot(goal.x, goal.y) > 0.5) hint.classList.add("look-hint--done");
    onChange();
  }

  // Se acerca al objetivo con suavidad; devuelve si todavía se está moviendo.
  // Con seconds = Infinity llega de golpe.
  function update(seconds) {
    const [x, y] = active() ? [goal.x, goal.y] : [0, 0];
    const step = 1 - Math.exp(-seconds * 5);
    look.x += (x - look.x) * step;
    look.y += (y - look.y) * step;
    return Math.abs(x - look.x) + Math.abs(y - look.y) > 0.0005;
  }

  document.addEventListener("pointerdown", (event) => {
    if (active() && !event.target.closest("button, a")) drag = { x: event.clientX, y: event.clientY };
  });
  for (const type of ["pointerup", "pointercancel"]) {
    document.addEventListener(type, () => {
      drag = null;
    });
  }

  document.addEventListener("pointermove", (event) => {
    if (!active()) return;
    const { clientX, clientY } = event;
    if (event.pointerType === "mouse" && root.classList.contains("motion")) {
      aim((clientX / window.innerWidth) * 2 - 1, (clientY / window.innerHeight) * 2 - 1);
    } else if (drag) {
      // Como si se agarrara el paisaje: arrastrar a la derecha mira a la izquierda
      const reach = Math.min(window.innerWidth, window.innerHeight) * 0.6;
      aim(goal.x - (clientX - drag.x) / reach, goal.y - (clientY - drag.y) / reach);
      drag = { x: clientX, y: clientY };
    }
  });

  document.addEventListener("keydown", (event) => {
    const direction = KEYS[event.key];
    if (!direction || !active() || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    aim(goal.x + direction[0] * 0.25, goal.y + direction[1] * 0.25);
  });

  return look;
}
