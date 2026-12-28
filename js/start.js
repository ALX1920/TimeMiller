// =========================================================
// TimeMiller — arranque: decide si hay movimiento antes de pintar nada
//
// Va en el <head> para que la llegada a la nave empiece con la página limpia,
// sin que el reloj aparezca un instante y se esconda. Pone tres clases en
// <html>: "motion" (la controla luego motion.js), "arriving" y "clock-closed"
// (la pantalla del reloj, que controla script.js).
// =========================================================
(() => {
  const root = document.documentElement;
  let saved = null;
  let clock = null;
  try {
    clock = localStorage.getItem("timemiller-clock");
    saved = localStorage.getItem("timemiller-motion");
  } catch {
    // Almacenamiento bloqueado: uso la preferencia del sistema
  }

  // Lo que elija la persona manda; si no ha elegido, respeto su sistema
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const motion = saved ? saved === "on" : !reduced;
  root.classList.toggle("motion", motion);
  root.classList.toggle("clock-closed", clock !== "open");
  root.classList.toggle("arriving", motion && !document.hidden);

  // Red de seguridad: pase lo que pase con los demás archivos, el reloj se ve
  setTimeout(() => root.classList.remove("arriving"), 7000);
})();
