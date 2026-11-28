// =========================================================
// TimeMiller — lógica del reloj de dilatación temporal
// =========================================================

// --- CONFIG ---
// Fecha fija con offset explícito (hora del centro de México) para que todos
// los visitantes vean el mismo tiempo, sin importar su zona horaria.
const START_DATE = new Date("2014-11-07T00:00:00-06:00");
const START_TIME_ZONE = "America/Mexico_City";
const MILLER_RATIO_MS = 7 * 365 * 24 * 60 * 60 * 1000; // ms en la Tierra por 1 hora en Miller

// URL del backend del contador de visitas (Django).
// Se deja vacío ("") para desactivar el contador sin tocar más código.
// Ejemplo: "https://api.tu-dominio.dev"
const VISITS_API_BASE = "";

const UNIT_LABELS = {
  years: "años",
  months: "meses",
  days: "días",
  hours: "horas",
  minutes: "min",
  seconds: "seg",
};

// --- CÁLCULO DE TIEMPO ---

// Descompone un resto en ms (< 1 mes) en días, horas, minutos y segundos.
function splitDayTime(ms) {
  let totalSeconds = Math.max(0, Math.floor(ms / 1000));

  const days = Math.floor(totalSeconds / 86400);
  totalSeconds %= 86400;

  const hours = Math.floor(totalSeconds / 3600);
  totalSeconds %= 3600;

  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds };
}

// Suma meses de calendario en UTC. START_DATE cae en día 7, así que nunca
// hay desbordamiento de fin de mes (31 → día 1 del mes siguiente).
function addUTCMonths(date, months) {
  const result = new Date(date.getTime());
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

// Diferencia de calendario real entre dos fechas: respeta años bisiestos y
// la duración real de cada mes (en vez de aproximar 365 y 30 días).
function calendarDiff(start, end) {
  let totalMonths =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth());

  let anchor = addUTCMonths(start, totalMonths);
  if (anchor > end) {
    totalMonths -= 1;
    anchor = addUTCMonths(start, totalMonths);
  }

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    ...splitDayTime(end - anchor),
  };
}

// Descompone una duración (sin fecha de calendario asociada), usada para
// el tiempo de Miller. Usa el año juliano (365.25 días) y meses de 1/12 de
// año, así los meses siempre quedan en 0–11 y los días en 0–30.
const MS_PER_YEAR = 365.25 * 86400 * 1000;
const MS_PER_MONTH = MS_PER_YEAR / 12;

function breakDownDuration(ms) {
  const safeMs = Math.max(0, ms);
  const years = Math.floor(safeMs / MS_PER_YEAR);
  const afterYears = safeMs - years * MS_PER_YEAR;
  const months = Math.floor(afterYears / MS_PER_MONTH);

  return { years, months, ...splitDayTime(afterYears - months * MS_PER_MONTH) };
}

// --- RENDER DEL PANEL TIPO HUD ---
function renderTimeGrid(containerId, timeObj) {
  const container = document.getElementById(containerId);
  if (!container) return;

  container.innerHTML = Object.entries(timeObj)
    .map(([unit, value]) => `
      <div class="time-unit">
        <span class="time-unit__value">${String(value).padStart(2, "0")}</span>
        <span class="time-unit__label">${UNIT_LABELS[unit] ?? unit}</span>
      </div>
    `)
    .join("");
}

// --- CONTADOR DE VISITAS (backend Django, opcional) ---
async function initVisitCounter() {
  const badge = document.getElementById("visits");
  const countEl = document.getElementById("visits-count");
  if (!VISITS_API_BASE || !badge || !countEl) return;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(`${VISITS_API_BASE}/api/visits/register/`, {
      method: "POST",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    countEl.textContent = data.visits.toLocaleString("es-MX");
    badge.hidden = false;
  } catch (err) {
    // Si el backend no está disponible, no mostramos el contador
    // en vez de romper la página.
    console.debug("Contador de visitas no disponible:", err.message);
    badge.hidden = true;
  } finally {
    clearTimeout(timeout);
  }
}

// --- LOOP PRINCIPAL ---
function updateTime() {
  const now = new Date();

  const earthElapsedMs = now - START_DATE;
  renderTimeGrid("earth-time", calendarDiff(START_DATE, now));

  const millerElapsedHours = earthElapsedMs / MILLER_RATIO_MS;
  const millerElapsedMs = millerElapsedHours * 60 * 60 * 1000;
  renderTimeGrid("miller-time", breakDownDuration(millerElapsedMs));

  const startDateEl = document.getElementById("start-date");
  const currentDateEl = document.getElementById("current-date");
  const infoTextEl = document.getElementById("info-text");

  const startLabel =
    START_DATE.toLocaleString("es-MX", { timeZone: START_TIME_ZONE }) + " (CDMX)";

  if (startDateEl) startDateEl.textContent = startLabel;
  if (currentDateEl) currentDateEl.textContent = now.toLocaleString("es-MX");
  if (infoTextEl) {
    infoTextEl.textContent =
      `El tiempo corre desde el ${startLabel}, ` +
      `bajo la regla de que 1 hora en Miller equivale a 7 años en la Tierra.`;
  }
}

setInterval(updateTime, 1000);
updateTime();
initVisitCounter();
