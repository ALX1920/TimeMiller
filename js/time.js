// =========================================================
// TimeMiller — cálculo de tiempo (funciones puras, sin DOM)
//
// Es un script clásico y no un módulo ES para que index.html siga
// funcionando al abrirlo directamente (file://). El bloque del final
// permite importarlo desde Node en los tests.
// =========================================================

// Fecha fija con offset explícito (hora del centro de México) para que todos
// los visitantes vean el mismo tiempo, sin importar su zona horaria.
const START_DATE = new Date("2014-11-07T00:00:00-06:00");

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_YEAR = 365.25 * 24 * MS_PER_HOUR; // año juliano

// 1 hora en Miller = 7 años en la Tierra
const MILLER_FACTOR = (7 * MS_PER_YEAR) / MS_PER_HOUR;

// Suma meses de calendario en UTC. START_DATE cae en día 7, así que nunca
// hay desbordamiento de fin de mes (31 → día 1 del mes siguiente).
function addUTCMonths(date, months) {
  const result = new Date(date.getTime());
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

// Diferencia de calendario real entre dos fechas: respeta años bisiestos y
// la duración real de cada mes. Si end es anterior a start (reloj del
// visitante mal configurado), devuelve todo en cero.
function calendarDiff(start, end) {
  if (end < start) end = start;

  let totalMonths =
    (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (end.getUTCMonth() - start.getUTCMonth());

  if (addUTCMonths(start, totalMonths) > end) totalMonths -= 1;

  const totalSeconds = Math.floor((end - addUTCMonths(start, totalMonths)) / 1000);

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor(totalSeconds / 3600) % 24,
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
  };
}

// Convierte ms terrestres a horas, minutos y segundos en Miller. Un segundo
// allá dura unas 17 horas aquí, así que devuelvo también las cienmilésimas
// de segundo: es lo que permite ver que el reloj avanza.
function toMillerTime(earthMs) {
  const totalUnits = Math.floor((Math.max(0, earthMs) / MILLER_FACTOR) * 100);
  const totalSeconds = Math.floor(totalUnits / 100000);

  return {
    hours: Math.floor(totalSeconds / 3600),
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
    fraction: totalUnits % 100000,
  };
}

if (typeof module !== "undefined") {
  module.exports = { START_DATE, MILLER_FACTOR, calendarDiff, toMillerTime };
}
