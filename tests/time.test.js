// Se ejecuta con: node --test tests/*.test.js   (sin dependencias)
const test = require("node:test");
const assert = require("node:assert/strict");

const { START_DATE, MILLER_FACTOR, calendarDiff, toMillerTime, toEarthTime } = require("../js/time.js");

const diff = (iso) => calendarDiff(START_DATE, new Date(iso));
const zero = { years: 0, months: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };

test("la fecha de inicio no depende de la zona horaria", () => {
  assert.equal(START_DATE.toISOString(), "2014-11-07T06:00:00.000Z");
});

test("un aniversario exacto son años enteros", () => {
  assert.deepEqual(diff("2026-11-07T00:00:00-06:00"), { ...zero, years: 12 });
});

test("un segundo antes del aniversario no muestra 12 meses", () => {
  assert.deepEqual(diff("2015-11-06T23:59:59-06:00"), {
    years: 0,
    months: 11,
    days: 30,
    hours: 23,
    minutes: 59,
    seconds: 59,
  });
});

test("respeta los años bisiestos", () => {
  assert.deepEqual(diff("2026-11-26T12:00:00-06:00"), { ...zero, years: 12, days: 19, hours: 12 });
  assert.equal(diff("2016-03-06T00:00:00-06:00").days, 28); // febrero de 29 días
});

test("una fecha anterior al inicio devuelve ceros", () => {
  assert.deepEqual(diff("2010-01-01T00:00:00Z"), zero);
  assert.deepEqual(toMillerTime(-5000), { hours: 0, minutes: 0, seconds: 0, fraction: 0 });
});

test("las unidades siempre están en rango", () => {
  for (let day = 0; day < 40000; day += 1) {
    const r = calendarDiff(START_DATE, new Date(START_DATE.getTime() + day * 86400000 + 12345678));
    assert.ok(r.months >= 0 && r.months <= 11, `meses: ${r.months}`);
    assert.ok(r.days >= 0 && r.days <= 30, `días: ${r.days}`);
  }
});

test("7 años en la Tierra son 1 hora en Miller", () => {
  const sevenYears = 7 * 365.25 * 86400000;
  assert.deepEqual(toMillerTime(sevenYears), { hours: 1, minutes: 0, seconds: 0, fraction: 0 });
});

test("el reloj de Miller avanza cada segundo terrestre", () => {
  assert.ok(MILLER_FACTOR < 100000);
  let previous = toMillerTime(0).fraction;
  for (let s = 1; s <= 1000; s += 1) {
    const { fraction } = toMillerTime(s * 1000);
    assert.ok(fraction > previous);
    previous = fraction;
  }
});

test("1 hora vivida en Miller son 7 años exactos en la Tierra", () => {
  assert.deepEqual(toEarthTime(3600 * 1000), { ...zero, years: 7 });
});

test("1 segundo vivido en Miller son 17 h 2 min 42 s en la Tierra", () => {
  assert.deepEqual(toEarthTime(1000), { ...zero, hours: 17, minutes: 2, seconds: 42 });
  assert.deepEqual(toEarthTime(-1000), zero);
});

test("invertir el tiempo no pierde precisión tras décadas en Miller", () => {
  const seconds = 50 * 365.25 * 86400 + 1;
  assert.deepEqual(toEarthTime(seconds * 1000), {
    ...zero,
    years: 50 * MILLER_FACTOR,
    hours: 17,
    minutes: 2,
    seconds: 42,
  });
});
