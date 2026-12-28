// =========================================================
// TimeMiller — lo que se ve por la ventana de la nave, en un shader WebGL
//
// En la llegada: la foto con la nave. En el espacio: otra foto de Gargantúa,
// con el gas fluyendo despacio, y el planeta dibujado encima. En el viaje: la cámara se acerca al planeta, cruza
// las nubes y baja hasta el océano de Miller, otra foto animada. Si no hay
// WebGL, o la página se abre como archivo suelto y el navegador no permite
// usar la imagen como textura, queda la imagen fija del CSS.
// =========================================================

// El lienzo y la llegada se miden en los píxeles de gargantua.webp
const BLACK_HOLE = { imageWidth: 1536, imageHeight: 1024 };

// El espacio, en los de espacio.webp. x, y y horizon son el centro y el radio
// de la sombra.
const SPACE = { imageWidth: 1920, imageHeight: 1080, x: 1690, y: 386, horizon: 361 };

// Sitios a los que se puede acercar la cámara, cada uno en su foto. El planeta
// se dibuja sobre el de la foto, algo mayor, para que gire.
const PLANET = { x: 833, y: 384, radius: 40 };
const SHIP = { x: 228, y: 410 };

// Devuelve { draw, lowerQuality }. draw(segundos, vista) no hace nada hasta que
// las imágenes están listas (entonces se llama a onReady). La vista tiene:
//   target, anchor, zoom: qué punto de la foto se ve, dónde y a qué aumento
//   dive: 0 en el espacio, 1 sobre el océano de Miller
//   ship: 1 si se ve la nave de la foto; 0 cuando ya estamos dentro de ella
//   look: hacia dónde se mira, de -1 a 1 (en el espacio ya viene en el encuadre)
//   center, half: centro y media anchura de lo visible, en píxeles de la foto
function createBlackHole(canvas, onReady) {
  const PLANET_TURN = 45; // segundos que tarda el planeta en dar una vuelta
  const CYCLE = 8; // segundos que dura cada capa antes de reiniciarse
  const GAS_CYCLE = 12; // lo mismo, para el gas del espacio (divisor de 3600)

  const VERTEX = `
    attribute vec2 position;
    varying vec2 uv;
    void main() {
      uv = vec2(position.x + 1.0, 1.0 - position.y) * 0.5;
      gl_Position = vec4(position, 0.0, 1.0);
    }`;

  const FRAGMENT = `
    precision highp float;
    varying vec2 uv;
    uniform sampler2D image;
    uniform sampler2D spaceImage;
    uniform sampler2D millerImage;
    uniform float millerReady; // 0 mientras se descarga: hasta entonces, nubes
    uniform vec2 age;   // segundos de cada capa, centrados en 0
    uniform vec2 seed;  // cambia en cada ciclo para que no se repita
    uniform float spin; // giro del planeta, en radianes
    uniform vec2 targetPoint;
    uniform vec2 anchor;
    uniform float zoom;
    uniform float dive;
    uniform float ship;
    uniform vec2 center;
    uniform vec2 look;
    uniform float halfWidth;
    uniform float time;

    const vec2 SIZE = vec2(${BLACK_HOLE.imageWidth}.0, ${BLACK_HOLE.imageHeight}.0);
    const vec2 SPACE_SIZE = vec2(${SPACE.imageWidth}.0, ${SPACE.imageHeight}.0);
    const vec2 CENTER = vec2(${SPACE.x}.0, ${SPACE.y}.0);
    const float HORIZON = ${SPACE.horizon}.0;
    const float DISK_TILT = 0.323; // giro del disco en la foto, en radianes
    const vec2 DISK_AXIS = vec2(0.9483, -0.3174);
    // El disco se ve 10 grados desde arriba
    const float TILT_COS = 0.9848;
    const float TILT_SIN = 0.1736;
    const float SHADOW = 2.598; // radio de la sombra, en radios de Schwarzschild

    float hash(vec2 p) {
      p = fract(p * vec2(0.1031, 0.1130));
      p += dot(p, p.yx + 33.33);
      return fract((p.x + p.y) * p.x * 7.13);
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                 mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
    }

    // Ruido en 3D: así la superficie del planeta no tiene costura al girar
    float noise3(vec3 p) {
      float slice = floor(p.z);
      float f = fract(p.z);
      f = f * f * (3.0 - 2.0 * f);
      return mix(noise(p.xy + slice * 37.0), noise(p.xy + (slice + 1.0) * 37.0), f);
    }

    float fbm(vec2 p) {
      return 0.5 * noise(p) + 0.27 * noise(p * 2.1 + 11.0) + 0.15 * noise(p * 4.3 + 23.0)
           + 0.08 * noise(p * 8.9 + 41.0);
    }

    // La foto en un punto. Más allá de los bordes se refleja, y ahí tapo la nave
    // con cielo de al lado para que no salga repetida.
    vec3 photo(vec2 p) {
      vec2 q = SIZE - abs(SIZE - abs(p));
      vec3 color = texture2D(image, q / SIZE).rgb;
      float hidden = 1.0 - smoothstep(215.0, 275.0, distance(q, vec2(235.0, 410.0)));
      hidden *= p.x < 0.0 ? 1.0 : 0.0;
      if (hidden <= 0.0) return color;
      vec2 sky = vec2(q.x * 0.47 + 470.0, q.y * 0.75 - 20.0);
      return mix(color, texture2D(image, sky / SIZE).rgb, hidden);
    }

    // Dibuja el planeta encima de lo que haya
    vec3 withPlanet(vec3 color, vec2 p) {
      vec2 d = (p - vec2(${PLANET.x}.0, ${PLANET.y}.0)) / ${PLANET.radius}.0;
      float r = length(d);
      if (r > 1.0) return color;

      vec3 normal = vec3(d.x, d.y, sqrt(1.0 - r * r));
      vec3 tilted = vec3(0.95 * d.x + 0.31 * d.y, 0.95 * d.y - 0.31 * d.x, normal.z);
      float c = cos(spin);
      float s = sin(spin);
      vec3 ground = vec3(c * tilted.x - s * tilted.z, tilted.y, s * tilted.x + c * tilted.z) + 9.0;

      float land = 0.45 * noise3(ground * 3.0) + 0.33 * noise3(ground * 7.0)
                 + 0.22 * noise3(ground * 15.0);
      vec3 surface = mix(vec3(0.26, 0.27, 0.29), vec3(0.86, 0.7, 0.55), smoothstep(0.28, 0.72, land));

      // De cerca se ve lo que es: un océano entero bajo las nubes
      if (dive > 0.0) {
        float clouds = 0.45 * noise3(ground * 5.0 + 5.0) + 0.3 * noise3(ground * 13.0)
                     + 0.15 * noise3(ground * 34.0) + 0.1 * noise3(ground * 80.0);
        vec3 sea = mix(vec3(0.13, 0.23, 0.29), vec3(0.86, 0.87, 0.86), smoothstep(0.34, 0.78, clouds));
        surface = mix(surface, sea, smoothstep(0.08, 0.32, dive));
      }

      float light = smoothstep(-0.12, 0.95, dot(normal, vec3(0.86, -0.08, 0.5)));
      float rim = smoothstep(0.75, 1.0, r) * smoothstep(0.1, 0.9, d.x) * 0.5;
      vec3 planet = surface * (0.02 + 1.15 * light) + rim * vec3(1.0, 0.9, 0.8);
      return mix(planet, color, smoothstep(1.0 - 0.04 / sqrt(zoom), 1.0, r));
    }

    float streaks(vec2 p) {
      float value = 0.6 * noise(p) + 0.4 * noise(p * vec2(1.9, 2.3) + 17.0);
      return smoothstep(0.25, 0.75, value);
    }

    // Ruido que se repite cada "period" celdas en x: da la vuelta entera a la
    // órbita sin que se note dónde empieza
    float ringNoise(vec2 p, float period) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = mod(i.x, period) + 11.0;
      float b = mod(i.x + 1.0, period) + 11.0;
      return mix(mix(hash(vec2(a, i.y)), hash(vec2(b, i.y)), f.x),
                 mix(hash(vec2(a, i.y + 1.0)), hash(vec2(b, i.y + 1.0)), f.x), f.y);
    }

    // Entre píxeles de la foto y el sistema del disco: x a lo largo de él,
    // y hacia arriba, en radios de la sombra
    vec2 toDisk(vec2 p) {
      vec2 d = (p - CENTER) / HORIZON;
      return vec2(dot(d, DISK_AXIS), dot(d, vec2(DISK_AXIS.y, -DISK_AXIS.x)));
    }

    vec2 fromDisk(vec2 g) {
      return CENTER + HORIZON * (g.x * DISK_AXIS + g.y * vec2(DISK_AXIS.y, -DISK_AXIS.x));
    }

    vec3 rawSpace(vec2 p) {
      return texture2D(spaceImage, clamp(p / SPACE_SIZE, 0.001, 0.999)).rgb;
    }

    // La foto corta a Gargantúa por arriba y por la derecha. Lo que falta sale
    // de su lado izquierdo reflejado, y lo de arriba, alargando los arcos.
    vec3 spacePhoto(vec2 p) {
      float outside = max(smoothstep(1770.0, 1910.0, p.x), 1.0 - smoothstep(5.0, 90.0, p.y));
      if (outside <= 0.0) return rawSpace(p);

      vec2 g = toDisk(p);
      float r = length(g);
      float right = smoothstep(0.3, 1.5, g.x);
      float rise = atan(g.y, abs(g.x)); // altura sobre el disco, en radianes
      float top = asin(min(1.0, 366.0 / (HORIZON * r))) + DISK_TILT;
      if (r > 1.014 && rise > top) {
        rise = top - (rise - top) * min(1.0, 0.55 * top / max(1.5708 - top, 0.05));
      }
      vec3 color = rawSpace(fromDisk(r * vec2(-cos(rise), sin(rise))));
      // Ese lado se aleja: su luz llega más débil y rojiza
      color *= mix(vec3(1.0), vec3(0.72, 0.6, 0.54), right);
      return mix(rawSpace(p), color, outside);
    }

    // ---- Curvatura de la luz ----
    // Cada punto que se ve del disco está en una órbita de radio x (en radios de
    // Schwarzschild) y ángulo y. La gravedad dobla la luz de la parte trasera
    // por encima y por debajo de la sombra: eso es el halo. Uso la aproximación
    // de Beloborodov (2002), que se puede calcular en los dos sentidos.
    vec2 orbitAt(vec2 g) {
      float r = max(length(g), 0.001);
      vec2 way = g / r;
      vec2 bend = normalize(vec2(-way.y * TILT_COS, TILT_SIN)); // coseno y seno
      float b = r * SHADOW;
      float k = 0.5 * (1.0 - bend.x) / (1.0 + bend.x);
      float radius = sqrt(k * k + b * b / (bend.y * bend.y)) - k;
      float toward = bend.x * TILT_COS - bend.y * way.y * TILT_SIN;
      return vec2(radius, atan(toward, bend.y * way.x));
    }

    vec2 seenAt(vec2 orbit) {
      float radius = max(orbit.x, 1.5);
      float slow = 1.0 - 1.0 / radius;
      float c = 1.0 - (1.0 - sin(orbit.y) * TILT_COS) * slow;
      float b = radius * sqrt(max(1.0 - c * c, 0.0) / slow);
      return normalize(vec2(cos(orbit.y), -sin(orbit.y) * TILT_SIN)) * b / SHADOW;
    }

    // Más cerca, más rápido, como en una órbita de verdad (radianes por segundo)
    float orbitSpeed(float radius) {
      return 0.012 * pow(3.0 / max(radius, 2.0), 1.5);
    }

    float strands(vec2 orbit, float s) {
      float a = orbit.y / 6.28318 + 0.5;
      float value = 0.6 * ringNoise(vec2(a * 14.0 + s, orbit.x * 7.0 + s), 14.0)
                  + 0.4 * ringNoise(vec2(a * 34.0 + s, orbit.x * 17.0 + s), 34.0);
      return smoothstep(0.25, 0.75, value);
    }

    // El espacio desde la nave: la foto espacio.webp. Todo el gas gira en el
    // mismo sentido, y cada hebra sigue su órbita tal como la deforma la gravedad.
    vec3 gargantua(vec2 p) {
      vec2 g = toDisk(p);
      float r = length(g);

      // Delante: el disco, bajo el centro. Alrededor: el halo, que por debajo es
      // la misma parte trasera vista como en un espejo.
      float flip = g.y < 0.0 ? -1.0 : 1.0;
      vec2 front = orbitAt(g);
      vec2 back = orbitAt(vec2(g.x, abs(g.y)));
      float disk = g.y < 0.0 ? smoothstep(2.2, 3.2, front.x) * (1.0 - smoothstep(9.0, 14.0, front.x)) : 0.0;
      // El anillo fino no se mueve, tampoco donde asoma bajo el disco
      float ring = 1.0 - smoothstep(0.05, 0.11, abs(r - 1.0));
      disk *= 1.0 - ring * smoothstep(5.0, 7.0, front.x);
      float halo = smoothstep(1.03, 1.13, r) * (1.0 - smoothstep(11.0, 15.0, back.x));

      // Justo detrás de la sombra la lente estira tanto la órbita que el gas
      // parecería correr: ahí lo freno
      float backSpeed = orbitSpeed(back.x) * mix(0.35, 1.0, smoothstep(0.15, 0.9, abs(cos(back.y))));

      // Cada distancia se releva en un momento distinto, para que no se note el pulso
      float clock = time / ${GAS_CYCLE}.0 + 2.0 * noise(vec2(r * 3.0 + 20.0, 3.0));
      vec3 color = vec3(0.0);
      for (int i = 0; i < 2; i++) {
        float turn = clock + float(i) * 0.5;
        float t = (fract(turn) - 0.5) * ${GAS_CYCLE}.0;
        float s = mod(floor(turn), 50.0) * 7.0 + float(i) * 400.0 + 20.0;
        float weight = 1.0 - abs(t) * ${(2 / GAS_CYCLE).toFixed(4)};

        // De dónde viene el gas que ahora está aquí
        vec2 frontFrom = front + vec2(0.0, orbitSpeed(front.x) * t);
        vec2 backFrom = back + vec2(0.0, backSpeed * t);
        vec2 from = mix(g, seenAt(backFrom) * vec2(1.0, flip), halo);
        from = mix(from, seenAt(frontFrom), disk);
        vec3 layer = spacePhoto(fromDisk(from));

        // Hebras de luz tenues que viajan con el gas (ni en el cielo oscuro ni
        // en el destello, que se quedan como en la foto)
        float light = mix(strands(backFrom, s), strands(frontFrom, s), disk);
        float gas = max(halo, disk) * smoothstep(0.2, 0.5, layer.r) * (1.0 - 0.75 * smoothstep(0.45, 0.85, layer.b));
        color += weight * layer * mix(vec3(1.0), mix(vec3(0.86, 0.8, 0.76), vec3(1.14, 1.12, 1.08), light), gas);
      }
      return color;
    }

    vec3 space(vec2 p) {
      if (ship > 0.0) return photo(p); // la llegada, con la nave de la otra foto
      return withPlanet(gargantua(p), p);
    }

    // Nubes que vienen hacia la cámara: dos capas que crecen y se relevan
    float flyingClouds(vec2 q) {
      float value = 0.0;
      for (int i = 0; i < 2; i++) {
        float phase = dive * 9.0 + time * 0.12 + float(i) * 0.5;
        float near = fract(phase);
        float weight = 1.0 - abs(2.0 * near - 1.0);
        value += weight * fbm(q * mix(5.0, 0.7, near) + floor(phase) * 13.0 + float(i) * 31.0 + 60.0);
      }
      return value;
    }

    // ---- El planeta de Miller, visto desde la superficie ----
    // Es otra foto (miller.webp) y también se anima por zonas. Las medidas están
    // en sus píxeles.
    const vec2 MILLER_SIZE = vec2(1672.0, 941.0);
    const float MILLER_HORIZON = 572.0;
    const vec2 HOLE = vec2(1345.0, 258.0);
    const float HOLE_RADIUS = 160.0;
    const vec2 HOLE_DISK = vec2(0.952, -0.306); // dirección del disco

    vec3 millerPhoto(vec2 p) {
      vec2 q = MILLER_SIZE - abs(MILLER_SIZE - abs(p)); // se refleja en los bordes
      return texture2D(millerImage, q / MILLER_SIZE).rgb;
    }

    // Inclinación del agua: suma de olas en muchas direcciones. Las pequeñas se
    // apagan con la distancia para que no parpadeen.
    vec2 waterSlope(vec2 p, float distance_) {
      vec2 slope = vec2(0.0);
      float frequency = 0.9;
      float heading = 1.3;
      for (int i = 0; i < 9; i++) {
        vec2 way = vec2(sin(heading), cos(heading));
        float x = dot(way, p) * frequency + time * (0.75 + 0.42 * sqrt(frequency));
        float crest = exp(sin(x) - 1.0) * cos(x);
        slope += way * crest * 0.09 * exp(-frequency * distance_ * 0.014);
        p += way * crest * 0.32 / frequency;
        heading += 2.4;
        frequency *= 1.42;
      }
      return slope;
    }

    // Altura de la cresta de la ola en la foto, más o menos
    float crestAt(float x) {
      float u = clamp(x / MILLER_SIZE.x, 0.0, 1.0);
      return 300.0 + 272.0 * mix(u, smoothstep(0.0, 1.0, u), 0.55);
    }

    vec3 millerWater(vec2 p) {
      float depth = (p.y - MILLER_HORIZON) / (MILLER_SIZE.y - MILLER_HORIZON); // 1 = abajo
      float distance_ = 1.0 / (depth + 0.05);
      vec2 place = vec2((p.x - 836.0) / 330.0 * distance_, distance_ * 1.6) + 200.0;
      vec2 slope = waterSlope(place + vec2(0.0, time * 0.3), distance_);

      vec3 color = vec3(0.0);
      for (int i = 0; i < 2; i++) {
        float t = i == 0 ? age.x : age.y;
        float weight = 1.0 - abs(t) * ${(2 / CYCLE).toFixed(4)};
        // El agua se acerca despacio, más rápido cuanto más cerca
        vec2 from = vec2(p.x, MILLER_HORIZON + (p.y - MILLER_HORIZON) * exp(-0.022 * t));
        color += weight * millerPhoto(from + slope * depth * vec2(150.0, 95.0));
      }
      // Los destellos se encienden y se apagan con las olas
      float shine = smoothstep(0.12, 0.55, dot(color, vec3(0.333)));
      return color * (1.0 + (0.35 + 1.1 * shine) * clamp(-slope.y * 5.0, -0.5, 1.0));
    }

    vec3 millerSky(vec2 p) {
      float crest = crestAt(p.x);
      float wave = smoothstep(crest - 26.0, crest + 22.0, p.y);

      vec2 d = p - HOLE;
      float r = length(d) / HOLE_RADIUS;
      float angle = atan(d.y, -d.x);
      float along = dot(d, HOLE_DISK) / HOLE_RADIUS;
      float across = dot(d, vec2(-HOLE_DISK.y, HOLE_DISK.x)) / HOLE_RADIUS;
      // Ángulo desde el disco: así el salto de atan queda tapado por él
      float turn = atan(across, -along);
      float width = 0.1 + 0.09 * abs(along);
      float disk = (1.0 - smoothstep(width * 0.5, width * 1.5, abs(across)))
                 * (1.0 - smoothstep(3.0, 4.6, abs(along))) * (1.0 - wave);
      float halo = smoothstep(1.0, 1.12, r) * (1.0 - smoothstep(2.6, 4.2, r)) * (1.0 - wave);
      float orbit = 0.34 * pow(1.2 / max(r, 0.8), 1.5);

      vec3 color = vec3(0.0);
      for (int i = 0; i < 2; i++) {
        float t = i == 0 ? age.x : age.y;
        float s = i == 0 ? seed.x : seed.y;
        float weight = 1.0 - abs(t) * ${(2 / CYCLE).toFixed(4)};

        // El halo gira, el disco corre a lo largo y la espuma cae por la pared
        float moved = angle - orbit * t * 0.12 * halo;
        vec2 from = halo > 0.0 ? HOLE + r * HOLE_RADIUS * vec2(-cos(moved), sin(moved)) : p;
        from = mix(from, p - HOLE_DISK * 3.5 * t, disk);
        vec2 fall = vec2(3.0, 7.5) * (0.6 + 0.8 * noise(p * 0.012 + 40.0));
        from -= fall * t * wave * smoothstep(MILLER_HORIZON, MILLER_HORIZON - 60.0, p.y);
        vec3 layer = millerPhoto(from);

        // Hebras de luz que recorren el gas
        float haloLight = streaks(vec2((turn - orbit * t) * 3.2 + s, r * 24.0));
        float diskLight = streaks(vec2((along - 0.42 * t) * 1.5 + s, across * 24.0 + 50.0));
        float gas = max(halo * smoothstep(0.1, 0.45, layer.r), disk);
        vec3 tint = mix(vec3(0.9, 0.82, 0.74), vec3(1.14, 1.12, 1.07), mix(haloLight, diskLight, disk));
        layer *= mix(vec3(1.0), tint, gas);
        color += weight * layer;
      }

      // Agua pulverizada que el viento arranca de la cresta, y bruma al pie
      float drift = fbm(vec2(p.x * 0.011 - time * 0.16 + 80.0, p.y * 0.02 + time * 0.05 + 30.0));
      float mist = smoothstep(0.42, 0.78, drift);
      float above = exp(-abs(p.y - crest + 8.0) / 24.0);
      float foot = exp(-(MILLER_HORIZON - p.y) / 34.0);
      vec3 haze = mix(vec3(0.3, 0.35, 0.37), vec3(0.6, 0.47, 0.37), smoothstep(500.0, 1250.0, p.x));
      return color + haze * mist * (0.34 * above + 0.3 * foot);
    }

    // q: posición en pantalla, con 0 en el centro, 1 abajo y -1 arriba
    vec3 miller(vec2 q) {
      const float UNIT = 941.0 / 2.2; // la foto sobra un poco arriba y abajo
      float landed = smoothstep(0.62, 1.0, dive);

      // Hacia dónde se mira. En pantallas verticales empieza junto a Gargantúa.
      float limit = MILLER_SIZE.x * 0.5 / UNIT - halfWidth;
      float start = halfWidth > 0.9 ? 0.3 : 0.95;
      vec2 eye = vec2(mix(start, look.x < 0.0 ? -limit : limit, abs(look.x)), look.y * 0.17);
      // Al bajar se ve primero el agua, de cerca, y luego se levanta la vista
      eye.y += 0.62 * (1.0 - landed);
      vec2 p = MILLER_SIZE * 0.5 + (eye + q / mix(2.1, 1.0, landed)) * UNIT;

      return p.y > MILLER_HORIZON ? millerWater(p) : millerSky(p);
    }

    void main() {
      vec2 point = uv * SIZE;
      vec2 q = (point - center) / (SIZE.y * 0.5);
      if (dive <= 0.0) {
        gl_FragColor = vec4(space(targetPoint + (point - anchor) / zoom), 1.0);
        return;
      }

      // El cambio de escena ocurre a 0.62, cuando las nubes lo tapan todo
      vec3 color = dive < 0.62 ? space(targetPoint + (point - anchor) / zoom) : miller(q);
      float cover = smoothstep(0.4, 0.58, dive) * (1.0 - millerReady * smoothstep(0.66, 0.88, dive));
      if (cover > 0.0) {
        float clouds = flyingClouds(q);
        vec3 white = mix(vec3(0.36, 0.41, 0.45), vec3(0.82, 0.84, 0.85), smoothstep(0.25, 0.7, clouds));
        color = mix(color, white, smoothstep(0.0, 1.0, cover * (1.3 + clouds) - 0.3 * clouds));
      }

      // Calor de la entrada, en los bordes de la ventana
      float heat = smoothstep(0.26, 0.46, dive) * (1.0 - smoothstep(0.54, 0.74, dive));
      if (heat > 0.0) {
        float flames = noise(vec2(atan(q.x, -q.y) * 5.0 + 30.0, length(q) * 2.0 - dive * 40.0 + 60.0));
        heat *= smoothstep(0.35, 1.3, length(q / vec2(max(halfWidth, 0.6), 1.0))) * (0.45 + 0.55 * flames);
        color = mix(color, vec3(1.0, 0.46, 0.16), heat * 0.85);
      }
      gl_FragColor = vec4(color, 1.0);
    }`;

  const idle = { draw() {}, lowerQuality() {} };
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false });
  if (!gl) return idle;

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }

  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return idle;
  gl.useProgram(program);

  // Un solo triángulo que cubre todo el canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const ageUniform = gl.getUniformLocation(program, "age");
  const seedUniform = gl.getUniformLocation(program, "seed");
  const spinUniform = gl.getUniformLocation(program, "spin");
  const view = {};
  for (const name of ["targetPoint", "anchor", "zoom", "dive", "ship", "center", "look", "halfWidth", "time", "millerReady"]) {
    view[name] = gl.getUniformLocation(program, name);
  }

  // En pantallas chicas dibujo menos píxeles para cuidar la batería
  let scale = Math.min(window.innerWidth, window.innerHeight) < 700 ? 0.625 : 1;
  function resize() {
    canvas.width = Math.round(BLACK_HOLE.imageWidth * scale);
    canvas.height = Math.round(BLACK_HOLE.imageHeight * scale);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  resize();

  // Para equipos lentos: menos píxeles, hasta un mínimo que aún se ve bien
  function lowerQuality() {
    if (scale <= 0.4) return;
    scale = Math.max(0.4, scale * 0.75);
    resize();
  }

  // Carga una foto en una unidad de textura
  function loadTexture(unit, path, onLoad) {
    const image = new Image();
    image.addEventListener("load", () => {
      try {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      } catch {
        return; // file:// en algunos navegadores: me quedo con la imagen fija
      }
      onLoad();
    });
    image.src = path;
  }

  let ready = false;
  gl.uniform1i(gl.getUniformLocation(program, "image"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "millerImage"), 1);
  gl.uniform1i(gl.getUniformLocation(program, "spaceImage"), 2);
  let missing = 2;
  function firstLoaded() {
    missing -= 1;
    if (missing > 0) return;
    ready = true;
    onReady();
    // La de Miller va después, para no retrasar las primeras
    loadTexture(1, "img/miller.webp", () => {
      gl.uniform1f(view.millerReady, 1);
      onReady();
    });
  }
  loadTexture(0, "img/gargantua.webp", firstLoaded);
  loadTexture(2, "img/espacio.webp", firstLoaded);

  canvas.addEventListener("webglcontextlost", () => {
    ready = false;
    canvas.hidden = true;
  });

  function draw(seconds, { target, anchor, zoom, dive, ship, look, center, half }) {
    if (!ready) return;
    const first = seconds / CYCLE;
    const second = first + 0.5;
    gl.uniform2f(ageUniform, ((first % 1) - 0.5) * CYCLE, ((second % 1) - 0.5) * CYCLE);
    gl.uniform2f(
      seedUniform,
      (Math.floor(first) % 50) * 7 + 20,
      (Math.floor(second) % 50) * 7 + 400,
    );
    gl.uniform1f(spinUniform, ((seconds / PLANET_TURN) % 1) * Math.PI * 2);
    gl.uniform2f(view.targetPoint, target.x, target.y);
    gl.uniform2f(view.anchor, anchor.x, anchor.y);
    gl.uniform1f(view.zoom, zoom);
    gl.uniform1f(view.dive, dive);
    gl.uniform1f(view.ship, ship);
    gl.uniform2f(view.center, center.x, center.y);
    gl.uniform2f(view.look, look.x, look.y);
    gl.uniform1f(view.halfWidth, half / (BLACK_HOLE.imageHeight / 2));
    gl.uniform1f(view.time, seconds % 3600);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.hidden = false;
  }

  return { draw, lowerQuality };
}
