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

// Al revés: ms vividos en Miller convertidos a tiempo en la Tierra. Son cientos
// de miles de años, más de lo que admite Date, así que uso años julianos y
// meses de 1/12 de año. Trabajo en segundos enteros para no perder precisión.
function toEarthTime(millerMs) {
  const SECONDS_PER_YEAR = MS_PER_YEAR / 1000;
  const SECONDS_PER_MONTH = SECONDS_PER_YEAR / 12;

  const total = Math.floor(Math.max(0, millerMs) / 1000) * MILLER_FACTOR;
  const afterYears = total % SECONDS_PER_YEAR;
  const afterMonths = afterYears % SECONDS_PER_MONTH;

  return {
    years: Math.floor(total / SECONDS_PER_YEAR),
    months: Math.floor(afterYears / SECONDS_PER_MONTH),
    days: Math.floor(afterMonths / 86400),
    hours: Math.floor(afterMonths / 3600) % 24,
    minutes: Math.floor(afterMonths / 60) % 60,
    seconds: afterMonths % 60,
  };
}

// Datos de una vida que empezó en birth (medianoche local). Los años se cuentan
// por cumpleaños; las horas en Miller, cada 7 años julianos.
function summarizeLife(birth, now) {
  const elapsed = Math.max(0, now - birth);
  const birthdayPending =
    now.getMonth() < birth.getMonth() ||
    (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate());
  const nextHour = Math.floor(elapsed / (MILLER_FACTOR * MS_PER_HOUR)) + 1;

  return {
    years: Math.max(0, now.getFullYear() - birth.getFullYear() - (birthdayPending ? 1 : 0)),
    days: Math.floor(elapsed / (24 * MS_PER_HOUR)),
    nextHour,
    nextHourDate: new Date(birth.getTime() + nextHour * MILLER_FACTOR * MS_PER_HOUR),
    earthYearsIfOnMiller: toEarthTime(elapsed).years,
  };
}

if (typeof module !== "undefined") {
  module.exports = {
    START_DATE,
    MILLER_FACTOR,
    calendarDiff,
    toMillerTime,
    toEarthTime,
    summarizeLife,
  };
}
