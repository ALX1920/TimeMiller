# ⏳ TimeMiller

Un reloj en vivo inspirado en la dilatación temporal del planeta de Miller en
_Interstellar_.

TimeMiller calcula el tiempo exacto transcurrido en la Tierra desde el
**7 de noviembre de 2014 – 00:00** (fecha de estreno de la película) y lo
convierte en el tiempo equivalente en **el planeta de Miller**, usando la
proporción canónica:

**1 hora en Miller = 7 años en la Tierra**

La página se actualiza cada segundo y no requiere mantenimiento.

## Características

- Reloj en vivo del tiempo terrestre (años, meses, días, horas, min, seg)
- Reloj en vivo del tiempo equivalente en Miller
- "Tu tiempo en Miller": cuánto has vivido allá según tu fecha de nacimiento,
  sin guardar ni enviar el dato, y una tarjeta con el resultado para compartir
- Botón para invertir el tiempo: qué pasaría en la Tierra si estuvieras en Miller
- Actualización automática, sin recargar
- Panel tipo HUD/telemetría de nave para mostrar los tiempos
- Sonido original, sintetizado en el navegador: el agujero negro y, en Miller, un
  latido de corazón por segundo con agua al fondo (activo de entrada; empieza con
  el primer clic si el navegador lo bloquea)
- Todo se ve desde la cabina de una nave: al abrir la página llegas a ella, y al
  invertir el tiempo entras en el planeta de Miller
- El reloj está en una pantalla que se abre y se cierra; cerrada, se puede mirar
  alrededor con el mouse, el dedo o las flechas
- Partículas, oleaje y dígitos animados, con botón para detenerlos; respeta
  `prefers-reduced-motion`
- Contador de visitantes activo por defecto (badge externo, sin backend propio)
- Código y sonido originales, sin audio oficial de la película

## Estructura del proyecto

```
timemiller/
├── index.html
├── js/
│   ├── start.js                 # decide si hay movimiento antes de pintar
│   ├── time.js                  # cálculo de tiempo (funciones puras)
│   ├── blackhole.js             # vista de la ventana: Gargantúa y Miller (WebGL)
│   ├── cabin.js                 # cabina y compuerta de la nave
│   ├── look.js                  # mirar alrededor
│   ├── motion.js                # cámara, partículas, oleaje y botón
│   ├── sound.js                 # sonido de Gargantúa y de Miller, sintetizado
│   ├── personal.js              # "Tu tiempo en Miller"
│   ├── card.js                  # tarjeta para compartir
│   └── script.js                # interfaz del reloj
├── scripts/
│   └── version.js               # versiones de JS y CSS contra la caché
├── tests/
│   └── time.test.js             # tests del cálculo de tiempo
├── styles/
│   ├── main.css                 # conecta todos los componentes
│   └── components/
│       ├── reset.css
│       ├── layout.css
│       ├── header.css
│       ├── secciones.css
│       ├── reloj.css
│       ├── personal.css
│       ├── movimiento.css
│       ├── cabina.css
│       └── pantalla.css
├── img/
│   ├── gargantua.png            # original
│   ├── gargantua.webp           # fondo de la tarjeta para compartir
│   ├── llegada.webp             # la nave y Gargantúa, al llegar
│   ├── espacio.webp             # Gargantúa vista desde la nave
│   ├── miller.webp              # fondo del planeta de Miller
│   └── og-image.jpg             # imagen al compartir el link
├── backend/                       # backend del contador — pendiente, no en uso (ver Nota en su README)
│   ├── manage.py
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── docker-compose.yml
│   ├── .env.example
│   ├── README.md                 # instrucciones de despliegue
│   ├── timemiller_backend/       # settings del proyecto Django
│   └── visits/                   # app: modelo, vistas y endpoints
└── documentation/
```

## Cómo funciona el contador de visitas

Uso un badge externo (hitscounter.dev) que se actualiza solo cada vez que
alguien carga la página — no necesito servidor propio ni JavaScript extra
para esto. Está activo por defecto, apuntando a mi dominio
(`timemiller.gargantua.interestelar.alejandromtz.dev`).

Cuenta cargas de página, no personas únicas — si algún día quiero un conteo
más preciso de visitantes únicos y control total de mis datos, ya tengo un
backend en Django armado y documentado en [`backend/README.md`](backend/README.md)
(no lo estoy usando por ahora, queda ahí para el futuro).

## Desarrollo local

Es un sitio estático: basta con abrir `index.html` en el navegador, o servirlo
con cualquier servidor simple:

```bash
python3 -m http.server 8000
```

Tests del cálculo de tiempo (solo necesitan Node, sin dependencias):

```bash
node --test tests/*.test.js
```

Antes de publicar un cambio en `js/` o `styles/`, actualizo las versiones de los
archivos para que ningún navegador mezcle los viejos con los nuevos (el CI lo
comprueba):

```bash
node scripts/version.js
```

## Documentación

- [Resumen del proyecto](documentation/01_Overview.md)
- [Cómo funciona cada parte](documentation/08_Update2026.md)
- [Errores, correcciones y cambios](documentation/09_ErroresYCambios.md)

## Licencia

El código se publica bajo la [licencia MIT](LICENSE).

Proyecto de fans, sin afiliación con Warner Bros., Paramount ni con la
producción de _Interstellar_. El nombre de la película y sus marcas pertenecen
a sus respectivos dueños; la licencia MIT cubre solo el código de este
repositorio.
