// =========================================================
// TimeMiller — interfaz del reloj (los cálculos están en time.js)
//
// Hay dos puntos de vista, con la misma fecha de inicio:
//   - Desde la Tierra (normal): aquí pasan los años y en Miller, minutos.
//   - Desde Miller (invertido): allá corre el tiempo normal y en la Tierra
//     pasan unas 17 horas por cada segundo.
// =========================================================

const START_TIME_ZONE = "America/Mexico_City";
const START_LABEL = `${START_DATE.toLocaleString("es-MX", { timeZone: START_TIME_ZONE })} (CDMX)`;

const UNIT_LABELS = {
  years: "años",
  months: "meses",
  days: "días",
  hours: "horas",
  minutes: "min",
  seconds: "seg",
};
const ALL_UNITS = Object.keys(UNIT_LABELS);

const byId = (id) => document.getElementById(id);
const pad = (value, length = 2) => String(value).padStart(length, "0");

const main = byId("main");
const earthPanel = byId("earth-panel");
const millerPanel = byId("miller-panel");
const invertButton = byId("invert-toggle");

let inverted = false;
let earthCells = {};
let millerCells = {};

function createSpan(className, text = "") {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

// Crea las celdas de un panel; después, en cada segundo, solo cambia el texto.
// Los decimales van en su propio elemento, más pequeño, junto al número.
function createTimeGrid(containerId, units) {
  const cells = {};
  const elements = units.map((unit) => {
    const value = createSpan("time-unit__value");
    const number = document.createTextNode("");
    const fraction = createSpan("time-unit__fraction");
    value.append(number, fraction);
    cells[unit] = { value, number, fraction };

    const cell = document.createElement("div");
    cell.className = "time-unit";
    cell.append(value, createSpan("time-unit__label", UNIT_LABELS[unit]));
    return cell;
  });

  byId(containerId).replaceChildren(...elements);
  return cells;
}

// Cambia un número solo si es distinto, con un pequeño giro si el movimiento
// está activado (la clase "motion" la controla motion.js).
function setNumber({ value, number }, text) {
  const previous = number.data;
  if (previous === text) return;
  number.data = text;

  if (previous && document.documentElement.classList.contains("motion")) {
    value.animate(
      [
        { transform: "translateY(-35%)", opacity: 0.2 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 260, easing: "ease-out" },
    );
  }
}

function renderTime(cells, time) {
  for (const [unit, cell] of Object.entries(cells)) {
    const amount = time[unit];
    setNumber(cell, amount > 999 ? amount.toLocaleString("es-MX") : pad(amount));
  }
}

function render() {
  const now = new Date();
  const lived = calendarDiff(START_DATE, now);

  if (inverted) {
    renderTime(millerCells, lived);
    renderTime(earthCells, toEarthTime(now - START_DATE));
  } else {
    const miller = toMillerTime(now - START_DATE);
    renderTime(earthCells, lived);
    renderTime(millerCells, miller);
    millerCells.seconds.fraction.textContent = `.${pad(miller.fraction, 5)}`;
  }

  // Resumen en el botón, para cuando la pantalla está cerrada
  const { hours, minutes, seconds } = inverted ? lived : toMillerTime(now - START_DATE);
  byId("mini-clock").textContent = [hours, minutes, seconds].map((n) => pad(n)).join(":");

  renderPersonal(now);
  byId("current-date").textContent = now.toLocaleString("es-MX");
}

// Prepara los paneles, los títulos y el texto para el punto de vista elegido
function setInverted(value) {
  inverted = value;
  invertButton.setAttribute("aria-pressed", String(inverted));

  earthCells = createTimeGrid("earth-time", ALL_UNITS);
  millerCells = createTimeGrid("miller-time", inverted ? ALL_UNITS : ["hours", "minutes", "seconds"]);
  earthCells.years.value.classList.toggle("time-unit__value--long", inverted);

  // Primero va el lugar desde el que se mira
  if (inverted) main.insertBefore(millerPanel, earthPanel);
  else main.insertBefore(earthPanel, millerPanel);

  byId("earth-heading").textContent = inverted
    ? "Tiempo equivalente en la Tierra"
    : "Tiempo transcurrido en la Tierra";
  byId("miller-heading").textContent = inverted
    ? "Tiempo transcurrido en Miller"
    : "Tiempo equivalente en Miller";
  byId("info-text").textContent = inverted
    ? `Imagina que llegaste a Miller el ${START_LABEL} y sigues ahí: por cada segundo ` +
      `que vives allá, en la Tierra pasan unas 17 horas; por cada hora, 7 años.`
    : `El tiempo corre desde el ${START_LABEL}, bajo la regla de que 1 hora en Miller ` +
      `equivale a 7 años en la Tierra. Un segundo allá dura unas 17 horas aquí.`;

  render();
}

// La pantalla del reloj empieza cerrada para dejar ver el paisaje; start.js
// pone la clase antes de pintar y aquí se recuerda lo que elija la persona.
const clockButton = byId("clock-toggle");

function setClockOpen(open) {
  document.documentElement.classList.toggle("clock-closed", !open);
  clockButton.setAttribute("aria-expanded", String(open));
  byId("clock-action").textContent = open ? "Cerrar reloj" : "Abrir reloj";
  byId("mini-clock").hidden = open;
  window.refreshView?.();
}

function toggleClock() {
  const open = document.documentElement.classList.contains("clock-closed");
  setClockOpen(open);
  window.scrollTo(0, 0);
  clockButton.focus({ preventScroll: true });
  try {
    localStorage.setItem("timemiller-clock", open ? "open" : "closed");
  } catch {
    // Sin almacenamiento, la elección dura solo esta visita
  }
}

// Viaje entre los dos puntos de vista: los paneles se apartan, la nave entra
// en el planeta de Miller (o sale de él) y, entre las nubes, cambia el contenido. Uso temporizadores
// y no el final de la animación para que siempre termine, aunque el navegador
// la pause. Con el movimiento apagado, el cambio es inmediato.
const TRAVEL_MS = 4200;
let traveling = false;

function travelTo(value) {
  if (traveling) return;
  const root = document.documentElement;
  const animated = root.classList.contains("motion");
  window.changeSoundScene?.(value, animated ? TRAVEL_MS : 1200);

  if (!animated) {
    window.setPlace(value);
    setInverted(value);
    return;
  }

  traveling = true;
  invertButton.setAttribute("aria-pressed", String(value));
  root.classList.add("traveling");
  window.startTravel(TRAVEL_MS, value);
  setTimeout(() => setInverted(value), TRAVEL_MS * 0.5);
  setTimeout(() => {
    root.classList.remove("traveling");
    traveling = false;
  }, TRAVEL_MS * 0.85);
}

function tick() {
  render();
  window.beatSecond?.();
  // Me alineo con el siguiente cambio de segundo; un setInterval fijo se va
  // desfasando y termina saltándose segundos.
  setTimeout(tick, 1000 - (Date.now() % 1000));
}

byId("start-date").textContent = START_LABEL;
invertButton.addEventListener("click", () => travelTo(!inverted));
invertButton.hidden = false;
clockButton.addEventListener("click", toggleClock);
byId("clock-close").addEventListener("click", toggleClock);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && clockButton.ariaExpanded === "true") toggleClock();
});
clockButton.hidden = false;
setClockOpen(!document.documentElement.classList.contains("clock-closed"));
setInverted(false);
tick();
