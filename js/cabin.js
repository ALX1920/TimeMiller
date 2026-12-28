// =========================================================
// TimeMiller — la cabina de la nave, dibujada en un canvas
//
// Es un diseño propio. La cabina se dibuja una vez por tamaño de pantalla y se
// guarda; durante la llegada se dibuja encima la compuerta que se abre.
// =========================================================

// Devuelve { resize, still, arrive }. La cabina se dibuja algo más grande que la
// pantalla (margin), para poder desplazarla al mirar hacia los lados.
function createCabin(canvas) {
  const ctx = canvas.getContext("2d");
  const picture = document.createElement("canvas"); // la cabina ya dibujada
  let width = 0;
  let height = 0;
  let ratio = 1;
  let margin = { x: 0, y: 0 };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const ease = (from, to, value) => {
    const t = clamp((value - from) / (to - from), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // El hueco de la ventana: un rectángulo con las esquinas cortadas
  function windowPath(c, grow = 0) {
    const side = clamp(width * 0.045, 7, 74) - grow;
    const top = clamp(height * 0.045, 12, 46) - grow;
    const bottom = height - clamp(height * 0.1, 34, 96) + grow;
    const cut = clamp(Math.min(width, height) * 0.16, 34, 150);
    c.moveTo(side + cut, top);
    c.lineTo(width - side - cut, top);
    c.lineTo(width - side, top + cut);
    c.lineTo(width - side, bottom - cut * 0.7);
    c.lineTo(width - side - cut * 0.7, bottom);
    c.lineTo(side + cut * 0.7, bottom);
    c.lineTo(side, bottom - cut * 0.7);
    c.lineTo(side, top + cut);
    c.closePath();
    return bottom;
  }

  function metal(c, x0, y0, x1, y1) {
    const gradient = c.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, "#1b1f29");
    gradient.addColorStop(0.5, "#0d1017");
    gradient.addColorStop(1, "#20242f");
    return gradient;
  }

  // Dos travesaños inclinados, a los lados del reloj. Solo si hay sitio.
  function drawStruts(c, bottom) {
    if (width < 1080) return;
    for (const sign of [-1, 1]) {
      const topX = width / 2 + sign * 440;
      const bottomX = width / 2 + sign * Math.min(560, width / 2 - 40);
      c.fillStyle = metal(c, topX - 12, 0, topX + 12, 0);
      c.beginPath();
      c.moveTo(topX - 8, -margin.y);
      c.lineTo(topX + 8, -margin.y);
      c.lineTo(bottomX + 13, bottom + 4);
      c.lineTo(bottomX - 13, bottom + 4);
      c.fill();
      // Canto iluminado por el disco, que queda a la derecha
      c.strokeStyle = "rgba(255, 176, 104, 0.4)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.moveTo(topX + 8, -margin.y);
      c.lineTo(bottomX + 13, bottom + 4);
      c.stroke();
    }
  }

  // Tablero: pantallas pequeñas con trazos y filas de luces
  function drawConsole(c, bottom) {
    const deep = height - bottom;
    const size = deep * 0.5;
    const y = bottom + deep * 0.3;
    const count = Math.max(2, Math.floor((width * 0.8) / (size * 3.4)));
    const step = (width * 0.8) / count;

    for (let i = 0; i < count; i += 1) {
      const x = width * 0.1 + step * i + step * 0.12;
      const w = step * 0.5;
      const warm = i % 3 === 1;
      c.fillStyle = "#05070b";
      c.fillRect(x, y, w, size);
      c.strokeStyle = warm ? "rgba(255, 170, 90, 0.75)" : "rgba(130, 190, 220, 0.65)";
      c.lineWidth = 1;
      c.strokeRect(x, y, w, size);
      c.beginPath();
      for (let k = 0; k <= 20; k += 1) {
        const wave = Math.sin(k * 0.9 + i * 2) * Math.sin(k * 0.31 + i);
        c.lineTo(x + 3 + ((w - 6) * k) / 20, y + size * (0.5 + wave * 0.32));
      }
      c.stroke();

      for (let k = 0; k < 6; k += 1) {
        c.fillStyle = (k * 7 + i * 3) % 5 === 0 ? "#ff9f43" : (k + i) % 2 ? "#3d4656" : "#8fb8cc";
        c.beginPath();
        c.arc(
          x + w + step * (0.09 + 0.09 * (k % 3)),
          y + size * (0.28 + 0.44 * Math.floor(k / 3)),
          clamp(size * 0.07, 1.2, 3),
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
  }

  function paintCabin() {
    picture.width = (width + margin.x * 2) * ratio;
    picture.height = (height + margin.y * 2) * ratio;
    const c = picture.getContext("2d");
    c.setTransform(ratio, 0, 0, ratio, margin.x * ratio, margin.y * ratio);

    c.fillStyle = metal(c, 0, 0, width, height);
    c.beginPath();
    c.rect(-margin.x, -margin.y, width + margin.x * 2, height + margin.y * 2);
    const bottom = windowPath(c);
    c.fill("evenodd");

    // Bisel: una línea oscura y otra que recoge la luz de fuera
    c.lineJoin = "round";
    c.strokeStyle = "#04050a";
    c.lineWidth = 7;
    c.beginPath();
    windowPath(c);
    c.stroke();
    const light = c.createLinearGradient(0, 0, width, 0);
    light.addColorStop(0, "rgba(130, 150, 185, 0.45)");
    light.addColorStop(1, "rgba(255, 176, 104, 0.8)");
    c.strokeStyle = light;
    c.lineWidth = 1.5;
    c.beginPath();
    windowPath(c, 3);
    c.stroke();

    drawStruts(c, bottom);
    drawConsole(c, bottom);
  }

  // Compuerta cerrada (gap 0) o abriéndose hacia los lados (hasta 1)
  function drawDoors(gap) {
    const half = width / 2;
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.translate(half + sign * gap * (half + 20), height / 2);
      ctx.scale(sign, 1);
      const plate = ctx.createLinearGradient(0, 0, half, 0);
      plate.addColorStop(0, "#39404f");
      plate.addColorStop(0.5, "#232833");
      plate.addColorStop(1, "#12151d");
      ctx.fillStyle = plate;
      ctx.fillRect(0, -height, width, height * 2);

      ctx.strokeStyle = "rgba(170, 185, 215, 0.35)";
      ctx.lineWidth = 2;
      for (const y of [-0.3, 0.3]) {
        ctx.beginPath();
        ctx.moveTo(0, y * height);
        ctx.lineTo(half * 0.45, y * height);
        ctx.lineTo(half * 0.65, y * height * 0.6);
        ctx.lineTo(half * 1.2, y * height * 0.6);
        ctx.stroke();
      }
      // Franja de aviso junto a la unión
      ctx.fillStyle = "#c97a2c";
      const block = Math.max(18, height / 26);
      for (let y = -height / 2 - block; y < height / 2 + block; y += block * 2) {
        ctx.beginPath();
        ctx.moveTo(8, y);
        ctx.lineTo(22, y - 10);
        ctx.lineTo(22, y + block - 10);
        ctx.lineTo(8, y + block);
        ctx.fill();
      }
      ctx.fillStyle = "#04050a";
      ctx.fillRect(0, -height, 3, height * 2);
      ctx.restore();
    }
  }

  // La compuerta vista desde fuera: un círculo que crece al acercarse
  function drawHatch(size) {
    const radius = Math.hypot(width, height) * 0.56;
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(size, size);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();
    ctx.translate(-width / 2, -height / 2);
    drawDoors(0);
    ctx.restore();
    // drawDoors deja su propio trazo: vuelvo a marcar el círculo
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "#4a5160";
    ctx.lineWidth = radius * 0.14;
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 190, 120, 0.7)";
    ctx.lineWidth = radius * 0.02;
    ctx.stroke();
    ctx.fillStyle = "#bfe0ff";
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * radius, Math.sin(angle) * radius, radius * 0.022, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function clear() {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
  }

  function place(scale, look) {
    const w = (width + margin.x * 2) * scale;
    const h = (height + margin.y * 2) * scale;
    ctx.drawImage(
      picture,
      (width - w) / 2 - look.x * margin.x,
      (height - h) / 2 - look.y * margin.y,
      w,
      h,
    );
  }

  // La cabina quieta, vista según hacia dónde se mira (look.js)
  function still(look) {
    clear();
    place(1, look);
  }

  return {
    resize(newWidth, newHeight, newRatio) {
      width = newWidth;
      height = newHeight;
      ratio = newRatio;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      margin = { x: Math.max(24, width * 0.07), y: height * 0.06 };
      paintCabin();
    },

    still,

    // progress va de 0 (lejos de la nave) a 1 (sentados en la cabina)
    arrive(progress) {
      clear();
      const hatch = ease(0.3, 0.64, progress);
      const gap = ease(0.68, 0.92, progress);
      if (hatch >= 1) {
        place(1 + 0.18 * (1 - ease(0.66, 1, progress)), { x: 0, y: 0 });
        // Las luces se encienden al entrar
        ctx.fillStyle = `rgba(3, 4, 8, ${0.75 * (1 - ease(0.72, 0.98, progress))})`;
        ctx.fillRect(0, 0, width, height);
        if (gap < 1) drawDoors(gap);
      } else if (hatch > 0) {
        ctx.globalAlpha = Math.min(1, hatch * 12);
        drawHatch(0.012 * Math.pow(1 / 0.012, hatch));
        ctx.globalAlpha = 1;
      }
    },
  };
}
