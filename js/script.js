// =========================================================
// TimeMiller — interfaz del reloj (los cálculos están en time.js)
// =========================================================

const START_TIME_ZONE = "America/Mexico_City";

const UNIT_LABELS = {
  years: "años",
  months: "meses",
  days: "días",
  hours: "horas",
  minutes: "min",
  seconds: "seg",
};

const pad = (value, length = 2) => String(value).padStart(length, "0");

function createSpan(className, text = "") {
  const span = document.createElement("span");
  span.className = className;
  span.textContent = text;
  return span;
}

// Cambia un valor solo si es distinto, con un pequeño giro si el movimiento
// está activado (la clase "motion" la controla motion.js).
function setValue(element, node, text) {
  const previous = node.textContent;
  if (previous === text) return;
  node.textContent = text;

  if (previous && document.documentElement.classList.contains("motion")) {
    element.animate(
      [
        { transform: "translateY(-35%)", opacity: 0.2 },
        { transform: "none", opacity: 1 },
      ],
      { duration: 260, easing: "ease-out" },
    );
  }
}

// Crea las celdas una sola vez y devuelve el elemento del valor de cada
// unidad; después, en cada segundo, solo cambia el texto.
function createTimeGrid(containerId, units) {
  const container = document.getElementById(containerId);
  const values = {};

  for (const unit of units) {
    const cell = document.createElement("div");
    cell.className = "time-unit";
    values[unit] = createSpan("time-unit__value");
    cell.append(values[unit], createSpan("time-unit__label", UNIT_LABELS[unit]));
    container.append(cell);
  }

  return values;
}

const earthValues = createTimeGrid("earth-time", Object.keys(UNIT_LABELS));
const millerValues = createTimeGrid("miller-time", ["hours", "minutes", "seconds"]);

// Los decimales van en su propio elemento, más pequeño, junto a los segundos.
const millerSeconds = document.createTextNode("");
const millerFraction = createSpan("time-unit__fraction");
millerValues.seconds.append(millerSeconds, millerFraction);

const currentDateEl = document.getElementById("current-date");

function renderStaticInfo() {
  const startLabel = `${START_DATE.toLocaleString("es-MX", { timeZone: START_TIME_ZONE })} (CDMX)`;

  document.getElementById("start-date").textContent = startLabel;
  document.getElementById("info-text").textContent =
    `El tiempo corre desde el ${startLabel}, bajo la regla de que 1 hora en Miller ` +
    `equivale a 7 años en la Tierra. Un segundo allá dura unas 17 horas aquí.`;
}

function updateClock() {
  const now = new Date();

  const earth = calendarDiff(START_DATE, now);
  for (const [unit, element] of Object.entries(earthValues)) {
    setValue(element, element, pad(earth[unit]));
  }

  const miller = toMillerTime(now - START_DATE);
  setValue(millerValues.hours, millerValues.hours, pad(miller.hours));
  setValue(millerValues.minutes, millerValues.minutes, pad(miller.minutes));
  setValue(millerValues.seconds, millerSeconds, pad(miller.seconds));
  millerFraction.textContent = `.${pad(miller.fraction, 5)}`;

  currentDateEl.textContent = now.toLocaleString("es-MX");

  // sound.js escucha este aviso para sonar en sincronía con el reloj
  window.dispatchEvent(new Event("timemiller:tick"));

  // Me alineo con el siguiente cambio de segundo; un setInterval fijo se va
  // desfasando y termina saltándose segundos.
  setTimeout(updateClock, 1000 - (Date.now() % 1000));
}

renderStaticInfo();
updateClock();
