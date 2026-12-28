# 🧾 Errores, correcciones y cambios

Bitácora de lo que falló, por qué, cómo lo corregí y qué cambió en cada versión.
Los errores de mayo de 2026 están en
[03_IssuesAndFixes.md](03_IssuesAndFixes.md) y los del rediseño de septiembre, en
[08_Update2026.md](08_Update2026.md), que también explica cómo funciona cada parte.

## Errores y correcciones

### Cálculo del tiempo

| Qué pasaba | Causa | Corrección | Commit |
| --- | --- | --- | --- |
| El reloj de la Tierra iba 3 días adelantado y podía mostrar "12 meses" | Contaba años de 365 días y meses de 30 | Diferencia de calendario real, con bisiestos | `aa811b0` |
| El tiempo cambiaba según el país de quien visitaba | La fecha de inicio no tenía zona horaria | Fecha fija en hora del centro de México (`-06:00`) | `aa811b0` |
| La proporción de Miller usaba años de 365 días | Faltaba el cuarto de día de cada año | Año de 365.25 días: factor 61 362 | `c5b67d8` |
| El reloj de Miller parecía detenido | Un segundo allá son 17 horas aquí | Muestra también las cienmilésimas de segundo | `c5b67d8` |

El cálculo está en `js/time.js`, separado de la página y con tests.

### Carga y caché

| Qué pasaba | Causa | Corrección | Commit |
| --- | --- | --- | --- |
| Tras publicar, un panel podía salir incompleto (`summarizeLife is not defined`) | El navegador mezclaba un JS guardado con otro nuevo | Cada JS y CSS lleva una versión sacada de su contenido; el CI falla si no está al día | `519a2eb` |
| El fondo pesaba 2.5 MB | Era un PNG | WebP de 168 KB | `c5b67d8` |

### Backend (sin desplegar)

| Qué pasaba | Causa | Corrección | Commit |
| --- | --- | --- | --- |
| La primera visita no se contaba | Se actualizaba una fila que aún no existía | La fila se crea antes | `aa811b0` |
| El día cambiaba a la hora del servidor | `date.today()` ignora `TIME_ZONE` | `timezone.localdate()` | `aa811b0` |
| Se podía falsificar la IP para inflar el contador | Confiaba siempre en `X-Forwarded-For` | Solo lo usa si se configura `TRUSTED_PROXY_COUNT` | `f06c2a6` |
| Podía arrancar en producción con claves de ejemplo | Tenían un valor por defecto | Sin claves reales no arranca | `f06c2a6` |

### Vista, sonido y movimiento

| Qué pasaba | Causa | Corrección | Commit |
| --- | --- | --- | --- |
| El reloj tapaba el paisaje | Estaba siempre encima | Pantalla que se abre y se cierra | `4477f7f` |
| El agua sonaba demasiado y tapaba los segundos | Volumen alto y un clic poco marcado | Agua más suave y un latido por segundo | `4477f7f` |
| Miller parecía de cartón | El paisaje estaba dibujado | Foto animada por zonas | `372cee8` |
| El gas giraba en círculos simples | No tenía en cuenta la gravedad | Órbitas deformadas (aproximación de Beloborodov) | `372cee8` |
| En el espacio el gas iba muy lento; en Miller, muy rápido | Cada escena tenía su propia velocidad | Unas 4 veces más rápido en el espacio y 3 más lento en Miller | `308566c` |
| El planeta giraba demasiado rápido | Una vuelta cada 45 segundos | Una vuelta cada 3 minutos | `308566c` |

Estos aparecieron al probar y los corregí antes de publicar:

- **Ondulaciones en el halo:** justo detrás de la sombra, la lente estira tanto la
  órbita que el gas parecía correr. Ahí lo freno.
- **Anillo doble:** el movimiento del disco arrastraba el anillo fino. Ahora el
  anillo no se mueve.
- **Reborde junto al planeta:** el giro del gas arrastraba el planeta de la foto.
  El gas se queda quieto a su alrededor.
- **Nave cortada en la llegada:** la cámara empezaba muy a la derecha.

## Cambios por versión

### 27 de diciembre de 2026

| Commit | Cambio |
| --- | --- |
| `f06c2a6` | Backend: seguridad y conteo de visitas |
| `c5b67d8` | Reloj de Miller en vivo, sonido, gas animado y Content-Security-Policy |
| `55b0b0e` | Invertir el tiempo y sonido de agujero negro; quité el enlace a GitHub |
| `cefe7c5` | "Tu tiempo en Miller", según la fecha de nacimiento |
| `519a2eb` | Versiones de JS y CSS contra la caché |
| `c1c8e0d` | Tarjeta para compartir |
| `1e02f81` | Viaje a Miller, planeta que gira y sonido activo de entrada |
| `5e8e785` | Todo se ve desde la nave: llegada, compuerta y entrada a Miller |
| `6ec7f49` | Sonido de agua y un clic por segundo en Miller |
| `4477f7f` | Reloj en una pantalla, mirar alrededor y latidos |
| `372cee8` | Gargantúa con la luz curvada y Miller con foto animada |
| `308566c` | Fotos nuevas de la llegada y del espacio, y velocidades ajustadas |

### 27 y 28 de noviembre de 2026

| Commit | Cambio |
| --- | --- |
| `aa811b0` | Cálculo de tiempo real y conteo de la primera visita |
| `adb591b` | Linters, CI, Dependabot y `SECURITY.md` |
| `3e71835` | Backend: endpoint de salud, limpieza de registros y Docker endurecido |
| `9fa903e` | Licencia MIT |

## Ideas que probé y descarté

- **Dibujar Miller y Gargantúa con código:** se veían artificiales. Uso fotos y el
  shader solo las anima.
- **Un clic por segundo en Miller:** impactaba poco. Lo cambié por el latido.
- **Reloj siempre a la vista:** tapaba lo mejor de la página.

## Pendiente

- Probar en un teléfono real: fluidez, mirar alrededor con el dedo, latidos y botón
  de compartir.
- La tarjeta para compartir y `og-image.jpg` todavía usan la foto anterior.
- Las imágenes no llevan versión. Si cambio una sin cambiarle el nombre, puede
  verse la anterior unos 10 minutos.
- Revisar los pull requests abiertos de Dependabot.

## Antes de publicar

```bash
node scripts/version.js
```

```bash
node --test tests/*.test.js
```
