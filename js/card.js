// =========================================================
// TimeMiller — tarjeta para compartir "Tu tiempo en Miller"
//
// La imagen se dibuja en el navegador y no se sube a ningún lado. A
// propósito no lleva segundos, días ni fechas: con ellos cualquiera podría
// deducir la fecha de nacimiento de quien la comparte.
// =========================================================

// focusX, focusY y zoom encuadran el cruce del halo con el disco
const CARD = { width: 1080, height: 1350, margin: 90, focusX: 0.64, focusY: 1, zoom: 1.25 };
const SITE_HOST = "timemiller.gargantua.interestelar.alejandromtz.dev";

const cardSection = document.getElementById("card");
const cardCanvas = document.getElementById("card-canvas");
const cardMessage = document.getElementById("card-message");
const createCardButton = document.getElementById("card-create");
const shareCardButton = document.getElementById("card-share");
const downloadCardButton = document.getElementById("card-download");

let cardFile = null;
let cardRequest = 0; // descarta una tarjeta a medias si cambia la fecha

function describeCard(birth, now) {
  const { hours, minutes, seconds } = toMillerTime(now - birth);
  const { years } = summarizeLife(birth, now);
  return {
    miller: hours + minutes > 0 ? `${hours} h ${minutes} min` : `${seconds} s`,
    earth: years > 0 ? plural(years, "año", "años") : "menos de 1 año",
  };
}

function loadCardBackground() {
  return new Promise((resolve) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image));
    image.addEventListener("error", () => resolve(null));
    image.src = "img/gargantua.webp";
  });
}

function drawCard(text, background) {
  const { width, height, margin, focusX, focusY, zoom } = CARD;
  cardCanvas.width = width; // también borra lo que hubiera
  cardCanvas.height = height;
  const ctx = cardCanvas.getContext("2d");

  ctx.fillStyle = "#06070c";
  ctx.fillRect(0, 0, width, height);
  if (background) {
    const scale = Math.max(width / background.width, height / background.height) * zoom;
    const [w, h] = [background.width * scale, background.height * scale];
    ctx.drawImage(background, (width - w) * focusX, (height - h) * focusY, w, h);

    // Tiño los blancos quemados de la foto con el naranja del gas
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = "#ffd0a0";
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = "source-over";
  }

  // Oscurezco arriba y abajo, donde va el texto, y dejo ver el gas en medio
  const shade = ctx.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, "rgba(6, 7, 12, 0.85)");
  shade.addColorStop(0.2, "rgba(6, 7, 12, 0.15)");
  shade.addColorStop(0.48, "rgba(6, 7, 12, 0.1)");
  shade.addColorStop(0.62, "rgba(6, 7, 12, 0.88)");
  shade.addColorStop(1, "rgba(6, 7, 12, 0.96)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);

  const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = "center";

  // Escribe una línea centrada y la encoge si no cabe entre los márgenes
  function line(content, y, size, { font = SANS, weight = 400, color = "#f4f4f6", glow = 0 } = {}) {
    ctx.font = `${weight} ${size}px ${font}`;
    const fit = Math.min(1, (width - margin * 2) / ctx.measureText(content).width);
    ctx.font = `${weight} ${Math.floor(size * fit)}px ${font}`;
    ctx.shadowColor = "rgba(255, 159, 67, 0.7)";
    ctx.shadowBlur = glow;
    ctx.fillStyle = color;
    ctx.fillText(content, width / 2, y);
  }

  line("TimeMiller", 170, 92, { font: MONO, weight: 700, color: "#fff8ec", glow: 40 });
  line("En el planeta de Miller he vivido", 850, 46, { color: "#ffd8a8" });
  line(text.miller, 1000, 150, { font: MONO, weight: 700, color: "#ffe3bd", glow: 30 });
  line(`En la Tierra: ${text.earth}`, 1090, 46);
  line("¿Y tú? Descúbrelo en", 1218, 34, { color: "#c4cbd8" });
  line(SITE_HOST, 1268, 34, { font: MONO, color: "#ffd27f" });
}

const cardToBlob = () =>
  new Promise((resolve, reject) => {
    cardCanvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("sin imagen"))), "image/png");
  });

async function createCard() {
  const request = (cardRequest += 1);
  const text = describeCard(birthDate, new Date());
  createCardButton.disabled = true;

  try {
    const background = await loadCardBackground();
    if (request !== cardRequest) return;

    let blob;
    try {
      drawCard(text, background);
      blob = await cardToBlob();
    } catch {
      // Con la página abierta como archivo suelto, el navegador no deja
      // exportar la foto: hago la tarjeta sin ella. El canvas ya usado
      // queda bloqueado hasta que drawCard lo reinicia.
      drawCard(text, null);
      blob = await cardToBlob();
    }
    if (request !== cardRequest) return;

    cardFile = new File([blob], "mi-tiempo-en-miller.png", { type: "image/png" });
    cardCanvas.setAttribute(
      "aria-label",
      `Tarjeta: en el planeta de Miller he vivido ${text.miller}; en la Tierra, ${text.earth}.`,
    );
    shareCardButton.hidden = !navigator.canShare?.({ files: [cardFile] });
    cardMessage.textContent = "Tu tarjeta está lista.";
    cardSection.hidden = false;
    createCardButton.hidden = true;
  } catch {
    if (request === cardRequest) cardMessage.textContent = "No se pudo crear la tarjeta.";
  } finally {
    if (request === cardRequest) createCardButton.disabled = false;
  }
}

// personal.js la llama cuando cambia la fecha: la tarjeta anterior ya no vale
function resetCard() {
  cardRequest += 1;
  cardFile = null;
  cardSection.hidden = true;
  cardMessage.textContent = "";
  createCardButton.hidden = false;
  createCardButton.disabled = false;
}

async function shareCard() {
  const { miller } = describeCard(birthDate, new Date());
  try {
    await navigator.share({
      files: [cardFile],
      text: `En el planeta de Miller he vivido ${miller}. ¿Y tú? https://${SITE_HOST}/`,
    });
  } catch (error) {
    // AbortError: la persona cerró el menú sin compartir; no es un fallo
    if (error.name !== "AbortError") {
      cardMessage.textContent = "No se pudo compartir. Descarga la imagen y compártela tú.";
    }
  }
}

function downloadCard() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(cardFile);
  link.download = cardFile.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

createCardButton.addEventListener("click", createCard);
shareCardButton.addEventListener("click", shareCard);
downloadCardButton.addEventListener("click", downloadCard);
