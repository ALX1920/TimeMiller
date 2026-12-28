// =========================================================
// TimeMiller — "Tu tiempo en Miller": la vida de quien visita la página
//
// La fecha de nacimiento no se guarda ni se envía a ningún lado; al cerrar
// la página se olvida. Se carga antes que script.js, que llama a
// renderPersonal() en cada segundo y aporta las funciones de dibujo.
// =========================================================

const FIRST_BIRTH_YEAR = 1900;

const birthInput = document.getElementById("birth-date");
const personalResult = document.getElementById("personal-result");
const personalMessage = document.getElementById("personal-message");

let birthDate = null;
let personalCells = null;

const plural = (count, one, many) => `${count.toLocaleString("es-MX")} ${count === 1 ? one : many}`;

// Fecha local en el formato de <input type="date">
function toInputDate(date) {
  const two = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function describeLife(now) {
  const life = summarizeLife(birthDate, now);
  const nextDate = life.nextHourDate.toLocaleDateString("es-MX", { dateStyle: "long" });

  return (
    `En la Tierra has vivido ${plural(life.years, "año", "años")} ` +
    `(${plural(life.days, "día", "días")}). ` +
    `Cumplirás ${plural(life.nextHour, "hora", "horas")} en Miller el ${nextDate}. ` +
    `Y si todo ese tiempo lo hubieras vivido allá, en la Tierra habrían pasado ` +
    `${plural(life.earthYearsIfOnMiller, "año", "años")}.`
  );
}

function renderPersonal(now) {
  if (!birthDate) return;
  const miller = toMillerTime(now - birthDate);
  renderTime(personalCells, miller);
  personalCells.seconds.fraction.textContent = `.${pad(miller.fraction, 5)}`;
}

function updateBirthDate() {
  const now = new Date();
  const typed = birthInput.value;
  // Comparo texto: en formato AAAA-MM-DD el orden alfabético es el cronológico
  const valid = typed >= `${FIRST_BIRTH_YEAR}-01-01` && typed <= toInputDate(now);

  if (valid) {
    const [year, month, day] = typed.split("-").map(Number);
    birthDate = new Date(year, month - 1, day);
    personalCells ??= createTimeGrid("personal-time", ["hours", "minutes", "seconds"]);
    renderPersonal(now);
    personalMessage.textContent = describeLife(now);
  } else {
    birthDate = null;
    personalMessage.textContent = typed ? `Elige una fecha entre ${FIRST_BIRTH_YEAR} y hoy.` : "";
  }
  personalResult.hidden = !valid;
  document.getElementById("card-area").hidden = !valid;
  resetCard(); // en card.js
}

birthInput.min = `${FIRST_BIRTH_YEAR}-01-01`;
birthInput.max = toInputDate(new Date());
birthInput.addEventListener("input", updateBirthDate);
document.getElementById("personal-panel").hidden = false;
