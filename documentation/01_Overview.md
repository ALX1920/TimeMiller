# 📘 TimeMiller — Resumen

_Actualizado el 27 de diciembre de 2026._

**TimeMiller** es una página inspirada en la dilatación temporal de
_Interstellar_. Compara el tiempo que ha pasado en la Tierra desde el estreno de la
película (7 de noviembre de 2014) con el que habría pasado en el planeta de Miller:

**1 hora en Miller = 7 años en la Tierra**

Está publicada en <https://timemiller.gargantua.interestelar.alejandromtz.dev>.

## Qué hace

- **Llegada:** la cámara se acerca a una nave, se abre la compuerta y todo se ve
  desde la cabina.
- **Gargantúa:** el gas gira siguiendo la curva que la gravedad da a la luz. Se
  puede mirar alrededor con el mouse, el dedo o las flechas.
- **Reloj:** el tiempo en la Tierra y en Miller, en una pantalla que se abre y se
  cierra.
- **Invertir el tiempo:** la nave baja al océano de Miller. Cada segundo suena un
  latido, y son 17 horas en la Tierra.
- **Tu tiempo en Miller:** cuánto ha vivido alguien allá según su fecha de
  nacimiento, con una tarjeta para compartir. La fecha no se guarda ni se envía.
- **Sonido y movimiento:** se apagan con un botón, y se respeta
  `prefers-reduced-motion`.

## Cómo está hecha

- HTML, CSS y JavaScript, sin dependencias ni servidor propio, en GitHub Pages.
- WebGL para la vista, Canvas para la cabina y las partículas, y Web Audio para el
  sonido.
- Sin WebGL, o al abrirla como archivo suelto, puede quedar una imagen fija.
- El contador de visitas es un badge externo. Hay un backend en Django listo, pero
  sin usar.
- El CI revisa los tests, la sintaxis, las versiones de los archivos y el backend.

## Estado

Todo lo anterior está publicado. Lo que falta está en
[Pendiente](09_ErroresYCambios.md#pendiente).

## Documentación

| Archivo | Contenido |
| --- | --- |
| [README](../README.md) | Características, estructura y desarrollo local |
| [08_Update2026.md](08_Update2026.md) | Cómo funciona cada parte y por qué |
| [09_ErroresYCambios.md](09_ErroresYCambios.md) | Errores, correcciones, cambios y pendientes |
| 02 a 07 | Primera versión, de mayo de 2026. Se conservan como historial y ya no describen el sitio actual |
